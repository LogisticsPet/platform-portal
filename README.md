# LogisticsPet IDP — Backstage

Internal Developer Portal built on [Backstage](https://backstage.io).

**Features:** GitHub SSO · Catalog auto-discovery from LogisticsPet org

---

## Directory layout

```
app/          Backstage app (frontend in packages/app, backend in packages/backend)
catalog/      Catalog entities
scripts/      Local start and the check against the Platform XRD
templates/    Software templates
```

## Local development

Needs Node 22 or 24 (checked with 24). Yarn 4 comes with the repository.

1. In the LogisticsPet organisation, create a GitHub App for the portal (Settings → Developer
   settings → GitHub Apps). Do not reuse the app that Flux uses.

   | Setting | Value |
   |---|---|
   | Homepage URL | `http://localhost:3000` |
   | Callback URL | `http://localhost:7007/api/auth/github/handler/frame` |
   | Webhook | not active |
   | Repository permissions | Contents and Pull requests: read and write |
   | Organisation permissions | Members: read |

2. Generate a client secret and a private key, and install the app on the organisation.
3. Copy `app/.env.example` to `app/.env` and fill it in. To keep the file and the private key outside
   the repository, set `ENV_FILE` to its path and give `GITHUB_APP_PRIVATE_KEY_FILE` as an absolute path.
4. Start: `./scripts/start-local.sh`, or the **Backstage local** run configuration in the IDE.
   It opens on http://localhost:3000.

The documentation tabs of catalog entries are built in a container, so Docker (or Rancher Desktop)
must be running to open them.

The database is in memory, so the catalog is rebuilt on every start. You can sign in only when your
GitHub user is a member of the LogisticsPet organisation: the catalog imports members as `User`
entities.

Checks: `yarn tsc`, `yarn lint:all`, `yarn test`, `yarn build:all`, and from the repository root
`./scripts/check-platform-api.sh`, which compares the "New platform" form with the XRD in
`platform-apis`.

## New platform

**Create → New platform** opens a pull request to `platform-gitops` with the `Platform` resource. It
needs `fleet/` on `main` there. Merging the pull request creates a real cluster.

The catalog lists the platforms in `fleet/kustomization.yaml` on `main`, whether they were added with
the form or by hand, and reads them every five minutes. Open pull requests are not shown.

## Hosting

The portal is not hosted yet. It will run on ECS Fargate, outside `core`.

---

## Upgrading Backstage

```bash
cd app
yarn backstage-cli versions:bump
```

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|-------------|-----|
| `Sign In` returns 401 | Callback URL mismatch | Set the GitHub App's callback URL to `http://localhost:7007/api/auth/github/handler/frame` |
| Catalog shows no users or groups, so sign-in fails | The GitHub App cannot read the organisation | Give it **Members: read** and accept the change on the installation |
