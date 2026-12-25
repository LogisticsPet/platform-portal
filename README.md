# LogisticsPet IDP — Backstage

Internal Developer Portal built on [Backstage](https://backstage.io).

**Features:** GitHub SSO · Catalog auto-discovery from LogisticsPet org

---

## Directory layout

```
app/          Backstage app (frontend in packages/app, backend in packages/backend)
catalog/      Catalog entities
deploy/       The CloudFormation stack that hosts the portal
scripts/      Local start and the check against the Platform XRD
templates/    Software templates
```

## Local development

Needs Node 24.15+ or 26.13+ (checked with 26). Yarn 4 comes with the repository.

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

The portal is not hosted yet: the stack is written and checked offline, not created.

It runs on ECS Fargate Spot, outside `core`, at `https://idp.logisticsonline.nl`, behind an API Gateway
HTTP API. One CloudFormation stack, `idp` in `eu-central-1`, holds it: `deploy/template.yaml`, deployed by
Git sync with `deploy/stack.yaml`. The task count is 0 unless the portal is started. The database is in
memory, so a stop or restart loses sessions and scaffolder task history.

It needs these stacks of [cloud-bootstrap](https://github.com/LogisticsPet/cloud-bootstrap): `ecr`
(repository and push role), `secrets` (the hosted portal's GitHub App, in `logistics/idp/github-oauth`) and
`github-oidc` (OIDC provider, and `idp-cloudformation`, the role CloudFormation uses for this stack).

| Workflow (manual, `main` only) | Does |
|---|---|
| **Image** | Builds the image and pushes it to `logistics/idp`, tagged with the commit SHA |
| **Portal start** | Sets the task count to 1 and waits until the portal answers |
| **Portal stop** | Sets the task count to 0 |

The workflows need no secret. They build their role ARN from the Actions variable `AWS_ACCOUNT_ID`, set once
for the organisation. On GitHub's free plan an organisation variable reaches public repositories only, so while
this repository is private, set it on the repository.

### First deployment, by hand

1. Run **Image** on `main`.
2. Set `ImageTag` in `deploy/stack.yaml` to that commit SHA and merge it by pull request.
3. In the CloudFormation console in `eu-central-1`, create the stack `idp` with Git sync: this repository,
   branch `main`, deployment file `deploy/stack.yaml`, Git sync role `CloudFormationGitSync`, execution role
   `idp-cloudformation`.
4. The create waits for the certificate. Add its validation CNAME (ACM console) in Cloudflare, DNS only, and
   keep it: renewal uses it.
5. After the create, add the CNAME `idp` to the output `DomainTarget`, DNS only, not proxied.
6. Run **Portal start**.

A deleted and recreated stack gets a new certificate and target name: update both records.

### Releasing

Run **Image**, then change `ImageTag` in `deploy/stack.yaml` by pull request. The stack update leaves the
portal stopped. ECR keeps the last 5 images, so deploy a tag before five newer ones are pushed.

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
