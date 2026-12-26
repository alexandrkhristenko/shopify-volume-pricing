/**
 * Runs an Admin API operation as the app, straight from the extension.
 * @param {string} query
 * @param {Record<string, unknown>} [variables]
 */
export async function adminRequest(query, variables) {
  const response = await fetch('shopify:admin/api/2026-07/graphql.json', {
    method: 'POST',
    body: JSON.stringify({query, variables}),
  });
  if (!response.ok) throw new Error(`Shopify returned status ${response.status}`);
  const {data, errors} = await response.json();
  if (errors?.length) throw new Error(errors.map((/** @type {any} */ e) => e.message).join('. '));
  for (const payload of Object.values(data)) {
    const userErrors = /** @type {any} */ (payload)?.userErrors;
    if (userErrors?.length) {
      throw new Error(userErrors.map((/** @type {any} */ e) => e.message).join('. '));
    }
  }
  return data;
}

/**
 * @param {string} ownerId
 * @param {string} key
 * @param {import('./tiers.js').Tier[]} tiers
 */
export function saveTiers(ownerId, key, tiers) {
  return adminRequest(
    `mutation SaveTiers($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) { userErrors { message } }
    }`,
    {metafields: [{ownerId, namespace: '$app', key, type: 'json', value: JSON.stringify(tiers)}]},
  );
}

/** @param {unknown} error */
export const messageOf = (error) => (error instanceof Error ? error.message : String(error));
