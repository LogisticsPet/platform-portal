import { renderTestApp } from '@backstage/frontend-test-utils';
import techdocsPlugin from '@backstage/plugin-techdocs/alpha';
import { screen } from '@testing-library/react';
import { docsModule } from '.';

describe('docsModule', () => {
  it('shows the documentation site on the Docs page', async () => {
    renderTestApp({
      features: [techdocsPlugin, docsModule],
      initialRouteEntries: ['/docs'],
    });

    expect(
      await screen.findByTitle('LogisticsPet documentation'),
    ).toHaveAttribute('src', 'https://docs.logisticsonline.nl/');
  });
});
