# Cloudflare Infrastructure

## Prerequisites

- Cloudflare: API token creation for account `5643a837ef66765e7881c0831a36ebed`.
- Commands: run from the repository root.
- [Managed settings and adoption boundaries](./managed-settings.md).

## 1. API Token Permissions

Cloudflare Console → **My Profile → API Tokens → Create Token → Custom token**:

| Scope   | Permission                                            | Level |
| ------- | ----------------------------------------------------- | ----- |
| Account | Access: Organizations, Identity Providers, and Groups | Edit  |
| Account | Access: Apps and Policies                             | Edit  |
| Account | AI Gateway                                            | Edit  |
| Account | Zero Trust                                            | Edit  |
| Account | Secrets Store                                         | Edit  |
| Account | Workers Scripts                                       | Read  |

These permissions cover the existing Access and AI Gateway resources.
Adoption also needs read access to the declared membership, account and DNS settings, Images variant, notifications, Zero Trust settings, Web Analytics site, DNS records, Email Routing settings and Zone settings.
Native singleton resources without import support need their product-specific edit permission when first applied.
Grant the corresponding edit permissions only for reviewed updates.
Scope Zone permissions to `totto2727.dev`, and keep account permissions scoped to this account.
Use the [Cloudflare permission reference](https://developers.cloudflare.com/fundamentals/api/reference/permissions/) to select the resource-specific permissions.

**Account Resources → Include → Specific account**: `5643a837ef66765e7881c0831a36ebed`.

## 2. Pulumi ESC

### cloudflare/production

Pulumi Console → **ESC → `cloudflare/production`**: replace `dummy-cloudflare-api-token` with the created token.

```yaml
values:
  cloudflare:
    CLOUDFLARE_API_TOKEN:
      fn::secret: dummy-cloudflare-api-token
    CLOUDFLARE_ACCOUNT_ID: 5643a837ef66765e7881c0831a36ebed
  authProxySecrets:
    githubAppId:
      fn::secret: dummy-github-app-id
    githubAppInstallationId:
      fn::secret: dummy-github-app-installation-id
    githubAppPrivateKey:
      fn::secret: dummy-github-app-private-key
    githubReadAllToken:
      fn::secret: dummy-github-read-all-token
    cloudflareBrowserRunToken:
      fn::secret: dummy-cloudflare-browser-run-token
    context7ApiKey:
      fn::secret: dummy-context7-api-key
    monidApiKey:
      fn::secret: dummy-monid-api-key
    projektorApiToken:
      fn::secret: dummy-projektor-api-token
    tursoApiToken:
      fn::secret: dummy-turso-api-token
    tursoDbAuthToken:
      fn::secret: dummy-turso-db-auth-token
  environmentVariables:
    CLOUDFLARE_ACCOUNT_ID: ${cloudflare.CLOUDFLARE_ACCOUNT_ID}
  pulumiConfig:
    cloudflare:apiToken: ${cloudflare.CLOUDFLARE_API_TOKEN}
    authProxySecrets:githubAppId: ${authProxySecrets.githubAppId}
    authProxySecrets:githubAppInstallationId: ${authProxySecrets.githubAppInstallationId}
    authProxySecrets:githubAppPrivateKey: ${authProxySecrets.githubAppPrivateKey}
    authProxySecrets:githubReadAllToken: ${authProxySecrets.githubReadAllToken}
    authProxySecrets:cloudflareBrowserRunToken: ${authProxySecrets.cloudflareBrowserRunToken}
    authProxySecrets:context7ApiKey: ${authProxySecrets.context7ApiKey}
    authProxySecrets:monidApiKey: ${authProxySecrets.monidApiKey}
    authProxySecrets:projektorApiToken: ${authProxySecrets.projektorApiToken}
    authProxySecrets:tursoApiToken: ${authProxySecrets.tursoApiToken}
    authProxySecrets:tursoDbAuthToken: ${authProxySecrets.tursoDbAuthToken}
```

Optional overrides for the Gateway `Forward` target Worker (defaults to looking up Worker name `auth-proxy` via `cloudflare.getWorker`):

- `cloudflare:authProxyWorkerName` (or `CLOUDFLARE_AUTH_PROXY_WORKER_NAME`)
- `cloudflare:authProxyWorkerId` (or `CLOUDFLARE_AUTH_PROXY_WORKER_ID`, 32-character lowercase hex Worker ID)

Deploy the `auth-proxy` Worker before running `just cloudflare-preview` / `just cloudflare-up`, or provide `authProxyWorkerId` explicitly.
If `default_secrets_store` already exists on the account, import it with `pulumi import cloudflare:index/secretsStore:SecretsStore iac-prod-secrets-store '<account_id>/<store_id>'` before applying.

## 3. Deploy

For initial adoption, follow the [adoption workflow](./managed-settings.md#adoption-workflow) before running `up`.
A `cf` OAuth grant does not change the API token in Pulumi ESC.

Select the production stack, preview the changes, and apply only after review:

```bash
pulumi stack select production --cwd cloudflare
just cloudflare-preview
just cloudflare-up
```

## Checks

```bash
vp check cloudflare
vp test run cloudflare
```

## References

- [Cloudflare token permissions](https://developers.cloudflare.com/fundamentals/api/reference/permissions/)
