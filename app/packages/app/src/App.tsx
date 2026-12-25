import { createApp } from '@backstage/frontend-defaults';
import catalogPlugin from '@backstage/plugin-catalog/alpha';
import { cidrPickerModule } from './modules/cidrPicker';
import { docsModule } from './modules/docs';
import { navModule } from './modules/nav';
import { signInModule } from './modules/signIn';

export default createApp({
  features: [
    catalogPlugin,
    navModule,
    signInModule,
    docsModule,
    cidrPickerModule,
  ],
});
