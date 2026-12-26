import {readFileSync} from 'node:fs';
import {describe, expect, test} from 'vitest';
import {MAX_TIERS, parseStored, validateRows} from '../shared/tiers.js';

const row = (min, pct) => ({min, pct});

describe('validateRows', () => {
  test('returns tiers sorted by quantity', () => {
    expect(validateRows([row('50', '12.5'), row('10', '5')])).toMatchObject({
      valid: true,
      tiers: [{min: 10, pct: 5}, {min: 50, pct: 12.5}],
    });
  });

  test('accepts an empty list and the limits', () => {
    expect(validateRows([]).valid).toBe(true);
    expect(validateRows([row('2', '100'), row('2147483647', '0.01')]).valid).toBe(true);
  });

  test.each(['', ' ', '1', '0', '-5', '2.5', 'abc', '2147483648'])('rejects quantity "%s"', (min) => {
    const result = validateRows([row(min, '5')]);
    expect(result.valid).toBe(false);
    expect(result.tiers).toEqual([]);
    expect(result.errors[0].min).toBeTruthy();
    expect(result.errors[0].pct).toBeUndefined();
  });

  test.each(['', '0', '-1', '100.01', 'abc'])('rejects percentage "%s"', (pct) => {
    const result = validateRows([row('10', pct)]);
    expect(result.valid).toBe(false);
    expect(result.errors[0].pct).toBeTruthy();
  });

  test('marks only the second of two equal quantities', () => {
    const {errors, valid} = validateRows([row('10', '5'), row('10', '6')]);
    expect(valid).toBe(false);
    expect(errors[0].min).toBeUndefined();
    expect(errors[1].min).toBeTruthy();
  });

  test('limits the number of tiers', () => {
    const rows = (count) => Array.from({length: count}, (_, i) => row(String(i + 2), '5'));
    expect(validateRows(rows(MAX_TIERS)).valid).toBe(true);
    expect(validateRows(rows(MAX_TIERS + 1)).valid).toBe(false);
  });
});

describe('parseStored', () => {
  test('reads a saved list', () => {
    expect(parseStored('[{"min":10,"pct":5}]')).toEqual({rows: [row('10', '5')], valid: true});
  });

  test('treats a missing value as an empty valid list', () => {
    expect(parseStored(null)).toEqual({rows: [], valid: true});
    expect(parseStored('[]')).toEqual({rows: [], valid: true});
  });

  test('agrees with the discount function on invalid lists', () => {
    const fixture = JSON.parse(
      readFileSync(
        new URL(
          '../extensions/volume-discount/tests/fixtures/invalid-product-tiers-give-no-discount.json',
          import.meta.url,
        ),
        'utf8',
      ),
    );
    const lists = fixture.payload.input.cart.lines.map(
      ({merchandise}) => merchandise.product.metafield.jsonValue,
    );
    expect(lists.length).toBeGreaterThan(5);
    for (const list of lists) expect(parseStored(JSON.stringify(list)).valid).toBe(false);
  });

  test('does not throw on broken JSON', () => {
    expect(parseStored('{')).toEqual({rows: [], valid: false});
  });
});
