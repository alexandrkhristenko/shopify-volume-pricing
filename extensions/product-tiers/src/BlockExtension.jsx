import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {TiersBlock} from '../../../shared/TiersBlock.jsx';

export default async () => {
  render(
    <TiersBlock
      owner="product"
      ownerId={shopify.data.selected[0].id}
      label="Volume discount for this product"
      options={{
        default: 'Use the default tiers',
        custom: 'Use tiers of this product',
        off: 'No volume discount',
      }}
    />,
    document.body,
  );
};
