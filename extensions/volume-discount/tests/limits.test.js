import path from "path";
import { execFileSync } from "child_process";
import { beforeAll, describe, expect, test } from "vitest";
import { buildFunction, getFunctionInfo } from "@shopify/shopify-function-test-helpers";

// https://shopify.dev/docs/api/functions/latest#resource-limits
// Limits grow in proportion to the number of lines above 200.
const LINES = 200;
const MAX_INSTRUCTIONS = 11_000_000;
const MAX_OUTPUT_BYTES = 40_000;

const cart = (count, productOf) => ({
  cart: {
    lines: Array.from({ length: count }, (_, index) => ({
      id: `gid://shopify/CartLine/${index}`,
      quantity: 10,
      merchandise: {
        __typename: "ProductVariant",
        product: { id: `gid://shopify/Product/${productOf(index)}` },
      },
    })),
  },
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
    ["200 different products", 200, (index) => index],
    ["200 lines of one product", 200, () => 1],
    ["500 different products", 500, (index) => index],
  ])("%s", (_, count, productOf) => {
    const result = run(cart(count, productOf));
    const scale = count / LINES;
    const [operation] = result.output.operations;

    expect(result.success).toBe(true);
    expect(operation.productDiscountsAdd.candidates[0].targets).toHaveLength(count);
    expect(result.instructions).toBeLessThan(MAX_INSTRUCTIONS * scale);
    expect(JSON.stringify(result.output).length).toBeLessThan(MAX_OUTPUT_BYTES * scale);
  }, 20000);
});
