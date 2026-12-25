import fs from 'node:fs/promises';
import { resolveSafeChildPath } from '@backstage/backend-plugin-api';
import { InputError } from '@backstage/errors';
import { createTemplateAction } from '@backstage/plugin-scaffolder-node';
import { parseAllDocuments, parseDocument, stringify, isSeq } from 'yaml';

// The rules of the Platform XRD (platform-apis, apis/platform/definition.yaml).
const NAME = /^[a-z][a-z0-9-]{0,18}[a-z0-9]$/;
const RESERVED_NAMES = [
  'core',
  'platform',
  'www',
  'mail',
  'api',
  'smtp',
  'ftp',
  'autodiscover',
  'docs',
  'idp',
];
const REGION = /^[a-z0-9-]{3,32}$/;
const OCTET = '(25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])';
const CIDR = new RegExp(
  `^(10\\.${OCTET}|172\\.(1[6-9]|2[0-9]|3[01])|192\\.168)\\.0\\.0/16$`,
);

// Two spellings of the same network (10.01.0.0/16, 10.1.0.0/16) must compare equal.
const normalizeCidr = (cidr: string) =>
  cidr.split(/[./]/).map(Number).join('.');

type Platform = { file: string; name: string; cidr: string };

async function readPlatforms(fleetDir: string): Promise<Platform[]> {
  const platforms: Platform[] = [];
  for (const file of await fs.readdir(fleetDir)) {
    if (!/\.ya?ml$/.test(file) || file === 'kustomization.yaml') continue;
    const text = await fs.readFile(
      resolveSafeChildPath(fleetDir, file),
      'utf8',
    );
    for (const doc of parseAllDocuments(text)) {
      // Skipping an unreadable file could hand out a CIDR that is in use.
      if ('errors' in doc && doc.errors.length) {
        throw new InputError(`fleet/${file} is not valid YAML`);
      }
      const resource = doc.toJS();
      if (resource?.kind !== 'Platform') continue;
      platforms.push({
        file,
        name: resource.metadata?.name,
        cidr: resource.spec?.cidr ?? '',
      });
    }
  }
  return platforms;
}

/**
 * Adds a Platform to a checkout of platform-gitops in the workspace: the resource in fleet/ and its
 * entry in fleet/kustomization.yaml.
 */
export const createFleetAddAction = () =>
  createTemplateAction({
    id: 'logisticspet:fleet:add',
    description: 'Adds a Platform resource to the fleet',
    // Writes to the workspace only
    supportsDryRun: true,
    schema: {
      // Checked again in the handler: the scaffolder validates the JSON form of this schema only.
      input: {
        name: z => z.string().describe('Platform name'),
        region: z => z.string().describe('AWS region'),
        cidr: z => z.string().describe('A private /16'),
        size: z => z.enum(['small', 'medium', 'large']).optional(),
        externalDns: z => z.boolean().optional(),
        certManager: z => z.boolean().optional(),
        secrets: z => z.boolean().optional(),
      },
      output: {
        manifestPath: z => z.string(),
      },
    },
    async handler(ctx) {
      const {
        name,
        region,
        cidr,
        size = 'small',
        externalDns = true,
        certManager = true,
        secrets = true,
      } = ctx.input;
      if (!NAME.test(name)) {
        throw new InputError(
          'name must be 2-20 lower case letters, digits or hyphens, starting with a letter',
        );
      }
      if (RESERVED_NAMES.includes(name)) {
        throw new InputError(`the name "${name}" is reserved`);
      }
      if (!REGION.test(region)) {
        throw new InputError(`"${region}" is not an AWS region`);
      }
      if (!CIDR.test(cidr)) {
        throw new InputError(`CIDR ${cidr} is not a private /16`);
      }
      const fleetDir = resolveSafeChildPath(ctx.workspacePath, 'fleet');
      const kustomizationPath = resolveSafeChildPath(
        fleetDir,
        'kustomization.yaml',
      );
      const manifestPath = `fleet/${name}.yaml`;

      const kustomizationText = await fs
        .readFile(kustomizationPath, 'utf8')
        .catch(() => {
          throw new InputError(
            'fleet/kustomization.yaml is missing from the workspace',
          );
        });

      const platforms = await readPlatforms(fleetDir);
      const files = await fs.readdir(fleetDir);
      if (
        files.includes(`${name}.yaml`) ||
        platforms.some(p => p.name === name)
      ) {
        throw new InputError(`Platform "${name}" already exists`);
      }
      const clash = platforms.find(
        p => normalizeCidr(p.cidr) === normalizeCidr(cidr),
      );
      if (clash) {
        throw new InputError(
          `CIDR ${cidr} is already used by platform "${clash.name}"`,
        );
      }

      // Edit the document rather than rewrite it, to keep its comments.
      const kustomization = parseDocument(kustomizationText);
      const resources = kustomization.get('resources');
      if (isSeq(resources)) {
        resources.flow = false;
        resources.add(`${name}.yaml`);
      } else {
        kustomization.set('resources', [`${name}.yaml`]);
      }

      const platform = {
        apiVersion: 'platform.logisticsonline.nl/v1alpha1',
        kind: 'Platform',
        metadata: { name, namespace: 'platforms' },
        spec: {
          provider: 'aws',
          region,
          cidr,
          size,
          externalDns: { enabled: externalDns },
          certManager: { enabled: certManager },
          secrets: { enabled: secrets },
        },
      };
      await fs.writeFile(
        resolveSafeChildPath(ctx.workspacePath, manifestPath),
        stringify(platform),
        { flag: 'wx' },
      );
      await fs.writeFile(
        kustomizationPath,
        kustomization.toString({ lineWidth: 0 }),
      );

      ctx.output('manifestPath', manifestPath);
    },
  });
