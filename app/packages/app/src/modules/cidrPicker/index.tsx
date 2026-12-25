import { createFrontendModule } from '@backstage/frontend-plugin-api';
import {
  createFormField,
  FormFieldBlueprint,
} from '@backstage/plugin-scaffolder-react/alpha';
import { CidrPicker } from './CidrPicker';

const cidrPickerField = FormFieldBlueprint.make({
  name: 'cidr-picker',
  params: {
    field: async () =>
      createFormField({ name: 'CidrPicker', component: CidrPicker }),
  },
});

export const cidrPickerModule = createFrontendModule({
  pluginId: 'scaffolder',
  extensions: [cidrPickerField],
});
