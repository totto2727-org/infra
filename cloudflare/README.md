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
| Account | Cloudflare Tunnel                                     | Edit  |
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

Human / owner devices log in via Passkeys in the browser and receive the Default Device Profile (Split Tunnels Include-only for Cloudflare Mesh `100.96.0.0/12` and `yachi8000-orca.totto2727.dev`, bypassing `auth-proxy` and TLS inspection for normal internet and GitHub traffic).
Headless Linux AI bot guests enroll with the `warp-ai-bot` Service Token so they match the full-WARP `ai-bot-device-profile` (`auth-proxy` + Cloudflare Mesh).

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

## 4. `yachi8000-oracle` Cloudflare Tunnel (`cloudflared`)

The `yachi8000-oracle` guest exposes its local Orca server (`http://127.0.0.1:16768`, HTTP + WebSocket) at `https://yachi8000-orca.totto2727.dev` through a remotely managed Cloudflare Tunnel behind Cloudflare Access (`allowAuthenticateViaWarp: true`, Passkeys + `warp-ai-bot` Service Token).

1. After `just cloudflare-up`, read the secret Tunnel token from Pulumi stack outputs (do not commit or log the token):

   ```bash
   pulumi stack output --cwd cloudflare yachi8000OracleTunnelId
   pulumi stack output --cwd cloudflare --show-secrets yachi8000OracleTunnelToken
   ```

2. On `yachi8000-oracle`, install `cloudflared` and write the token to `/etc/cloudflared/yachi8000-oracle.env` owned by `root:root` with mode `0600` (replacing `<YACHI8000_ORACLE_TUNNEL_TOKEN>` with the stack output value):

   ```bash
   sudo install -d -m 0755 /etc/cloudflared
   sudo tee /etc/cloudflared/yachi8000-oracle.env > /dev/null <<'EOF'
   TUNNEL_TOKEN=<YACHI8000_ORACLE_TUNNEL_TOKEN>
   EOF
   sudo chown root:root /etc/cloudflared/yachi8000-oracle.env
   sudo chmod 0600 /etc/cloudflared/yachi8000-oracle.env
   ```

3. Run `cloudflared` as a systemd service reading `/etc/cloudflared/yachi8000-oracle.env` (for example `ExecStart=/usr/bin/cloudflared --no-autoupdate tunnel run`, which automatically picks up `TUNNEL_TOKEN` from `EnvironmentFile=/etc/cloudflared/yachi8000-oracle.env`), enable and start it, and verify the tunnel connects:

   ```bash
   sudo systemctl enable --now cloudflared-yachi8000-oracle.service
   sudo systemctl status cloudflared-yachi8000-oracle.service
   ```

4. From a WARP-enrolled host Mac using the Default Device Profile, verify that `https://yachi8000-orca.totto2727.dev` reaches the Orca server on `yachi8000-oracle` via WARP authentication without an SSH port forward.

## 5. Deploy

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
