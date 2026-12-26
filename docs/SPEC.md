# Volume Pricing: spec

Status: approved on 2026-12-26.

## Goal

A merchant sets quantity tiers. A buyer sees them on the product page and gets the discount in the cart and at checkout. The app has no server and no database.

## Tiers

```json
[{ "min": 10, "pct": 5 }, { "min": 50, "pct": 12 }]
```

- Percentages only.
- `min` is an integer of at least 2 and unique. `pct` is above 0 and at most 100. At most 10 tiers.
- The highest tier with `min` not above the quantity applies.
- Quantity adds up across all variants and cart lines of one product, never across products.
- Product tiers fully replace the default tiers. An empty list on a product means no volume discount for it.
- Tiers are the same for every customer.
- Gift cards never get a volume discount.

## Where tiers live

| Data | Owner | Metafield | Edited in |
| --- | --- | --- | --- |
| Product tiers | Product | `$app:tiers` | Block on the product page in the admin |
| Default tiers | Shop | `$app:default_tiers` | App home page |

Default tiers live on the shop and not on the discount, because Liquid cannot read discount metafields. The function and the storefront table must read the same tiers.

## Parts

1. **`volume-discount`**: Discount Function in Rust, target `cart.lines.discounts.generate.run`. One invalid tier makes the whole list invalid. An invalid list gives no discount and never an error, and an invalid product list does not fall back to the default tiers.
2. **`product-tiers`**: admin UI extension, a block on the product page.
3. **`app-home`**: app home page hosted by Shopify. Edits default tiers, and creates the automatic discount if it does not exist.
4. **`volume-pricing-block`**: theme app extension, an app block for the product page.

## Discount

One automatic discount of class `PRODUCT`. By default it combines with order and shipping discounts, not with other product discounts. The merchant can change this on the native discount page.

## Storefront block

- Shows a tier table, the active tier and the unit price for the selected quantity.
- Counts units of the product already in the cart.
- Plain JavaScript, no framework. Usable by keyboard, and changes are announced to screen readers.
- Supported themes: Dawn and Horizon.
- Without JavaScript the table still shows.

## Limitations to state in the README

- The block cannot tell whether the discount is active. If the merchant pauses the discount, they also remove the block.
- No customer-specific tiers, no fixed prices.
- Custom distribution needs Shopify Plus.

## Tests

- Function: platform limits on carts with 200 and 500 lines, and fixtures for tier edges, variants, several products, product tiers over default tiers, empty and invalid tiers.
- Block: unit tests for tier choice and price calculation.
- One end-to-end check on the demo store: table, cart and checkout show the same price.
- CI runs lint, function build and all tests except the demo store check.

## Order of work

1. Function reads tiers from metafields.
2. Product block and app home page.
3. Storefront block.
4. CI, README, screenshots and video.
