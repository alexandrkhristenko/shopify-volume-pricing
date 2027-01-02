// @vitest-environment happy-dom
import {readFileSync, readdirSync} from 'node:fs';
import {Liquid} from 'liquidjs';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';

const BLOCK = 'extensions/volume-pricing-block';
const FIXTURES = 'extensions/volume-discount/tests/fixtures';
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));

const texts = json(`${BLOCK}/locales/en.default.json`).volume_tiers;
const template = readFileSync(`${BLOCK}/blocks/volume-tiers.liquid`, 'utf8').replace(
  /{% schema %}.*{% endschema %}/s,
  '',
);

const liquid = new Liquid();
liquid.registerFilter('money', (cents) => `${(cents / 100).toFixed(2)} zł`);
liquid.registerFilter('asset_url', (name) => name);
liquid.registerFilter('t', (key, ...values) =>
  values.reduce(
    (text, [name, value]) => text.replace(`{{ ${name} }}`, value),
    texts[key.replace('volume_tiers.', '')],
  ),
);

const variant = (id, price, plans = {}) => ({
  id,
  price,
  selling_plan_allocations: Object.entries(plans).map(([plan, planPrice]) => ({
    selling_plan: {id: Number(plan)},
    price: planPrice,
  })),
});
const TIERS = [{min: 3, pct: 10}, {min: 5, pct: 20}];

/** The block as the storefront gets it. */
function render({tiers = TIERS, defaults, company, variants = [variant(1, 1000), variant(2, 2000)], selected} = {}) {
  const metafield = (value) => (value === undefined ? undefined : {value});
  return liquid.parseAndRenderSync(template, {
    block: {
      id: 'b1',
      settings: {
        heading: 'Buy more',
        product: {
          id: 7,
          'gift_card?': false,
          variants,
          selected_or_first_available_variant: selected ?? variants[0],
          metafields: {$app: {tiers: metafield(tiers)}},
        },
      },
    },
    customer: company && {current_company: {metafields: {$app: {tiers: metafield(company.tiers)}}}},
    shop: {money_format: '{{amount}} zł', metafields: {$app: {default_tiers: metafield(defaults)}}},
    routes: {root_url: '/', cart_url: '/cart'},
    request: {design_mode: false},
  });
}

describe('the tier rules in Liquid', () => {
  const lists = readdirSync(FIXTURES).flatMap((name) => {
    if (!/^invalid-product|^ten-tiers/.test(name)) return [];
    const valid = name.startsWith('ten-tiers');
    return json(`${FIXTURES}/${name}`)
      .payload.input.cart.lines.map(({merchandise}) => merchandise.product.metafield)
      .filter(Boolean)
      .map(({jsonValue}) => [JSON.stringify(jsonValue), valid]);
  });

  test('has cases of both kinds', () => {
    expect(new Set(lists.map(([, valid]) => valid))).toEqual(new Set([true, false]));
  });

  test.each(lists)('agree with the discount function on %s', (list, valid) => {
    expect(render({tiers: JSON.parse(list)}).includes('<volume-tiers')).toBe(valid);
  });

  test('product tiers replace the default tiers', () => {
    expect(render({tiers: undefined, defaults: TIERS})).toContain('data-min="5"');
    expect(render({tiers: [], defaults: TIERS})).not.toContain('<volume-tiers');
  });

  // The same cases as in the company fixtures of the discount function.
  test('company tiers replace product and default tiers', () => {
    const company = {tiers: [{min: 4, pct: 30}]};
    for (const tiers of [TIERS, undefined, [{min: 1, pct: 50}]]) {
      const html = render({tiers, defaults: TIERS, company});
      expect(html).toContain('data-min="4"');
      expect(html).not.toContain('data-min="5"');
    }
  });

  test('a product without a volume discount has none for companies too', () => {
    expect(render({tiers: [], company: {tiers: TIERS}})).not.toContain('<volume-tiers');
  });

  test('an empty or invalid company list shows no table', () => {
    for (const tiers of [[], [{min: 1, pct: 30}]]) {
      expect(render({defaults: TIERS, company: {tiers}})).not.toContain('<volume-tiers');
    }
  });

  test('a company without its own tiers sees the tiers of everyone', () => {
    expect(render({company: {}})).toContain('data-min="5"');
  });
});

test('all languages have the same texts and placeholders', () => {
  const shape = (all) =>
    Object.entries(all).map(([key, text]) => [key, (text.match(/{{ \w+ }}/g) ?? []).sort()]);
  for (const name of readdirSync(`${BLOCK}/locales`)) {
    expect(shape(json(`${BLOCK}/locales/${name}`).volume_tiers), name).toEqual(shape(texts));
  }
});

describe('the table on the product page', () => {
  /** Answers of the storefront, by the path of the request. */
  let answers;
  let requests;
  let cartChanged;

  beforeEach(async () => {
    requests = [];
    answers = {'/cart.js': () => ({items: []})};
    vi.stubGlobal('fetch', async (path) => {
      requests.push(path);
      if (!answers[path]) throw new Error(`Unexpected request ${path}`);
      const body = await answers[path]();
      return {json: async () => body};
    });
    vi.stubGlobal(
      'PerformanceObserver',
      class {
        constructor(callback) {
          cartChanged = () => callback({getEntries: () => [{name: 'https://shop.test/cart/add.js'}]});
        }
        observe() {}
        disconnect() {}
      },
    );
    await import('../extensions/volume-pricing-block/assets/volume-tiers.js');
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  const form = ({id = 1, quantity = 1, plan = '', product = 7} = {}) => `
    <form action="/cart/add">
      <input name="id" value="${id}">
      <input name="product-id" value="${product}">
      <input name="quantity" value="${quantity}">
      <input name="selling_plan" value="${plan}">
    </form>`;
  const open = async (forms, block) => {
    // A browser connects the element when its content is complete, so it is built outside the page.
    const page = document.createElement('div');
    page.innerHTML = forms + render(block);
    document.body.append(page);
    await settle();
  };
  const input = async (name, value) => {
    const element = document.querySelector(`[name="${name}"]`);
    element.value = value;
    element.dispatchEvent(new Event('change', {bubbles: true}));
    await settle();
  };
  const status = () => document.querySelector('[data-status]').textContent;
  const prices = () => [...document.querySelectorAll('[data-price]')].map((cell) => cell.textContent);
  const active = () => document.querySelector('[aria-current]')?.dataset.min;
  const inCart = (quantity) => ({items: [{product_id: 7, quantity}, {product_id: 8, quantity: 50}]});

  test('follows the quantity and the variant', async () => {
    await open(form());
    expect([status(), active()]).toEqual(['Your price: 10.00 zł each', undefined]);
    await input('quantity', '5');
    expect([status(), active()]).toEqual(['Your price: 8.00 zł each', '5']);
    await input('id', '2');
    expect(status()).toBe('Your price: 16.00 zł each');
    expect(prices()).toEqual(['18.00 zł', '16.00 zł']);
  });

  test('counts the units of this product in the cart', async () => {
    answers['/cart.js'] = () => inCart(2);
    await open(form());
    expect([status(), active()]).toEqual(['Your price: 9.00 zł each, with 2 already in your cart', '3']);
  });

  test('ignores the form of another product', async () => {
    await open(form({id: 99, quantity: 50, product: 8}) + form({quantity: 3}));
    expect(active()).toBe('3');
  });

  test('uses the price of the selected subscription', async () => {
    await open(form({quantity: 5, plan: 11}), {variants: [variant(1, 1000, {11: 900})]});
    expect(prices()).toEqual(['8.10 zł', '7.20 zł']);
    await input('selling_plan', '');
    expect(prices()).toEqual(['9.00 zł', '8.00 zł']);
  });

  test('loads the price of a variant that Liquid did not give', async () => {
    let answer;
    answers['/variants/300.js'] = () => new Promise((resolve) => (answer = resolve));
    await open(form({quantity: 5}));
    await input('id', '300');
    expect([status(), active(), ...prices()]).toEqual(['', '5', '…', '…']);
    await input('quantity', '3');
    answer({price: 3000, selling_plan_allocations: [{selling_plan_id: 11, price: 2000}]});
    await settle();
    expect([status(), active()]).toEqual(['Your price: 27.00 zł each', '3']);
    await input('selling_plan', '11');
    expect(status()).toBe('Your price: 18.00 zł each');
    expect(requests.filter((path) => path.includes('variants'))).toHaveLength(1);
  });

  test('knows the first variant also when it is not in the list', async () => {
    await open('', {selected: variant(300, 3000)});
    expect(status()).toBe('Your price: 30.00 zł each');
  });

  test('uses the last answer when two answers of the cart change places', async () => {
    await open(form());
    const waiting = [];
    answers['/cart.js'] = () => new Promise((resolve) => waiting.push(resolve));
    cartChanged();
    cartChanged();
    waiting[1](inCart(5));
    await settle();
    waiting[0](inCart(1));
    await settle();
    expect(status()).toContain('with 5 already in your cart');
  });

  test('reads the cart again when the browser restores the page', async () => {
    await open(form());
    answers['/cart.js'] = () => inCart(4);
    window.dispatchEvent(Object.assign(new Event('pageshow'), {persisted: true}));
    await settle();
    expect(active()).toBe('5');
  });

  test('stops when the theme removes the block', async () => {
    await open(form());
    document.querySelector('volume-tiers').remove();
    const before = requests.length;
    window.dispatchEvent(Object.assign(new Event('pageshow'), {persisted: true}));
    await input('quantity', '5');
    expect(requests).toHaveLength(before);
  });
});
