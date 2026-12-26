import {describe, expect, test} from 'vitest';
import {
  activeTier,
  discountedPrice,
  formatMoney,
} from '../extensions/volume-pricing-block/assets/volume-tiers.js';

describe('activeTier', () => {
  const tiers = [{min: 50, pct: 12.5}, {min: 10, pct: 5}];

  test.each([[1, undefined], [9, undefined], [10, 5], [49, 5], [50, 12.5], [999, 12.5]])(
    'quantity %i gives %s',
    (quantity, pct) => expect(activeTier(tiers, quantity)?.pct).toBe(pct),
  );
});

describe('discountedPrice', () => {
  // Unit prices taken from real carts on the demo store.
  test.each([
    [4995, 10, 17984 / 4],
    [2495, 10, 13476 / 6],
    [74995, 5, 712460 / 10],
    [74995, 8, 1724900 / 25],
  ])('%i cents with %d%% off', (cents, pct, expected) => {
    expect(discountedPrice(cents, pct)).toBe(expected);
  });

  test('does not lose a cent to floating point', () => {
    expect(discountedPrice(100, 58)).toBe(42);
    expect(discountedPrice(1000, 1.1)).toBe(989);
    expect(discountedPrice(2495, 100)).toBe(0);
  });
});

describe('formatMoney', () => {
  test.each([
    ['${{amount}}', '$1,234,567.89'],
    ['{{ amount_with_comma_separator }} zł', '1.234.567,89 zł'],
    ['{{amount_no_decimals}} kr', '1,234,568 kr'],
    ['{{amount_with_space_separator}} €', '1 234 567,89 €'],
    ["CHF {{amount_with_apostrophe_separator}}", "CHF 1'234'567.89"],
  ])('%s', (format, expected) => expect(formatMoney(123456789, format)).toBe(expected));

  test('keeps cents of small prices', () => {
    expect(formatMoney(5, '{{amount}}')).toBe('0.05');
  });
});
