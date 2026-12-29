import {MAX_TIERS} from './tiers.js';

/**
 * @param {{
 *   rows: import('./tiers.js').Row[],
 *   errors: import('./tiers.js').RowErrors[],
 *   disabled?: boolean,
 *   onChange: (rows: import('./tiers.js').Row[]) => void,
 * }} props
 */
export function TierEditor({rows, errors, disabled, onChange}) {
  /** @param {number} index @param {Partial<import('./tiers.js').Row>} change */
  const update = (index, change) =>
    onChange(rows.map((row, i) => (i === index ? {...row, ...change} : row)));

  // Labels show once, above the first row: Shopify cuts off tall admin blocks.
  const labels = (/** @type {number} */ index) => (index === 0 ? 'visible' : 'exclusive');

  return (
    <s-stack gap="small">
      {rows.map((row, index) => (
        <s-grid key={index} gridTemplateColumns="1fr 1fr auto" gap="base" alignItems="end">
          <s-number-field
            label={index === 0 ? 'Minimum quantity' : `Minimum quantity, tier ${index + 1}`}
            labelAccessibilityVisibility={labels(index)}
            min={2}
            step={1}
            inputMode="numeric"
            value={row.min}
            error={errors[index]?.min}
            disabled={disabled}
            onInput={(event) => update(index, {min: event.currentTarget.value})}
          />
          <s-number-field
            label={index === 0 ? 'Discount' : `Discount, tier ${index + 1}`}
            labelAccessibilityVisibility={labels(index)}
            suffix="%"
            min={0}
            max={100}
            step={0.01}
            inputMode="decimal"
            value={row.pct}
            error={errors[index]?.pct}
            disabled={disabled}
            onInput={(event) => update(index, {pct: event.currentTarget.value})}
          />
          <s-button
            icon="delete"
            variant="tertiary"
            accessibilityLabel={`Remove tier ${index + 1}`}
            disabled={disabled}
            onClick={() => onChange(rows.filter((_, i) => i !== index))}
          />
        </s-grid>
      ))}
      <s-stack direction="inline">
        <s-button
          icon="plus"
          disabled={disabled || rows.length >= MAX_TIERS}
          onClick={() => onChange([...rows, {min: '', pct: ''}])}
        >
          Add tier
        </s-button>
      </s-stack>
    </s-stack>
  );
}
