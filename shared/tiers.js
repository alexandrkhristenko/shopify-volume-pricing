// Same rules as extensions/volume-discount/src/tiers.rs.
export const MAX_TIERS = 10;
const MAX_MIN = 2147483647;

/** @typedef {{min: number, pct: number}} Tier */
/** @typedef {{min: string, pct: string}} Row Values as typed in the form */
/** @typedef {{min?: string, pct?: string}} RowErrors */

/** @param {string} text */
const toNumber = (text) => (text.trim() === '' ? NaN : Number(text));

/**
 * @param {Row[]} rows
 * @returns {{tiers: Tier[], errors: RowErrors[], valid: boolean}}
 */
export function validateRows(rows) {
  const parsed = rows.map((row) => ({min: toNumber(row.min), pct: toNumber(row.pct)}));
  const errors = parsed.map(({min, pct}, index) => {
    /** @type {RowErrors} */
    const error = {};
    if (!Number.isInteger(min) || min < 2 || min > MAX_MIN) {
      error.min = 'Enter a whole number of at least 2';
    } else if (parsed.findIndex((other) => other.min === min) !== index) {
      error.min = 'This quantity is already used';
    }
    if (!(pct > 0 && pct <= 100)) {
      error.pct = 'Enter a percentage above 0 and up to 100';
    }
    return error;
  });
  const valid = rows.length <= MAX_TIERS && errors.every((error) => !error.min && !error.pct);
  return {tiers: valid ? parsed.sort((a, b) => a.min - b.min) : [], errors, valid};
}

/**
 * Reads a stored value. `valid` is false when the discount function would ignore the list.
 * @param {string | null | undefined} json
 * @returns {{rows: Row[], valid: boolean}}
 */
export function parseStored(json) {
  if (!json) return {rows: [], valid: true};
  let value;
  try {
    value = JSON.parse(json);
  } catch {
    return {rows: [], valid: false};
  }
  const wellTyped =
    Array.isArray(value) &&
    value.every((tier) => typeof tier?.min === 'number' && typeof tier?.pct === 'number');
  if (!wellTyped) return {rows: [], valid: false};
  const rows = value.map((/** @type {Tier} */ {min, pct}) => ({min: String(min), pct: String(pct)}));
  return {rows, valid: validateRows(rows).valid};
}
