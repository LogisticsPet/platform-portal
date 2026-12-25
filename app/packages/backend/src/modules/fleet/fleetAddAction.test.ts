import fs from 'node:fs/promises';
import path from 'node:path';
import { createMockDirectory } from '@backstage/backend-test-utils';
import { createMockActionContext } from '@backstage/plugin-scaffolder-node-test-utils';
import { parse } from 'yaml';
import { createFleetAddAction } from './fleetAddAction';

const EMPTY = `# One Platform resource per file, applied to the control plane.
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources: []
`;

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

const request = {
  name: 'dev',
  region: 'eu-central-1',
  cidr: '10.1.0.0/16',
  size: 'small' as const,
  externalDns: true,
  certManager: true,
  secrets: false,
};

describe('logisticspet:fleet:add', () => {
  const workspace = createMockDirectory();
  const action = createFleetAddAction();
  const read = (file: string) =>
    fs.readFile(path.join(workspace.path, file), 'utf8');
  const run = (input = request) =>
    action.handler(
      createMockActionContext({ input, workspacePath: workspace.path }),
    );

  it('adds the first platform to an empty fleet', async () => {
    workspace.setContent({ 'fleet/kustomization.yaml': EMPTY });

    await run();

    expect(parse(await read('fleet/dev.yaml'))).toEqual({
      apiVersion: 'platform.logisticsonline.nl/v1alpha1',
      kind: 'Platform',
      metadata: { name: 'dev', namespace: 'platforms' },
      spec: {
        provider: 'aws',
        region: 'eu-central-1',
        cidr: '10.1.0.0/16',
        size: 'small',
        externalDns: { enabled: true },
        certManager: { enabled: true },
        secrets: { enabled: false },
      },
    });
    const kustomization = await read('fleet/kustomization.yaml');
    expect(kustomization).toContain('# One Platform resource per file');
    expect(kustomization).toContain('resources:\n  - dev.yaml\n');
  });

  it('keeps the platforms already listed', async () => {
    workspace.setContent({
      'fleet/kustomization.yaml': EMPTY.replace('[]', '\n  - test.yaml'),
      'fleet/test.yaml': platform('test', '10.2.0.0/16'),
    });

    await run();

    expect(parse(await read('fleet/kustomization.yaml')).resources).toEqual([
      'test.yaml',
      'dev.yaml',
    ]);
  });

  it.each([
    ['a file of that name', { 'fleet/dev.yaml': '' }, 'already exists'],
    [
      'that name in another file',
      { 'fleet/other.yaml': platform('dev', '10.9.0.0/16') },
      'already exists',
    ],
    [
      'the CIDR in use',
      { 'fleet/test.yaml': platform('test', '10.01.0.0/16') },
      'already used by platform "test"',
    ],
    [
      'an unreadable platform file',
      { 'fleet/test.yaml': 'a: [' },
      'not valid YAML',
    ],
  ])('refuses %s and writes nothing', async (_, files, message) => {
    workspace.setContent({ 'fleet/kustomization.yaml': EMPTY, ...files });

    await expect(run()).rejects.toThrow(message);

    expect(await read('fleet/kustomization.yaml')).toBe(EMPTY);
  });

  it('refuses a workspace without the fleet folder', async () => {
    workspace.setContent({});

    await expect(run()).rejects.toThrow('kustomization.yaml is missing');
  });

  it.each([
    [{ name: 'core' }, 'reserved'],
    [{ name: 'idp' }, 'reserved'],
    [{ name: '../x' }, 'name must be'],
    [{ name: 'a' }, 'name must be'],
    [{ region: 'EU West' }, 'not an AWS region'],
    [{ cidr: '8.8.0.0/16' }, 'not a private /16'],
    [{ cidr: '10.1.0.0/24' }, 'not a private /16'],
  ])('refuses %j', async (override, message) => {
    workspace.setContent({ 'fleet/kustomization.yaml': EMPTY });

    await expect(run({ ...request, ...override })).rejects.toThrow(message);

    expect(await read('fleet/kustomization.yaml')).toBe(EMPTY);
  });

  it('applies the defaults of the XRD', async () => {
    workspace.setContent({ 'fleet/kustomization.yaml': EMPTY });
    const { name, region, cidr } = request;

    await action.handler(
      createMockActionContext({
        input: { name, region, cidr },
        workspacePath: workspace.path,
      }),
    );

    expect(parse(await read('fleet/dev.yaml')).spec).toMatchObject({
      size: 'small',
      externalDns: { enabled: true },
      certManager: { enabled: true },
      secrets: { enabled: true },
    });
  });
});
