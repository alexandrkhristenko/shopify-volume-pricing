import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {useEffect, useState} from 'preact/hooks';
import {adminRequest, messageOf, saveTiers} from '../../../shared/admin.js';
import {TierEditor} from '../../../shared/TierEditor.jsx';
import {parseStored, validateRows} from '../../../shared/tiers.js';

const KEY = 'default_tiers';

export default async () => {
  render(<AppHome />, document.body);
};

async function load() {
  const data = await adminRequest(
    `query AppHome {
      shop { id metafield(namespace: "$app", key: "${KEY}") { value } }
      currentAppInstallation { app { apiKey } }
      discountNodes(first: 100, query: "type:app") {
        nodes {
          discount {
            __typename
            ... on DiscountAutomaticApp { title status appDiscountType { appKey } }
          }
        }
      }
    }`,
  );
  const {apiKey} = data.currentAppInstallation.app;
  /** @type {{title: string, status: string}[]} */
  const discounts = data.discountNodes.nodes
    .map((/** @type {any} */ node) => node.discount)
    .filter((/** @type {any} */ discount) => discount.appDiscountType?.appKey === apiKey);
  return {
    shopId: data.shop.id,
    ...parseStored(data.shop.metafield?.value),
    discount: discounts.find(({status}) => status === 'ACTIVE') ?? discounts[0] ?? null,
  };
}

const createDiscount = () =>
  adminRequest(
    `mutation CreateDiscount($discount: DiscountAutomaticAppInput!) {
      discountAutomaticAppCreate(automaticAppDiscount: $discount) { userErrors { message } }
    }`,
    {
      discount: {
        title: 'Volume pricing',
        functionHandle: 'volume-discount',
        discountClasses: ['PRODUCT'],
        startsAt: new Date().toISOString(),
        combinesWith: {orderDiscounts: true, shippingDiscounts: true, productDiscounts: false},
      },
    },
  );

function AppHome() {
  const [store, setStore] = useState(/** @type {Awaited<ReturnType<typeof load>> | null} */ (null));
  const [rows, setRows] = useState(/** @type {import('../../../shared/tiers.js').Row[]} */ ([]));
  const [saving, setSaving] = useState('');
  const [notice, setNotice] = useState(
    /** @type {{tone: 'critical' | 'success', text: string} | null} */ (null),
  );
  const [showErrors, setShowErrors] = useState(false);
  const {tiers, errors, valid} = validateRows(rows);

  const fail = (/** @type {unknown} */ error) => setNotice({tone: 'critical', text: messageOf(error)});

  useEffect(() => {
    load().then((loaded) => {
      setStore(loaded);
      setRows(loaded.rows);
      if (!loaded.valid) {
        setShowErrors(true);
        fail('The saved tiers are not valid, so products without their own tiers get no discount.');
      }
    }, fail);
  }, []);

  async function save() {
    if (!store) return;
    if (!valid) {
      setShowErrors(true);
      fail('Correct the marked fields.');
      return;
    }
    setSaving('tiers');
    try {
      await saveTiers(store.shopId, KEY, tiers);
      setShowErrors(false);
      setNotice({tone: 'success', text: 'Default tiers saved.'});
    } catch (error) {
      fail(error);
    }
    setSaving('');
  }

  async function turnOn() {
    setSaving('discount');
    try {
      await createDiscount();
      const {discount} = await load();
      setStore((current) => current && {...current, discount});
      setNotice({tone: 'success', text: 'Volume discount created.'});
    } catch (error) {
      fail(error);
    }
    setSaving('');
  }

  return (
    <s-page heading="Volume Pricing">
      {notice && <s-banner tone={notice.tone}>{notice.text}</s-banner>}
      {!store && !notice && <s-spinner accessibilityLabel="Loading" />}
      {store && (
        <s-section heading="Discount">
          {store.discount ? (
            <s-stack gap="base">
              <s-stack direction="inline" gap="base">
                <s-text>{store.discount.title}</s-text>
                <s-badge tone={store.discount.status === 'ACTIVE' ? 'success' : 'warning'}>
                  {store.discount.status === 'ACTIVE' ? 'Active' : 'Not active'}
                </s-badge>
              </s-stack>
              <s-paragraph>
                Turn it on or off, and choose which discounts it combines with, on the Discounts
                page.
              </s-paragraph>
            </s-stack>
          ) : (
            <s-stack gap="base">
              <s-paragraph>Buyers get volume prices only while the discount exists.</s-paragraph>
              <s-stack direction="inline">
                <s-button variant="primary" loading={saving === 'discount'} onClick={turnOn}>
                  Create discount
                </s-button>
              </s-stack>
            </s-stack>
          )}
        </s-section>
      )}
      {store && (
        <s-section heading="Default tiers">
          <s-stack gap="base">
            <s-paragraph>
              They apply to every product without its own tiers. Quantity adds up across the
              variants of one product.
            </s-paragraph>
            <TierEditor
              rows={rows}
              errors={showErrors ? errors : []}
              disabled={saving === 'tiers'}
              onChange={(next) => {
                setRows(next);
                setNotice(null);
              }}
            />
            <s-stack direction="inline">
              <s-button
                variant={store.discount ? 'primary' : 'secondary'}
                loading={saving === 'tiers'}
                onClick={save}
              >
                Save tiers
              </s-button>
            </s-stack>
          </s-stack>
        </s-section>
      )}
    </s-page>
  );
}
