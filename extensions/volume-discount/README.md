# Volume discount

A [Shopify Function](https://shopify.dev/docs/apps/build/functions) in Rust that calculates the discount in the cart and at checkout.

**Input:** the lines of the cart, the tiers of each product, the default tiers of the shop, and the language of the buyer. See the [query](src/cart_lines_discounts_generate_run.graphql).

**Output:** one discount for each percentage, with all the lines that get it.

Rules:

- The quantity adds up across all variants of one product.
- The highest tier that the quantity reaches applies.
- Tiers of a product replace the default tiers. An empty list turns the discount off for this product.
- One invalid tier makes the whole list invalid, and an invalid list gives no discount.
- Gift cards never get a discount.

`npm test` builds the function and runs it on the carts in [`tests/fixtures`](tests/fixtures). It also checks the [limits of the platform](https://shopify.dev/docs/api/functions/latest#resource-limits) with 200 and 500 lines.
