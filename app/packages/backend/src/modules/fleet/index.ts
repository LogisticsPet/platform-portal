import { createBackendModule } from '@backstage/backend-plugin-api';
import { scaffolderActionsExtensionPoint } from '@backstage/plugin-scaffolder-node';
import { createFleetAddAction } from './fleetAddAction';

export default createBackendModule({
  pluginId: 'scaffolder',
  moduleId: 'fleet',
  register({ registerInit }) {
    registerInit({
      deps: { scaffolder: scaffolderActionsExtensionPoint },
      async init({ scaffolder }) {
        scaffolder.addActions(createFleetAddAction());
      },
    });
  },
});
