import {
  LoggerService,
  SchedulerServiceTaskRunner,
  UrlReaderService,
} from '@backstage/backend-plugin-api';
import { Entity } from '@backstage/catalog-model';
import {
  EntityProvider,
  EntityProviderConnection,
} from '@backstage/plugin-catalog-node';
import { parse, parseAllDocuments } from 'yaml';

const REPOSITORY = 'https://github.com/LogisticsPet/platform-gitops';
const FLEET_URL = `${REPOSITORY}/tree/main/fleet`;

/**
 * One catalog entry per Platform that Flux applies: the files listed in fleet/kustomization.yaml on
 * main, however they got there.
 */
export class FleetEntityProvider implements EntityProvider {
  private connection?: EntityProviderConnection;

  constructor(
    private readonly urlReader: UrlReaderService,
    private readonly logger: LoggerService,
    private readonly taskRunner: SchedulerServiceTaskRunner,
  ) {}

  getProviderName() {
    return 'fleet';
  }

  async connect(connection: EntityProviderConnection) {
    this.connection = connection;
    await this.taskRunner.run({
      id: `${this.getProviderName()}:refresh`,
      fn: async () => {
        try {
          await this.refresh();
        } catch (error) {
          this.logger.warn(`Could not read the fleet: ${error}`);
        }
      },
    });
  }

  /** Throws without changing the catalog when the fleet cannot be read completely. */
  async refresh() {
    const tree = await this.urlReader.readTree(FLEET_URL);
    const files = new Map(
      (await tree.files()).map(file => [file.path, file.content]),
    );
    const read = async (path: string) => {
      const content = files.get(path);
      if (!content) throw new Error(`fleet/${path} is missing`);
      return (await content()).toString('utf8');
    };

    const listed: string[] =
      parse(await read('kustomization.yaml'))?.resources ?? [];
    const entities: Entity[] = [];
    for (const path of listed) {
      for (const doc of parseAllDocuments(await read(path))) {
        if ('errors' in doc && doc.errors.length) {
          throw new Error(`fleet/${path} is not valid YAML`);
        }
        const resource = doc.toJS();
        if (resource?.kind === 'Platform') {
          entities.push(toEntity(resource, path));
        }
      }
    }

    await this.connection?.applyMutation({
      type: 'full',
      entities: entities.map(entity => ({
        entity,
        locationKey: this.getProviderName(),
      })),
    });
  }
}

function toEntity(platform: any, path: string): Entity {
  const { region, cidr, size = 'small' } = platform.spec ?? {};
  const url = `${REPOSITORY}/blob/main/fleet/${path}`;
  return {
    apiVersion: 'backstage.io/v1alpha1',
    kind: 'Resource',
    metadata: {
      name: platform.metadata?.name,
      description: `Child platform in ${region} (${size})`,
      annotations: {
        'backstage.io/managed-by-location': `url:${url}`,
        'backstage.io/managed-by-origin-location': `url:${url}`,
        // Read by the CIDR dropdown of the "New platform" form
        'logisticsonline.nl/cidr': String(cidr ?? ''),
      },
      links: [{ url, title: 'Platform resource', icon: 'github' }],
    },
    spec: {
      type: 'kubernetes-cluster',
      owner: 'group:default/platform-engineering',
      system: 'core-platform',
      dependsOn: ['api:default/platform'],
    },
  };
}
