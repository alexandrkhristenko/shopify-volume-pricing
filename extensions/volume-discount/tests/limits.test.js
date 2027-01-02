import path from "path";
import { execFileSync } from "child_process";
import { beforeAll, describe, expect, test } from "vitest";
import { buildFunction, getFunctionInfo } from "@shopify/shopify-function-test-helpers";

// https://shopify.dev/docs/api/functions/latest#resource-limits
// Limits grow in proportion to the number of lines above 200.
const LINES = 200;
const MAX_INSTRUCTIONS = 11_000_000;
const MAX_INPUT_BYTES = 128_000;
const MAX_OUTPUT_BYTES = 40_000;

// Ten tiers per product. The active percentage takes 20 different values.
const tiersOf = (index) =>
  Array.from({ length: 10 }, (_, tier) => ({ min: tier + 2, pct: tier + 1 + (index % 20) / 2 }));

const company = { purchasingCompany: { company: { metafield: { jsonValue: tiersOf(0) } } } };

const cart = (count, productOf, buyerIdentity) => ({
  cart: {
    buyerIdentity,
    lines: Array.from({ length: count }, (_, index) => ({
      // Real line IDs are UUIDs and real product IDs have 14 digits.
      id: `gid://shopify/CartLine/8f14e45f-ceea-467f-9575-${String(index).padStart(12, "0")}`,
      quantity: 10,
      merchandise: {
        __typename: "ProductVariant",
        product: {
          id: `gid://shopify/Product/${16610380000000 + productOf(index)}`,
          isGiftCard: false,
          metafield: { jsonValue: tiersOf(productOf(index)) },
        },
      },
    })),
  },
  shop: { metafield: { jsonValue: tiersOf(0) } },
  localization: { language: { isoCode: "PL" } },
  discount: { discountClasses: ["PRODUCT"] },
});

describe("Platform limits", () => {
  let info;

  beforeAll(async () => {
    const functionDir = path.dirname(__dirname);
    await buildFunction(functionDir);
    info = await getFunctionInfo(functionDir);
  }, 120000);

  const run = (input) => {
    const { inputQueryPath } = info.targeting["cart.lines.discounts.generate.run"];
    return JSON.parse(
      execFileSync(
        info.functionRunnerPath,
        [
          "-f", info.wasmPath,
          "--export", "cart_lines_discounts_generate_run",
          "--json",
          "--schema-path", info.schemaPath,
          "--query-path", inputQueryPath,
        ],
        { input: JSON.stringify(input), encoding: "utf8", maxBuffer: 50 * 1024 * 1024 },
      ),
    );
  };

  test.each([
    ["200 different products", 200, (index) => index, null],
    ["200 lines of one product", 200, () => 1, null],
    ["500 different products", 500, (index) => index, null],
    ["200 different products, bought by a company", 200, (index) => index, company],
    ["500 different products, bought by a company", 500, (index) => index, company],
  ])("%s", (_, count, productOf, buyerIdentity) => {
    const input = cart(count, productOf, buyerIdentity);
    const result = run(input);
    const scale = count / LINES;
    const [operation] = result.output.operations;

    expect(result.success).toBe(true);
    expect(operation.productDiscountsAdd.candidates.flatMap(({ targets }) => targets)).toHaveLength(count);
    expect(JSON.stringify(input).length).toBeLessThan(MAX_INPUT_BYTES * scale);
    expect(result.instructions).toBeLessThan(MAX_INSTRUCTIONS * scale);
    expect(JSON.stringify(result.output).length).toBeLessThan(MAX_OUTPUT_BYTES * scale);
  }, 20000);
});
