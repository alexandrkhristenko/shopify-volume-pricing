# Volume pricing on Shopify: options

Checked against shopify.dev and a dev store on 2026-12-26, except the items under "Not verified".

## Options

| Option | How it works | Trade-offs |
| --- | --- | --- |
| **Discount Function** (chosen) | Reads cart quantities and returns a percentage per line | Native in cart and checkout. The price on the product page does not change by itself |
| Cart Transform `lineUpdate` | Changes the line price itself | No visible discount line. Development stores and Shopify Plus only |
| B2B catalogs with quantity price breaks | Native price breaks in price lists | No code. B2B customers only |
| Draft orders through the Admin API | A server sets any price | Loses the native cart flow |
| Pack variants (1 / 10 / 50) | One variant per pack size | No app. Not real quantity tiers |

## Constraints that shape the design

| Constraint | Consequence |
| --- | --- |
| Custom apps with Functions run only on Shopify Plus. Public App Store apps run on any plan | The demo runs on a development store |
| A store can activate at most 25 discount functions | One discount covers the whole store, not one discount per product |
| Functions have no network access | All configuration comes from metafields in the input query |
| 11 million instructions, 128 kB of input and 40 kB of output for up to 200 cart lines, growing in proportion above that | Rust, a small input query, compact JSON tiers, one discount candidate per tier. `tests/limits.test.js` checks it |
| Liquid cannot read a discount's metafields | Default tiers cannot live only on the discount: see the [spec](SPEC.md#where-tiers-live) |

## Verified on the demo store

A function with a fixed tier of 10% from 10 units, on a product with two variants:

| Cart | Result |
| --- | --- |
| 6 + 4 units | 349.50 PLN becomes 314.60 PLN, "10% volume discount" on both lines |
| 5 + 4 units | No discount |

Checkout shows the same total and the same discount on both lines.

A subscription with 15% off, next to 3 units of another variant: the table shows 19.09 PLN instead of 21.21 PLN, and the cart charges 19.09 PLN. Checked on 2026-12-30.

## Not verified

- Behavior in POS and draft orders, and in later orders of a subscription.
- Rounding in currencies without decimals, such as yen.
- Product feeds and structured data: they are expected to show the base price.
