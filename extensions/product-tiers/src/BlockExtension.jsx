import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {useEffect, useState} from 'preact/hooks';
import {adminRequest, messageOf, saveTiers} from '../../../shared/admin.js';
import {TierEditor} from '../../../shared/TierEditor.jsx';
import {parseStored, validateRows} from '../../../shared/tiers.js';

const KEY = 'tiers';

export default async () => {
  render(<ProductTiers />, document.body);
};

/** @param {string} id */
async function load(id) {
  const {product} = await adminRequest(
    `query ProductTiers($id: ID!) {
      product(id: $id) { metafield(namespace: "$app", key: "${KEY}") { value } }
    }`,
    {id},
  );
  const stored = product?.metafield?.value;
  const {rows, valid} = parseStored(stored);
  const mode = !stored ? 'default' : valid && rows.length === 0 ? 'off' : 'custom';
  return {mode, rows, valid};
}

/** @param {string} ownerId */
const removeTiers = (ownerId) =>
  adminRequest(
    `mutation RemoveTiers($metafields: [MetafieldIdentifierInput!]!) {
      metafieldsDelete(metafields: $metafields) { userErrors { message } }
    }`,
    {metafields: [{ownerId, namespace: '$app', key: KEY}]},
  );

function ProductTiers() {
  const productId = shopify.data.selected[0].id;
  const [mode, setMode] = useState('default');
  const [rows, setRows] = useState(/** @type {import('../../../shared/tiers.js').Row[]} */ ([]));
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    load(productId).then(
      (stored) => {
        setMode(stored.mode);
        setRows(stored.rows);
        setShowErrors(!stored.valid);
        setMessage(stored.valid ? '' : 'The saved tiers are not valid, so this product gets no volume discount.');
        setStatus(stored.valid ? 'ready' : 'error');
      },
      (error) => {
        setMessage(messageOf(error));
        setStatus('failed');
      },
    );
  }, [productId]);

  const {tiers, errors, valid} = validateRows(rows);
  const busy = status === 'loading' || status === 'saving';

  const edit = (/** @type {() => void} */ change) => {
    change();
    setStatus('ready');
  };

  async function save() {
    if (mode === 'custom' && (!valid || rows.length === 0)) {
      setShowErrors(true);
      setMessage(rows.length === 0 ? 'Add at least one tier.' : 'Correct the marked fields.');
      setStatus('error');
      return;
    }
    setStatus('saving');
    try {
      if (mode === 'default') await removeTiers(productId);
      else await saveTiers(productId, KEY, mode === 'custom' ? tiers : []);
      setShowErrors(false);
      setStatus('saved');
    } catch (error) {
      setMessage(messageOf(error));
      setStatus('error');
    }
  }

  if (status === 'loading') {
    return (
      <s-admin-block heading="Volume tiers">
        <s-spinner accessibilityLabel="Loading volume tiers" />
      </s-admin-block>
    );
  }
  if (status === 'failed') {
    return (
      <s-admin-block heading="Volume tiers">
        <s-banner tone="critical">{message}</s-banner>
      </s-admin-block>
    );
  }

  return (
    <s-admin-block heading="Volume tiers">
      <s-stack gap="base">
        {status === 'error' && <s-banner tone="critical">{message}</s-banner>}
        <s-select
          label="Volume discount for this product"
          value={mode}
          disabled={busy}
          onChange={(event) => {
            const {value} = event.currentTarget;
            edit(() => setMode(value));
          }}
        >
          <s-option value="default">Use the default tiers</s-option>
          <s-option value="custom">Use tiers of this product</s-option>
          <s-option value="off">No volume discount</s-option>
        </s-select>
        {mode === 'custom' && (
          <TierEditor
            rows={rows}
            errors={showErrors ? errors : []}
            disabled={busy}
            onChange={(next) => edit(() => setRows(next))}
          />
        )}
        <s-stack direction="inline" gap="base" alignItems="center">
          <s-button variant="primary" loading={status === 'saving'} onClick={save}>
            Save tiers
          </s-button>
          <s-stack accessibilityRole="status">
            {status === 'saved' && <s-text tone="success">Volume tiers saved.</s-text>}
          </s-stack>
        </s-stack>
      </s-stack>
    </s-admin-block>
  );
}
