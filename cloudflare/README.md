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
  environmentVariables:
    CLOUDFLARE_ACCOUNT_ID: ${cloudflare.CLOUDFLARE_ACCOUNT_ID}
  pulumiConfig:
    cloudflare:apiToken: ${cloudflare.CLOUDFLARE_API_TOKEN}
```

Deploy the six `auth-proxy` Workers (`auth-proxy-github`, `auth-proxy-fatedb`, `auth-proxy-cloudflare-browser`, `auth-proxy-context7`, `auth-proxy-monid`, `auth-proxy-projektor`) before running `just cloudflare-preview` / `just cloudflare-up` so `cloudflare.getWorkers` can resolve their immutable IDs.
Service credentials for `auth-proxy` are managed as Worker secrets on each dedicated service Worker (`auth-proxy-fatedb` has no secrets), not in this stack.
The host Mac hardware serial number used to exclude it from `auth-proxy` Gateway policies is stored as an encrypted Pulumi secret (`zeroTrust:hostMacSerialNumber` in `cloudflare/Pulumi.production.yaml`), never in plaintext.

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
