import { mockServices } from '@backstage/backend-test-utils';
import { FleetEntityProvider } from './FleetEntityProvider';

const platform = (name: string, cidr: string) => `
apiVersion: platform.logisticsonline.nl/v1alpha1
kind: Platform
metadata:
  name: ${name}
  namespace: platforms
spec:
  provider: aws
  region: eu-central-1
  cidr: ${cidr}
`;

const setup = async (files: Record<string, string>) => {
  const applyMutation = jest.fn();
  const urlReader = mockServices.urlReader.mock({
    readTree: async () =>
      ({
        files: async () =>
          Object.entries(files).map(([path, text]) => ({
            path,
            content: async () => Buffer.from(text),
          })),
      } as any),
  });
  const provider = new FleetEntityProvider(
    urlReader,
    mockServices.logger.mock(),
    { run: async () => {} },
  );
  await provider.connect({ applyMutation, refresh: jest.fn() });
  return { provider, applyMutation };
};

const names = (applyMutation: jest.Mock) =>
  applyMutation.mock.calls[0][0].entities.map((e: any) => e.entity.metadata);

describe('FleetEntityProvider', () => {
  it('adds an entry for each listed platform, hand-written ones included', async () => {
    const { provider, applyMutation } = await setup({
      'kustomization.yaml': 'resources:\n  - dev.yaml\n  - by-hand.yaml\n',
      'dev.yaml': platform('dev', '10.1.0.0/16'),
      'by-hand.yaml': platform('qa', '10.2.0.0/16'),
      'README.md': '# Fleet',
      'not-listed.yaml': platform('draft', '10.3.0.0/16'),
    });

    await provider.refresh();

    expect(names(applyMutation)).toMatchObject([
      {
        name: 'dev',
        annotations: { 'logisticsonline.nl/cidr': '10.1.0.0/16' },
      },
      { name: 'qa' },
    ]);
  });

  it('empties the catalog of platforms when the fleet is empty', async () => {
    const { provider, applyMutation } = await setup({
      'kustomization.yaml': 'resources: []\n',
    });

    await provider.refresh();

    expect(names(applyMutation)).toEqual([]);
  });

  it.each<[string, Record<string, string>]>([
    ['the folder is not there', {}],
    [
      'a listed file is missing',
      { 'kustomization.yaml': 'resources: [a.yaml]' },
    ],
    [
      'a file is not valid YAML',
      { 'kustomization.yaml': 'resources: [a.yaml]', 'a.yaml': 'a: [' },
    ],
  ])('leaves the catalog alone when %s', async (_, files) => {
    const { provider, applyMutation } = await setup(files);

    await expect(provider.refresh()).rejects.toThrow();

    expect(applyMutation).not.toHaveBeenCalled();
  });
});
