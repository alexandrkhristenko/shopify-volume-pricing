/**
 * The tier with the highest minimum that the quantity reaches.
 * Same rule as extensions/volume-discount/src/tiers.rs.
 */
export function activeTier(tiers, quantity) {
  return tiers
    .filter(({ min }) => min <= quantity)
    .reduce((best, tier) => (best && best.min > tier.min ? best : tier), null);
}

/** Shopify rounds the saving of one unit down to a whole cent. */
export function discountedPrice(cents, pct) {
  // The small addition hides floating point error, such as 57.99999999999999 for 58.
  return cents - Math.floor((cents * pct) / 100 + 1e-6);
}

/** Formats cents with the store's money format, as the `money` filter does. */
export function formatMoney(cents, format) {
  const styles = {
    amount: [2, ',', '.'],
    amount_no_decimals: [0, ',', '.'],
    amount_with_comma_separator: [2, '.', ','],
    amount_no_decimals_with_comma_separator: [0, '.', ','],
    amount_with_apostrophe_separator: [2, "'", '.'],
    amount_no_decimals_with_space_separator: [0, ' ', ','],
    amount_with_space_separator: [2, ' ', ','],
    amount_with_period_and_space_separator: [2, ' ', '.'],
  };
  return format.replace(/\{\{\s*(\w+)\s*\}\}/, (_, name) => {
    const [decimals, thousands, point] = styles[name] ?? styles.amount;
    const [whole, fraction] = (cents / 100).toFixed(decimals).split('.');
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
    return fraction ? grouped + point + fraction : grouped;
  });
}

/** Store money formats can hold HTML. Only their text is needed here. */
const textOf = (html) => new DOMParser().parseFromString(html, 'text/html').body.textContent;

if (typeof customElements !== 'undefined' && !customElements.get('volume-tiers')) {
  customElements.define(
    'volume-tiers',
    class VolumeTiers extends HTMLElement {
      #inCart = 0;
      #cartRequest = 0;
      #prices = {};
      #requested = new Set();
      #abort;
      #cartWatcher;
      #formWatcher;
      #timer;

      connectedCallback() {
        this.#abort = new AbortController();
        const { signal } = this.#abort;
        this.#prices = JSON.parse(this.querySelector('[data-prices]').textContent);
        // Themes update inputs in their own handlers, so read them one task later.
        const refresh = () => {
          clearTimeout(this.#timer);
          this.#timer = setTimeout(() => this.isConnected && this.#render());
        };
        for (const type of ['input', 'change', 'click']) {
          document.addEventListener(type, refresh, { signal });
        }
        // The browser can restore the page after the buyer has changed the cart on another one.
        window.addEventListener('pageshow', ({ persisted }) => persisted && this.#loadCart(), { signal });
        // Many themes change the variant ID later, when the server has answered.
        this.#formWatcher = new MutationObserver(refresh);
        this.#formWatcher.observe(document.body, { subtree: true, childList: true, attributeFilter: ['value'] });
        // Themes have no common cart event, but all of them call the Cart API.
        this.#cartWatcher = new PerformanceObserver((list) => {
          const changed = list.getEntries().some(({ name }) => /\/cart\/(add|change|update|clear)/.test(name));
          if (changed) this.#loadCart();
        });
        this.#cartWatcher.observe({ type: 'resource' });
        this.#render();
        this.#loadCart();
      }

      disconnectedCallback() {
        this.#abort?.abort();
        this.#cartWatcher?.disconnect();
        this.#formWatcher?.disconnect();
        clearTimeout(this.#timer);
      }

      async #loadCart() {
        // Answers can arrive in another order than the requests. Only the last one counts.
        const request = ++this.#cartRequest;
        try {
          const response = await fetch(`${this.dataset.cartUrl}.js`);
          const { items } = await response.json();
          if (request !== this.#cartRequest) return;
          this.#inCart = items
            .filter((item) => String(item.product_id) === this.dataset.productId)
            .reduce((sum, item) => sum + item.quantity, 0);
          this.#render();
        } catch {
          // Without the cart the table still shows the tiers for the selected quantity.
        }
      }

      /** Loads a variant that Liquid did not give, because the product has more than 250. */
      async #loadVariant(id) {
        if (this.#requested.has(id)) return;
        this.#requested.add(id);
        try {
          const response = await fetch(`${this.dataset.rootUrl.replace(/\/$/, '')}/variants/${id}.js`);
          const { price, selling_plan_allocations: allocations = [] } = await response.json();
          this.#prices[id] = price;
          for (const plan of allocations) this.#prices[`${id}:${plan.selling_plan_id}`] = plan.price;
          this.#render();
        } catch {
          // Lets the next change of the form try again.
          this.#requested.delete(id);
        }
      }

      /**
       * The product form of this product: it holds the product ID or one of its variant IDs.
       * Themes can have a second one, for installments, without a quantity.
       */
      #form() {
        const forms = [...document.querySelectorAll('form[action*="/cart/add"]')];
        const own = forms.filter((form) => {
          const value = (name) => form.elements.namedItem(name)?.value;
          return value('id') && (value('product-id') === this.dataset.productId || value('id') in this.#prices);
        });
        const section = this.closest('.shopify-section');
        const near = own.filter((form) => section?.contains(form));
        const candidates = near.length > 0 ? near : own;
        return candidates.find((form) => form.elements.namedItem('quantity')) ?? candidates[0];
      }

      #render() {
        const form = this.#form();
        const variantId = form?.elements.namedItem('id').value ?? this.dataset.variantId;
        const selected = Math.max(1, parseInt(form?.elements.namedItem('quantity')?.value, 10) || 1);
        const plan = form?.elements.namedItem('selling_plan')?.value;
        const fullPrice = this.#prices[`${variantId}:${plan}`] ?? this.#prices[variantId];
        // Without the price, no text is better than the price of another variant.
        if (fullPrice === undefined) this.#loadVariant(variantId);
        const money = (cents) => textOf(formatMoney(cents, this.dataset.moneyFormat));

        const rows = [...this.querySelectorAll('tr[data-min]')];
        const tiers = rows.map((row) => ({ row, min: Number(row.dataset.min), pct: Number(row.dataset.pct) }));
        const active = activeTier(tiers, this.#inCart + selected);
        for (const { row, pct } of tiers) {
          this.#setText(
            row.querySelector('[data-price]'),
            fullPrice === undefined ? '…' : money(discountedPrice(fullPrice, pct)),
          );
          if (row === active?.row) row.setAttribute('aria-current', 'true');
          else row.removeAttribute('aria-current');
        }

        const template = this.#inCart > 0 ? this.dataset.textPriceInCart : this.dataset.textPrice;
        const price = active ? discountedPrice(fullPrice, active.pct) : fullPrice;
        this.#setText(
          this.querySelector('[data-status]'),
          fullPrice === undefined
            ? ''
            : template.replace('[price]', () => money(price)).replace('[count]', String(this.#inCart)),
        );
      }

      /** Screen readers announce every write to the status, so write only real changes. */
      #setText(element, text) {
        if (element.textContent !== text) element.textContent = text;
      }
    },
  );
}
