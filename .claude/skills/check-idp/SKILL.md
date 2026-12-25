---
name: check-idp
description: Checks the Backstage app in app/ and its "New platform" template against the Platform XRD. Use after changing app/, catalog/, templates/ or scripts/, or the Platform XRD in platform-apis.
---

Offline. Needs Node 24.15+ or 26.13+ (`nvm use 26`) and the `crossplane` CLI. Nothing contacts a cluster or a
cloud.

From `app/`:

```bash
yarn install --immutable
yarn backstage-cli config:check --lax
yarn tsc
yarn lint:all
yarn prettier --check .
CI=true yarn test --watchAll=false
yarn build:all
```

From the repository root, with a `platform-apis` checkout next to it (or pass its path):

```bash
./scripts/check-platform-api.sh
```

`yarn test` skips the XRD tests; only the script runs them. When it fails, the XRD is the reference:
change `templates/new-platform/template.yaml` and `app/packages/backend/src/modules/fleet/` to match.

Report what was run as "verified offline", not more.
