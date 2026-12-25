import {
  coreServices,
  createBackendModule,
} from '@backstage/backend-plugin-api';
import { catalogProcessingExtensionPoint } from '@backstage/plugin-catalog-node';
import { FleetEntityProvider } from './FleetEntityProvider';

export default createBackendModule({
  pluginId: 'catalog',
  moduleId: 'fleet',
  register({ registerInit }) {
    registerInit({
      deps: {
        catalog: catalogProcessingExtensionPoint,
        urlReader: coreServices.urlReader,
        logger: coreServices.logger,
        scheduler: coreServices.scheduler,
      },
      async init({ catalog, urlReader, logger, scheduler }) {
        catalog.addEntityProvider(
          new FleetEntityProvider(
            urlReader,
            logger,
            scheduler.createScheduledTaskRunner({
              frequency: { minutes: 5 },
              timeout: { minutes: 3 },
            }),
          ),
        );
      },
    });
  },
});
