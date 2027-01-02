# Volume Pricing

[![CI](https://github.com/oleksandr-khrystenko/shopify-volume-pricing/actions/workflows/ci.yml/badge.svg)](https://github.com/oleksandr-khrystenko/shopify-volume-pricing/actions/workflows/ci.yml)

A Shopify app for quantity discounts: buy more of one product, pay less for each unit. It has no server and no database. Everything runs on Shopify.

[Watch the video](https://khrystenko.dev/shopify-apps#volume-pricing) (79 seconds, no sound).

![Product page with a tier table. The active tier and the unit price change with the quantity and the variant.](docs/images/storefront.gif)

The table counts the units that are already in the cart. The cart and the checkout charge the price that the table shows:

<img src="docs/images/checkout.png" width="446" alt="Checkout with 6 units, a 20% volume discount and the total of 119.76 zł">

## How it works

```mermaid
flowchart LR
  home[App home page] -->|default tiers| shop[(Shop metafield)]
  block[Block on the product page in the admin] -->|product tiers| product[(Product metafield)]
  b2b[Block on the company page in the admin] -->|company tiers| company[(Company metafield)]
  shop --> function[Discount Function]
  product --> function
  company --> function
  shop --> table[Tier table in the theme]
  product --> table
  company --> table
  function --> cart[Cart and checkout]
```

| Part | What it does | Built with |
| --- | --- | --- |
| [`volume-discount`](extensions/volume-discount) | Calculates the discount in the cart and at checkout | Shopify Functions, Rust |
| [`app-home`](extensions/app-home) | Edits the default tiers and creates the discount | Admin UI extension, Preact |
| [`product-tiers`](extensions/product-tiers) | Edits the tiers of one product | Admin UI extension, Preact |
| [`company-tiers`](extensions/company-tiers) | Edits the tiers of one company (B2B) | Admin UI extension, Preact |
| [`volume-pricing-block`](extensions/volume-pricing-block) | Shows the tiers and the unit price to buyers | Theme app extension, Liquid, plain JavaScript |

### Default tiers

![App home page with an active discount and three default tiers](docs/images/app-home.png)

### Tiers of one product

A product can use the default tiers, its own tiers, or no volume discount.

![Block on the product page in the admin with two tiers](docs/images/product-tiers.png)

### Tiers of one company (B2B)

A company can use the same tiers as other customers, its own tiers, or no volume discount. Its own tiers replace the product tiers and the default tiers. A product without a volume discount stays without one.

## Decisions

- **One source of tiers.** The function and the theme read the same metafields. Default tiers live on the shop, because Liquid cannot read the metafields of a discount.
- **Invalid tiers never break a cart.** If one tier in a list is invalid, the function ignores the whole list and gives no discount.
- **Large carts stay within the platform limits.** The first version used about twice the allowed instructions on a cart with 500 lines. The function now groups lines in one pass. With ten tiers on every product, it uses 9.3 of 11 million instructions for 200 lines, and 23.1 of 27.5 million for 500. Tests check these limits.
- **The rules cannot drift apart.** Tier lists are checked in Rust, JavaScript and Liquid. The same invalid lists run through all three in the tests.
- **The table shows the price that the cart charges.** This includes subscription prices, and variants after the first 250, which Liquid does not list.
- **The table does not depend on one theme.** It reads the standard product form, not the events of a theme. It was checked in Horizon and Dawn.

The [spec](docs/SPEC.md) has the full rules, and the [research](docs/RESEARCH.md) compares the ways to build this on Shopify.

## Run it

You need:

- Node.js 24.5 or later, or 22.20 or later in version 22
- Rust with the `wasm32-unknown-unknown` target
- a Shopify development store

```sh
git clone https://github.com/oleksandr-khrystenko/shopify-volume-pricing.git
cd shopify-volume-pricing
npm install
```

Create an app in the [Dev Dashboard](https://dev.shopify.com/dashboard) and put its client ID in `client_id` in `shopify.app.toml`. Do not use `shopify app config link`: it can remove settings that this app needs from the file.

```sh
npm run dev
```

Then, in the admin of your store:

1. Open **Volume Pricing**, set the default tiers and click **Create discount**.
2. Open a product and add the **Volume tiers** block to set tiers for that product.
3. For B2B, open a company and add the **Company volume tiers** block to set tiers for that company.
4. In **Volume Pricing**, click **Add the block to the theme**, move the block next to the price and save the theme.

## Test

```sh
npm test
npm run typecheck
npm run theme-check
```

The tests need no Shopify account. They run the compiled function on carts with known results. They also render the theme block and use it like a buyer: change the variant, the quantity, the subscription and the cart. CI runs all of this, `cargo fmt` and `clippy` on every push to `main` and every pull request.

## Limitations

- Discounts are percentages only. There are no fixed prices.
- Only companies can have their own tiers, not single customers or company locations.
- The table does not show the quantity price breaks of a B2B catalog. They are a separate feature of Shopify.
- On a subscription, only the first order gets the volume discount. This is the default of Shopify for automatic discounts.
- Buyers see the texts in English, Polish or German. Other languages show English.
- Gift cards never get a volume discount.
- The table does not know whether the discount is active. If you pause the discount, remove the block too.
- Custom apps that contain Functions work only on Shopify Plus and development stores. Apps from the Shopify App Store work on any plan.

## Author

Built by [Oleksandr Khrystenko](https://khrystenko.dev), senior web developer & team lead.

## License

[MIT](LICENSE)
