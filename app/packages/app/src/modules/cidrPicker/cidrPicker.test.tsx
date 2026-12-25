import { catalogApiRef } from '@backstage/plugin-catalog-react';
import { catalogApiMock } from '@backstage/plugin-catalog-react/testUtils';
import { renderTestApp } from '@backstage/frontend-test-utils';
import scaffolderPlugin from '@backstage/plugin-scaffolder/alpha';
import { scaffolderApiRef } from '@backstage/plugin-scaffolder-react';
import { fireEvent, screen } from '@testing-library/react';
import { cidrPickerModule } from '.';
import { CIDR_ANNOTATION } from './CidrPicker';

const platform = (name: string, cidr: string) => ({
  apiVersion: 'backstage.io/v1alpha1',
  kind: 'Resource',
  metadata: { name, annotations: { [CIDR_ANNOTATION]: cidr } },
  spec: { type: 'kubernetes-cluster', owner: 'platform-engineering' },
});

describe('CidrPicker', () => {
  it('offers only unused networks in the template form', async () => {
    const scaffolderApi = {
      getTemplateParameterSchema: async () => ({
        title: 'New platform',
        steps: [
          {
            title: 'Platform',
            schema: {
              properties: {
                cidr: {
                  title: 'Network',
                  type: 'string',
                  'ui:field': 'CidrPicker',
                },
              },
            },
          },
        ],
      }),
      autocomplete: async () => ({ results: [] }),
      listActions: async () => [],
    };

    renderTestApp({
      features: [scaffolderPlugin, cidrPickerModule],
      apis: [
        [scaffolderApiRef, scaffolderApi as any],
        [
          catalogApiRef,
          catalogApiMock({ entities: [platform('dev', '10.1.0.0/16')] }),
        ],
      ],
      initialRouteEntries: ['/create/templates/default/new-platform'],
    });

    // The first free network is preselected.
    fireEvent.mouseDown(
      await screen.findByRole(
        'button',
        { name: /10\.2\.0\.0\/16/ },
        { timeout: 10000 },
      ),
    );
    const options = screen.getAllByRole('option').map(o => o.textContent);
    expect(options[0]).toBe('10.2.0.0/16');
    expect(options).not.toContain('10.1.0.0/16');
  }, 20000);
});
