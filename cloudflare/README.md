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

Deploy the eight `auth-proxy` Workers (`auth-proxy-github`, `auth-proxy-fatedb`, `auth-proxy-cloudflare-browser`, `auth-proxy-context7`, `auth-proxy-monid`, `auth-proxy-projektor`, `auth-proxy-nix-cache`, `auth-proxy-git-sign`) before running `just cloudflare-preview` / `just cloudflare-up` so `cloudflare.getWorkers` can resolve their immutable IDs.
Service credentials for `auth-proxy` are managed as Worker secrets on each dedicated service Worker (`auth-proxy-fatedb` has no secrets), not in this stack.

## 3. Headless Linux Bot WARP Enrollment (`mdm.xml`)

Human / owner devices log in via Passkeys in the browser, remain on the default `100.96.0.0/12` WARP subnet, and receive the Default Device Profile (Cloudflare Mesh `100.96.0.0/12` and `100.80.2.0/24` Include-only, bypassing `auth-proxy` and TLS inspection).

Headless Linux bot WARP registrations are split into two Service Token roles, differentiated by `identity.service_token_uuid` in `ZeroTrustDeviceCustomProfile`:

- **Guest host OS (`warp-bot-mesh`)**: matches `iac-prod-bot-mesh-device-profile` (`mode: warp`, `autoConnect: 10`, Split Tunnel Include-only `100.96.0.0/12` for Human->Bot return traffic + `100.80.2.0/24`; Bot->Human initiated connections remain blocked by Gateway L4 precedence 230) so the host OS gets Mesh connectivity on the isolated `100.80.2.0/24` subnet with zero Gateway TLS decryption and zero `auth-proxy` injection.
- **Proxy-only `unkernel` (`warp-ai-bot`)**: matches `iac-prod-ai-bot-device-profile` (`mode: proxy`, `127.0.0.1:40000`, `100.64.0.0/10` excluded) so only explicitly proxied HTTP/HTTPS traffic enters Gateway for `auth-proxy` Worker forwarding, with no TUN interface or Mesh routing.

Cloudflare assigns all Service Token enrollments the shared `non_identity@totto2727.cloudflareaccess.com` email (neither `ZeroTrustDeviceIpProfile.match` nor `ZeroTrustGatewayPolicy.identity` supports `identity.service_token_uuid`), so the `100.80.2.0/24` Device IP profile and Gateway L4/HTTP policies match that shared email while the two Device Custom Profiles enforce role separation. Existing bot registrations retain their previous virtual IP until re-registered.

Active Cloudflare Access Service Tokens (`warp-ai-bot`, `warp-bot-mesh`, `nix-cache-ci`, and `nix-cache-ci-read`) use `duration: 'forever'` (non-expiring) so headless WARP enrollments and CI credentials do not expire annually.

1. After `just cloudflare-up`, read the Service Token credentials for the target role from Pulumi stack outputs (do not commit them):

   ```bash
   # Guest host OS (Mesh-only)
   pulumi stack output --cwd cloudflare warpBotMeshServiceTokenClientId
   pulumi stack output --cwd cloudflare --show-secrets warpBotMeshServiceTokenClientSecret

   # Proxy-only unkernel (auth-proxy)
   pulumi stack output --cwd cloudflare warpAiBotServiceTokenClientId
   pulumi stack output --cwd cloudflare --show-secrets warpAiBotServiceTokenClientSecret
   ```

2. On the headless Linux machine, write `/var/lib/cloudflare-warp/mdm.xml` owned by `root:root` with mode `0600` (using `warp` for `warp-bot-mesh` or `proxy` for `warp-ai-bot`):

   ```bash
   sudo install -d -m 0755 /var/lib/cloudflare-warp
   sudo tee /var/lib/cloudflare-warp/mdm.xml > /dev/null <<'EOF'
   <dict>
     <key>organization</key>
     <string>totto2727</string>
     <key>auth_client_id</key>
     <string><SERVICE_TOKEN_CLIENT_ID></string>
     <key>auth_client_secret</key>
     <string><SERVICE_TOKEN_CLIENT_SECRET></string>
     <key>service_mode</key>
     <string>warp</string>
   </dict>
   EOF
   sudo chown root:root /var/lib/cloudflare-warp/mdm.xml
   sudo chmod 0600 /var/lib/cloudflare-warp/mdm.xml
   ```

3. Restart or reconnect the WARP daemon (`sudo systemctl restart warp-svc && warp-cli status`) and verify that `warp-cli settings` reports `iac-prod-bot-mesh-device-profile` (with a `100.80.2.x` Mesh IP) for guest host OS or `iac-prod-ai-bot-device-profile` (in Local proxy mode on `127.0.0.1:40000`) for proxy-only `unkernel`.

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
