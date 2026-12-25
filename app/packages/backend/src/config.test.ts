// Access rules that must hold in the local and in the production configuration.
import fs from 'node:fs';
import path from 'node:path';
import { ConfigReader } from '@backstage/config';
import { parse } from 'yaml';

const read = (file: string) => ({
  context: file,
  data: parse(
    fs.readFileSync(path.resolve(__dirname, '../../..', file), 'utf8'),
  ) as any,
});

const base = read('app-config.yaml');
const production = read('app-config.production.yaml');
// Merged by Backstage itself: objects merge and arrays are replaced
const merged = ConfigReader.fromConfigs([base, production]).get<any>();

const RESOLVER = 'userIdMatchingUserEntityAnnotation';

const keys = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(keys);
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, v]) => [key, ...keys(v)]);
};

// Rules match kinds case-insensitively
const kinds = (rules: any[] | undefined): string[] =>
  (rules ?? []).flatMap(rule => rule.allow).map(kind => kind.toLowerCase());

describe.each([
  ['app-config.yaml', base.data],
  ['app-config.production.yaml', production.data],
  ['both, merged', merged],
])('%s', (_name, config: any) => {
  const locations: any[] = config.catalog?.locations ?? [];

  it('never lets the catalog add users', () => {
    expect(kinds(config.catalog?.rules)).not.toContain('user');
    for (const location of locations) {
      expect(kinds(location.rules)).not.toContain('user');
    }
  });

  it('allows Location only for the own catalog/all.yaml', () => {
    expect(kinds(config.catalog?.rules)).not.toContain('location');
    const allowing = locations.filter(l => kinds(l.rules).includes('location'));
    for (const location of allowing) {
      expect(location.target).toMatch(/\/catalog\/all\.yaml$/);
    }
  });

  it('signs in by GitHub user ID only', () => {
    for (const provider of Object.values<any>(config.auth?.providers ?? {})) {
      for (const environment of Object.values<any>(provider)) {
        const resolvers: any[] = environment.signIn?.resolvers ?? [];
        expect(resolvers.map(r => r.resolver)).toEqual([RESOLVER]);
      }
    }
  });

  it('has no dangerous option and no guest provider', () => {
    expect(keys(config).filter(k => k.startsWith('dangerously'))).toEqual([]);
    expect(config.auth?.providers ?? {}).not.toHaveProperty('guest');
  });
});

describe('production', () => {
  it('reads the catalog from no local file', () => {
    for (const config of [production.data, merged] as any[]) {
      const types = config.catalog.locations.map((l: any) => l.type);
      expect(types).not.toHaveLength(0);
      expect(types).not.toContain('file');
    }
  });
});

describe('backend', () => {
  it('does not load guest sign-in', () => {
    const index = fs.readFileSync(path.resolve(__dirname, 'index.ts'), 'utf8');
    expect(index).not.toContain('auth-backend-module-guest-provider');
  });
});
