// Compares the "New platform" template and its action with the Platform XRD, and writes sample
// requests for scripts/check-platform-api.sh. Skipped unless that script runs it.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createMockDirectory } from '@backstage/backend-test-utils';
import { createMockActionContext } from '@backstage/plugin-scaffolder-node-test-utils';
import { parse } from 'yaml';
import { createFleetAddAction } from './fleetAddAction';

const { PLATFORM_APIS, SAMPLES_OUT } = process.env;
const TEMPLATE = path.resolve(
  __dirname,
  '../../../../../../templates/new-platform/template.yaml',
);

const load = async () => {
  const xrd = parse(
    await fs.readFile(
      path.join(PLATFORM_APIS!, 'apis/platform/definition.yaml'),
      'utf8',
    ),
  );
  const root = xrd.spec.versions[0].schema.openAPIV3Schema;
  const template = parse(await fs.readFile(TEMPLATE, 'utf8'));
  const [platform, addOns] = template.spec.parameters;
  // Both reserved-name rules have the form: !(self.metadata.name in ['a', 'b'])
  const reserved: string[] = root['x-kubernetes-validations']
    .map((v: any) => v.rule.match(/metadata\.name in \[(.*)\]/)?.[1])
    .filter(Boolean)
    .flatMap((list: string) => list.match(/[a-z]+/g));
  return {
    root,
    spec: root.properties.spec,
    reserved,
    form: { ...platform.properties, ...addOns.properties },
  };
};

(PLATFORM_APIS ? describe : describe.skip)('Platform XRD', () => {
  const workspace = createMockDirectory();
  const action = createFleetAddAction();
  const run = async (input: any) => {
    workspace.setContent({ 'fleet/kustomization.yaml': 'resources: []\n' });
    await action.handler(
      createMockActionContext({ input, workspacePath: workspace.path }),
    );
    return fs.readFile(
      path.join(workspace.path, `fleet/${input.name}.yaml`),
      'utf8',
    );
  };
  const smallest = {
    name: 'dev',
    region: 'eu-central-1',
    cidr: '10.1.0.0/16',
  };

  it('has the same rules as the form', async () => {
    const { root, spec, reserved, form } = await load();
    const nameRule = root['x-kubernetes-validations']
      .map((v: any) => v.rule.match(/matches\('(.*)'\)/)?.[1])
      .find(Boolean);

    expect(form.name.pattern).toBe(nameRule);
    expect([...form.name.not.enum].sort()).toEqual([...reserved].sort());
    expect(form.cidr.pattern).toBe(spec.properties.cidr.pattern);
    expect(form.size.enum).toEqual(spec.properties.size.enum);
    expect(form.size.default).toBe(spec.properties.size.default);
    for (const region of form.region.enum) {
      expect(region).toMatch(new RegExp(spec.properties.region.pattern));
    }
    for (const addOn of ['externalDns', 'certManager', 'secrets']) {
      expect(form[addOn].default).toBe(
        spec.properties[addOn].properties.enabled.default,
      );
    }
    // Every field the XRD requires is one the action writes.
    const written = parse(await run(smallest)).spec;
    expect(Object.keys(written)).toEqual(expect.arrayContaining(spec.required));
  });

  it('has its reserved names refused by the action', async () => {
    const { reserved } = await load();

    for (const name of reserved) {
      await expect(run({ ...smallest, name })).rejects.toThrow('reserved');
    }
  });

  it('gets sample requests to validate', async () => {
    const { form, reserved } = await load();
    const samples = [
      smallest,
      { ...smallest, externalDns: false, certManager: false, secrets: false },
      { ...smallest, name: `a${'b'.repeat(19)}`, cidr: '172.31.0.0/16' },
      { ...smallest, cidr: '192.168.0.0/16' },
      { ...smallest, cidr: '10.20.0.0/16' },
      ...form.size.enum.map((size: string) => ({ ...smallest, size })),
      ...form.region.enum.map((region: string) => ({ ...smallest, region })),
    ];

    await fs.mkdir(path.join(SAMPLES_OUT!, 'valid'), { recursive: true });
    await fs.mkdir(path.join(SAMPLES_OUT!, 'invalid'), { recursive: true });
    for (const [i, input] of samples.entries()) {
      await fs.writeFile(
        path.join(SAMPLES_OUT!, `valid/${i}.yaml`),
        await run(input),
      );
    }
    // The XRD itself must refuse these: the action would not write them.
    const good = await run(smallest);
    for (const name of reserved) {
      await fs.writeFile(
        path.join(SAMPLES_OUT!, `invalid/${name}.yaml`),
        good.replace('name: dev', `name: ${name}`),
      );
    }
  });
});
