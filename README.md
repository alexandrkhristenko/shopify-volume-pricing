# Volume Pricing

A Shopify app that gives quantity discounts per product. Work in progress.

- [Spec](docs/SPEC.md)
- [Research](docs/RESEARCH.md)

## Parts

- `extensions/volume-discount`: Discount Function in Rust
- `extensions/product-tiers`: tiers of one product, a block on the product page in the admin
- `extensions/app-home`: default tiers and the discount, the main page of the app
- `extensions/volume-pricing-block`: tier table for the product page of the store, a theme app block
- `shared`: code used by both admin extensions

## Test

Requires Node.js 22.20 or later, Rust with the `wasm32-unknown-unknown` target, and Shopify CLI.

```sh
npm install
npm run typecheck
npm test
```
