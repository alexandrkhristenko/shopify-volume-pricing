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
    apiKey,
    shopId: data.shop.id,
    ...parseStored(data.shop.metafield?.value),
    discount: discounts.find(({status}) => status === 'ACTIVE') ?? discounts[0] ?? null,
  };
}

async function createDiscount() {
  const {discountAutomaticAppCreate: created} = await adminRequest(
    `mutation CreateDiscount($discount: DiscountAutomaticAppInput!) {
      discountAutomaticAppCreate(automaticAppDiscount: $discount) {
        automaticAppDiscount { title status }
        userErrors { message }
      }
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
  return created.automaticAppDiscount;
}

/** Opens the theme editor with the block already added to the main section of the product page. */
const blockLink = (/** @type {string} */ apiKey) =>
  `shopify://admin/themes/current/editor?template=product&addAppBlockId=${apiKey}/volume-tiers&target=mainSection`;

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
      // Somebody can have created it in another tab. A second one would only confuse the merchant.
      const discount = (await load()).discount ?? (await createDiscount());
      setStore((current) => current && {...current, discount});
      setNotice({tone: 'success', text: 'The volume discount exists.'});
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
              variants of one product. A company can have its own tiers: open it under Customers and
              add the Company volume tiers block.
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
      {store && (
        <s-section heading="Product page">
          <s-stack gap="base">
            <s-paragraph>
              Buyers see the tiers and their unit price in the Volume tiers block. Add it to the
              product template, move it next to the price, and save the theme.
            </s-paragraph>
            <s-stack direction="inline">
              <s-button href={blockLink(store.apiKey)} target="_blank">
                Add the block to the theme
              </s-button>
            </s-stack>
          </s-stack>
        </s-section>
      )}
    </s-page>
  );
}
