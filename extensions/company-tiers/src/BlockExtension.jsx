import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {TiersBlock} from '../../../shared/TiersBlock.jsx';

export default async () => {
  render(
    <TiersBlock
      owner="company"
      ownerId={shopify.data.selected[0].id}
      label="Volume discount for this company"
      options={{
        default: 'Same as other customers',
        custom: 'Use tiers of this company',
        off: 'No volume discount',
      }}
    />,
    document.body,
  );
};
