import { createFrontendModule } from '@backstage/frontend-plugin-api';
import techdocsPlugin from '@backstage/plugin-techdocs/alpha';

const DOCS_URL = 'https://docs.logisticsonline.nl/';

// The "Docs" page shows the published documentation site. TechDocs pages of catalog entities
// keep their own reader at /docs/:namespace/:kind/:name.
const docsSitePage = techdocsPlugin.getExtension('page:techdocs').override({
  params: {
    loader: async () => (
      <iframe
        src={DOCS_URL}
        title="LogisticsPet documentation"
        style={{ border: 0, width: '100%', height: '100vh' }}
      />
    ),
  },
});

export const docsModule = createFrontendModule({
  pluginId: 'techdocs',
  extensions: [docsSitePage],
});
