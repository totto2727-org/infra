# Shared Cloudflare settings

This project owns shared settings for the account and `totto2727.dev`.
Resources have individual declarations, and account and Zone identifiers come from `src/config.ts`.

## Managed settings

| Module                                                                                                                                | Settings                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/access-application.ts`, `src/access-group.ts`, `src/access-policy.ts`, `src/access-service-token.ts`, `src/identity-provider.ts` | Existing Access applications, ownership tags, passkey group, policies, service tokens and identity provider                                        |
| `src/ai-gateway.ts`                                                                                                                   | Authenticated AI Gateway with log collection disabled                                                                                              |
| `src/account-member.ts`                                                                                                               | Existing accepted account member and administrator assignment                                                                                      |
| `src/account-settings.ts`                                                                                                             | Account name and two-factor authentication requirement                                                                                             |
| `src/shared-assets.ts`                                                                                                                | Existing Zone and the `public` image variant                                                                                                       |
| `src/dns.ts`                                                                                                                          | Independently managed DMARC TXT record                                                                                                             |
| `src/dns-settings.ts`                                                                                                                 | Account DNS defaults, Zone DNS settings and schema validation defaults                                                                             |
| `src/email-routing.ts`                                                                                                                | Email Routing settings, apex/subdomain DNS controllers and catch-all rule                                                                          |
| `src/notifications.ts`                                                                                                                | Web Analytics email notification                                                                                                                   |
| `src/zone-settings.ts`                                                                                                                | Editable Zone settings, DNSSEC, URL normalization, cache, bots, managed headers and TLS settings                                                   |
| `src/zero-trust.ts`                                                                                                                   | Gateway logging                                                                                                                                    |
| `src/zero-trust-gateway-auth-proxy.ts`                                                                                                | Gateway `Do Not Inspect` and split `Forward` HTTP policies for the `auth-proxy-*` Workers                                                          |
| `src/zero-trust-mesh-isolation.ts`                                                                                                    | AI bot (`100.80.2.0/24`) Device IP subnet, IP profile, and L4 Mesh isolation policies                                                              |
| `src/zero-trust-settings.ts`                                                                                                          | Organization, shared Gateway, DNS location, WARP (default, Mesh-only bot, and proxy-only AI bot profiles), connectivity, DLP and identity settings |
| `src/web-analytics.ts`                                                                                                                | Zone-wide Web Analytics site                                                                                                                       |

Native API list inputs, such as policy matchers and split-tunnel networks, remain arrays.
Resources themselves are not created from configuration arrays or factories.
Email Routing owns MX, DKIM and SPF records; only the independent DMARC record is declared as a `DnsRecord`.

| Reference                                                    | Handling                                                                                                                                                                                                                                |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| IAM permission/resource groups                               | Native data sources, exact names, unique match required                                                                                                                                                                                 |
| Missing/ambiguous IAM names or retrieval limit reached       | Stop; no fallback ID                                                                                                                                                                                                                    |
| `auth-proxy-*` Worker IDs for Gateway `Forward`              | Native `getWorkers` lookup by exact names (`auth-proxy-github`, `auth-proxy-fatedb`, `auth-proxy-cloudflare-browser`, `auth-proxy-context7`, `auth-proxy-monid`, `auth-proxy-projektor`, `auth-proxy-nix-cache`, `auth-proxy-git-sign`) |
| Existing imports and centralized Zone identity               | Keep bootstrap identifiers                                                                                                                                                                                                              |
| Gateway certificate, DNS allocation and DMARC report address | Keep service-issued values without a stable name                                                                                                                                                                                        |

## Not managed

| Setting                                                                        | Reason                            |
| ------------------------------------------------------------------------------ | --------------------------------- |
| AI Gateway BYOK and Custom Provider                                            | Unsupported by Pulumi provider    |
| Budget notification threshold                                                  | Unsupported by Pulumi provider    |
| Page Shield enablement                                                         | Unsupported by Pulumi provider    |
| Organization trust, posture caching and end-user app creation controls         | Unsupported by Pulumi provider    |
| DNS location DNS64 and anonymized logging                                      | Unsupported by Pulumi provider    |
| WARP advanced controls and global disconnect                                   | Unsupported by Pulumi provider    |
| DLP validation timeout and SCIM group-member deprovisioning                    | Unsupported by Pulumi provider    |
| Automatic SSL mode controller                                                  | Unsupported by Pulumi provider    |
| Registrar renewal settings                                                     | Unsupported by Pulumi provider    |
| Existing Web Analytics all-host rule                                           | Existing ID import unsupported    |
| Worker bindings, custom domains, Pages sites and CNAMEs                        | Managed by other applications     |
| Worker DNS, Email Routing mail DNS and service-issued TLS/Gateway certificates | Auto-generated                    |
| Account/Zone SOA defaults                                                      | No custom change contract         |
| Cloudflare-managed ruleset catalogs and predefined network objects             | Managed by Cloudflare             |
| Root redirect, origin and transform ruleset bodies                             | Configuration contents unverified |
| Unavailable product configuration                                              | Unused or inspection-restricted   |
| `openshell.totto2727.dev` and unused Tunnels                                   | Deletion candidate                |

"Unsupported by Pulumi provider" means settings that cannot be represented by the installed Cloudflare provider `6.24.0`.
Application-owned Workers custom domains (such as `tsukuyomi.totto2727.dev`) are managed outside Pulumi by each repository via `cf deploy --prebuilt` (Build Output Spec v1).
Unknown ruleset contents are not replaced with inferred empty rules.
URL normalization owns its backing rules, and automatic SSL management owns the current SSL mode.
Deletion candidates are excluded from adoption, not deleted by this program.

## Adoption workflow

| Resource lifecycle                                                      | Expected first preview                                                                  |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Resources with native import support                                    | Import existing identity; review any settings updates                                   |
| DNS, schema and device singleton settings without native import support | Create Pulumi state through the native provider's update endpoint using observed values |
| Subdomain Email Routing DNS controller                                  | Configure generated mail DNS through native Create; no zone-only import for subdomains  |
| Existing Access and AI Gateway resources                                | Unchanged identities and outputs                                                        |

All declared resources use `protect: true`.
Protection blocks deletion and replacement, not in-place settings updates.
A native singleton create is an initial settings write, not a read-only import.
Email Routing DNS Create can rewrite generated mail DNS.

1. Run `vp run ci` from the repository root.
2. Run `pulumi preview --cwd cloudflare --stack totto2727/cloudflare/production --refresh=true --diff` after the token prerequisite is resolved.
3. Check every import ID and singleton create against the table above.
4. Investigate other creates, updates, deletions, replacements and input mismatches.
5. After approval, use the existing Cloudflare deployment recipe.
6. Require a clean post-deployment preview for the resources changed by the approved update.

No deployment or state import has been executed.
Direct API scripts and custom REST providers are not used.

## Preview blockers

| Blocker                                                                                   | Required action                                                                        |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Existing `repository:totto2727-org/monorepo` Access tag returned a false not-found result | Resolve the provider SDK's unescaped slash lookup; do not rename or recreate the tag   |
| Email Routing DNS subdomain response is deprecated and unmodeled by the SDK               | Confirm native subdomain reconciliation during the first authorized production preview |

The separate `cf` OAuth grant does not expand the Pulumi ESC token.

## References

- [Pulumi resource imports](https://www.pulumi.com/docs/iac/concepts/resources/options/import/)
- [Cloudflare provider resources](https://www.pulumi.com/registry/packages/cloudflare/api-docs/)
- [Cloudflare API permissions](https://developers.cloudflare.com/fundamentals/api/reference/permissions/)
