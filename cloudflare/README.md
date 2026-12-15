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
| Account | Cloudflare One Networks                               | Edit  |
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

## 3. Headless Linux AI Bot Enrollment (`mdm.xml`)

Human / owner devices log in via Passkeys in the browser, remain on the default `100.96.0.0/12` WARP subnet, and receive the Default Device Profile (Cloudflare Mesh `100.96.0.0/12` and `100.80.2.0/24` Include-only, bypassing `auth-proxy` and TLS inspection).
Headless Linux AI bot guests enroll with the `warp-ai-bot` Service Token so they match the full-WARP `ai-bot-device-profile` (`auth-proxy` + Cloudflare Mesh) and are assigned to the dedicated `100.80.2.0/24` Mesh subnet (isolated from human devices on default `100.96.0.0/12` and IPv6 Mesh `2606:4700:cf1:1000::/64` by Gateway L4 Network policies). Existing AI bot registrations retain their `100.96.0.x` IP until re-registered.

1. After `just cloudflare-up`, read the Service Token credentials from Pulumi stack outputs (do not commit them):

   ```bash
   pulumi stack output --cwd cloudflare warpAiBotServiceTokenClientId
   pulumi stack output --cwd cloudflare --show-secrets warpAiBotServiceTokenClientSecret
   ```

2. On the headless Linux guest, write `/var/lib/cloudflare-warp/mdm.xml` owned by `root:root` with mode `0600` (replacing the placeholders with the stack output values):

   ```bash
   sudo install -d -m 0755 /var/lib/cloudflare-warp
   sudo tee /var/lib/cloudflare-warp/mdm.xml > /dev/null <<'EOF'
   <dict>
     <key>organization</key>
     <string>totto2727</string>
     <key>auth_client_id</key>
     <string><WARP_AI_BOT_SERVICE_TOKEN_CLIENT_ID></string>
     <key>auth_client_secret</key>
     <string><WARP_AI_BOT_SERVICE_TOKEN_CLIENT_SECRET></string>
     <key>service_mode</key>
     <string>warp</string>
   </dict>
   EOF
   sudo chown root:root /var/lib/cloudflare-warp/mdm.xml
   sudo chmod 0600 /var/lib/cloudflare-warp/mdm.xml
   ```

3. Restart or reconnect the WARP daemon (`sudo systemctl restart warp-svc && warp-cli status`) and verify that `warp-cli settings` reports the `iac-prod-ai-bot-device-profile` profile and a `100.96.x.x` Mesh IP.

## 4. Deploy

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
