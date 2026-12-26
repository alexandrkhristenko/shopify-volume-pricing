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
      #abort;
      #cartWatcher;
      #formWatcher;
      #timer;

      connectedCallback() {
        this.#abort = new AbortController();
        const { signal } = this.#abort;
        // Themes update inputs in their own handlers, so read them one task later.
        const refresh = () => {
          clearTimeout(this.#timer);
          this.#timer = setTimeout(() => this.isConnected && this.#render());
        };
        for (const type of ['input', 'change', 'click']) {
          document.addEventListener(type, refresh, { signal });
        }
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
        try {
          const response = await fetch(`${this.dataset.cartUrl}.js`);
          const { items } = await response.json();
          this.#inCart = items
            .filter((item) => String(item.product_id) === this.dataset.productId)
            .reduce((sum, item) => sum + item.quantity, 0);
          this.#render();
        } catch {
          // Without the cart the table still shows the tiers for the selected quantity.
        }
      }

      /**
       * The product form of this product: it holds one of its variant IDs.
       * Themes can have a second one, for installments, without a quantity.
       */
      #form(prices) {
        const forms = [...document.querySelectorAll('form[action*="/cart/add"]')];
        const own = forms.filter((form) => form.elements.namedItem('id')?.value in prices);
        const section = this.closest('.shopify-section');
        const near = own.filter((form) => section?.contains(form));
        const candidates = near.length > 0 ? near : own;
        return candidates.find((form) => form.elements.namedItem('quantity')) ?? candidates[0];
      }

      #render() {
        const prices = JSON.parse(this.querySelector('[data-prices]').textContent);
        const form = this.#form(prices);
        const variantId = form?.elements.namedItem('id').value ?? this.dataset.variantId;
        const selected = Math.max(1, parseInt(form?.elements.namedItem('quantity')?.value, 10) || 1);
        const money = (cents) => textOf(formatMoney(cents, this.dataset.moneyFormat));

        const rows = [...this.querySelectorAll('tr[data-min]')];
        const tiers = rows.map((row) => ({ row, min: Number(row.dataset.min), pct: Number(row.dataset.pct) }));
        const active = activeTier(tiers, this.#inCart + selected);
        for (const { row, pct } of tiers) {
          this.#setText(row.querySelector('[data-price]'), money(discountedPrice(prices[variantId], pct)));
          if (row === active?.row) row.setAttribute('aria-current', 'true');
          else row.removeAttribute('aria-current');
        }

        const template = this.#inCart > 0 ? this.dataset.textPriceInCart : this.dataset.textPrice;
        const price = active ? discountedPrice(prices[variantId], active.pct) : prices[variantId];
        this.#setText(
          this.querySelector('[data-status]'),
          template.replace('[price]', () => money(price)).replace('[count]', String(this.#inCart)),
        );
      }

      /** Screen readers announce every write to the status, so write only real changes. */
      #setText(element, text) {
        if (element.textContent !== text) element.textContent = text;
      }
    },
  );
}
