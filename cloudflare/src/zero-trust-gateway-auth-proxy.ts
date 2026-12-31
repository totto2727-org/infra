import * as cloudflare from '@pulumi/cloudflare'

import * as config from './config.ts'

// Cloudflare assigns `non_identity@<team-name>.cloudflareaccess.com` to all devices
// enrolled via a Service Token (Service Auth) policy. `ZeroTrustGatewayPolicy.identity` does not
// support `identity.service_token_uuid`; Mesh-only `warp-bot-mesh` devices bypass Gateway HTTP
// inspection and auth-proxy via their Split Tunnel Include-only (`100.80.2.0/24`) Device Profile,
// plus `gatewayAuthProxyDoNotInspectPolicy` bypasses TLS decryption for all non-auth-proxy hosts.
const serviceTokenEnrollmentEmail = 'non_identity@totto2727.cloudflareaccess.com'
const serviceTokenIdentity = `identity.email in {"${serviceTokenEnrollmentEmail}"}`
const nonServiceTokenIdentity = `not (identity.email in {"${serviceTokenEnrollmentEmail}"})`

const authProxyGithubWorkerName = 'auth-proxy-github'
const authProxyFatedbWorkerName = 'auth-proxy-fatedb'
const authProxyCloudflareBrowserWorkerName = 'auth-proxy-cloudflare-browser'
const authProxyContext7WorkerName = 'auth-proxy-context7'
const authProxyMonidWorkerName = 'auth-proxy-monid'
const authProxyProjektorWorkerName = 'auth-proxy-projektor'
const authProxyNixCacheWorkerName = 'auth-proxy-nix-cache'
const authProxyGitSignWorkerName = 'auth-proxy-git-sign'
const workerCatalogLimit = 1000

const githubAuthProxyHosts = ['github.com', 'api.github.com', 'uploads.github.com'] as const
const cloudflareBrowserAuthProxyHost = 'browser-api.totto2727.dev'
const cloudflareBrowserAuthProxyHosts = [cloudflareBrowserAuthProxyHost] as const
const context7AuthProxyHosts = ['context7.com', 'mcp.context7.com'] as const
const monidAuthProxyHost = 'api.monid.ai'
const monidAuthProxyHosts = [monidAuthProxyHost] as const
const projektorAuthProxyHost = 'projektor-api.totto2727.dev'
const projektorAuthProxyHosts = [projektorAuthProxyHost] as const
const fatedbAuthProxyHost = 'fatedb-api.totto2727.dev'
const fatedbAuthProxyHosts = [fatedbAuthProxyHost] as const
const nixCacheAuthProxyHost = 'nix-cache-api.totto2727.dev'
const nixCacheAuthProxyHosts = [nixCacheAuthProxyHost] as const
const gitSignAuthProxyHost = 'git-sign-api.totto2727.dev'
const gitSignAuthProxyHosts = [gitSignAuthProxyHost] as const

const allAuthProxyHosts = [
  ...githubAuthProxyHosts,
  ...cloudflareBrowserAuthProxyHosts,
  ...context7AuthProxyHosts,
  ...monidAuthProxyHosts,
  ...projektorAuthProxyHosts,
  ...fatedbAuthProxyHosts,
  ...nixCacheAuthProxyHosts,
  ...gitSignAuthProxyHosts,
] as const

function buildHostTraffic(selector: 'http.conn.hostname' | 'http.request.host', hosts: readonly string[]) {
  const hostSet = hosts.map((host) => `"${host}"`).join(' ')
  return `${selector} in {${hostSet}}`
}

export function resolveWorkerId(
  workers: readonly Pick<cloudflare.GetWorkersResult['results'][number], 'id' | 'name'>[],
  name: string,
) {
  if (workers.length >= workerCatalogLimit) {
    throw new Error(`Workers catalog reached its ${workerCatalogLimit}-item limit; cannot safely resolve ${name}`)
  }
  const matches = workers.filter((worker) => worker.name === name)
  const [match] = matches
  if (matches.length !== 1 || !match?.id) {
    throw new Error(`Expected exactly one Worker with a nonempty ID named ${name}; found ${matches.length}`)
  }
  return match.id
}

// `cloudflare.getWorkerOutput` overwrites `id` with the input `workerId` (the script name),
// whereas `cloudflare.getWorkersOutput` returns each Worker's immutable ID from the API.
const workersCatalog = cloudflare.getWorkersOutput({
  accountId: config.accountID,
  maxItems: workerCatalogLimit,
})

export const authProxyGithubWorkerId = workersCatalog.apply(({ results }) =>
  resolveWorkerId(results, authProxyGithubWorkerName),
)

export const authProxyFatedbWorkerId = workersCatalog.apply(({ results }) =>
  resolveWorkerId(results, authProxyFatedbWorkerName),
)

export const authProxyCloudflareBrowserWorkerId = workersCatalog.apply(({ results }) =>
  resolveWorkerId(results, authProxyCloudflareBrowserWorkerName),
)

export const authProxyContext7WorkerId = workersCatalog.apply(({ results }) =>
  resolveWorkerId(results, authProxyContext7WorkerName),
)

export const authProxyMonidWorkerId = workersCatalog.apply(({ results }) =>
  resolveWorkerId(results, authProxyMonidWorkerName),
)

export const authProxyProjektorWorkerId = workersCatalog.apply(({ results }) =>
  resolveWorkerId(results, authProxyProjektorWorkerName),
)

export const authProxyNixCacheWorkerId = workersCatalog.apply(({ results }) =>
  resolveWorkerId(results, authProxyNixCacheWorkerName),
)

export const authProxyGitSignWorkerId = workersCatalog.apply(({ results }) =>
  resolveWorkerId(results, authProxyGitSignWorkerName),
)

// Defense-in-depth: bypass TLS decryption for all human / non-service-token devices
// so browser-enrolled devices are never inspected even if traffic reaches Gateway.
export const gatewayAuthProxyNonServiceTokenDoNotInspectPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-non-service-token-do-not-inspect'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-non-service-token-do-not-inspect'),
    description: 'Skip TLS decryption for all HTTP traffic from non-service-token (human) devices.',
    action: 'off',
    enabled: true,
    filters: ['http'],
    identity: nonServiceTokenIdentity,
    precedence: 5,
  },
  { protect: true },
)

// Bypass TLS decryption for all hosts outside the eleven auth-proxy target hosts.
// Gateway evaluates Do Not Inspect ("off") policies before TLS decryption, so only
// connection-level selectors like `http.conn.hostname` (SNI/host) are allowed here.
export const gatewayAuthProxyDoNotInspectPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-do-not-inspect'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-do-not-inspect'),
    description: 'Skip TLS decryption for all hosts except the auth-proxy target services.',
    action: 'off',
    enabled: true,
    filters: ['http'],
    precedence: 10,
    traffic: `not (${buildHostTraffic('http.conn.hostname', allAuthProxyHosts)})`,
  },
  { protect: true },
)

// Forward decrypted HTTPS traffic for each service to its dedicated single-service Worker.
// Precedences 110–180 avoid colliding with the retired single-Worker policy (100) during cutover.
// Scoped exclusively to Service Token enrolled AI bot devices.
// Cloudflare Gateway rejects mixing connection-layer `http.conn.hostname` and L7 `http.request.host`
// in `action: "forward"` policies (code 2091), so Forward rules route strictly on `http.request.host`;
// SNI/Host equality is enforced inside each auth-proxy Worker's `GatewayMiddleware` (`context.sni` / `context.host`).
export const gatewayAuthProxyGithubForwardPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-github-forward'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-github-forward'),
    description: 'Forward GitHub traffic to the auth-proxy-github Worker.',
    action: 'forward',
    enabled: true,
    filters: ['http'],
    identity: serviceTokenIdentity,
    precedence: 110,
    traffic: buildHostTraffic('http.request.host', githubAuthProxyHosts),
    ruleSettings: {
      forward: {
        workerId: authProxyGithubWorkerId,
      },
    },
  },
  { protect: true },
)

export const gatewayAuthProxyFatedbForwardPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-fatedb-forward'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-fatedb-forward'),
    description: 'Forward FateDB API traffic to the auth-proxy-fatedb Worker.',
    action: 'forward',
    enabled: true,
    filters: ['http'],
    identity: serviceTokenIdentity,
    precedence: 120,
    traffic: `http.request.host == "${fatedbAuthProxyHost}"`,
    ruleSettings: {
      forward: {
        workerId: authProxyFatedbWorkerId,
      },
    },
  },
  { protect: true },
)

export const gatewayAuthProxyCloudflareBrowserForwardPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-cloudflare-browser-forward'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-cloudflare-browser-forward'),
    description: 'Forward Cloudflare Browser Run API traffic to the auth-proxy-cloudflare-browser Worker.',
    action: 'forward',
    enabled: true,
    filters: ['http'],
    identity: serviceTokenIdentity,
    precedence: 130,
    traffic: `http.request.host == "${cloudflareBrowserAuthProxyHost}"`,
    ruleSettings: {
      forward: {
        workerId: authProxyCloudflareBrowserWorkerId,
      },
    },
  },
  { protect: true },
)

export const gatewayAuthProxyContext7ForwardPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-context7-forward'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-context7-forward'),
    description: 'Forward Context7 traffic to the auth-proxy-context7 Worker.',
    action: 'forward',
    enabled: true,
    filters: ['http'],
    identity: serviceTokenIdentity,
    precedence: 140,
    traffic: buildHostTraffic('http.request.host', context7AuthProxyHosts),
    ruleSettings: {
      forward: {
        workerId: authProxyContext7WorkerId,
      },
    },
  },
  { protect: true },
)

export const gatewayAuthProxyMonidForwardPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-monid-forward'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-monid-forward'),
    description: 'Forward Monid API traffic to the auth-proxy-monid Worker.',
    action: 'forward',
    enabled: true,
    filters: ['http'],
    identity: serviceTokenIdentity,
    precedence: 150,
    traffic: `http.request.host == "${monidAuthProxyHost}"`,
    ruleSettings: {
      forward: {
        workerId: authProxyMonidWorkerId,
      },
    },
  },
  { protect: true },
)

export const gatewayAuthProxyProjektorForwardPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-projektor-forward'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-projektor-forward'),
    description: 'Forward Projektor API traffic to the auth-proxy-projektor Worker.',
    action: 'forward',
    enabled: true,
    filters: ['http'],
    identity: serviceTokenIdentity,
    precedence: 160,
    traffic: `http.request.host == "${projektorAuthProxyHost}"`,
    ruleSettings: {
      forward: {
        workerId: authProxyProjektorWorkerId,
      },
    },
  },
  { protect: true },
)

export const gatewayAuthProxyNixCacheForwardPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-nix-cache-forward'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-nix-cache-forward'),
    description: 'Forward Nix Cache API traffic to the auth-proxy-nix-cache Worker.',
    action: 'forward',
    enabled: true,
    filters: ['http'],
    identity: serviceTokenIdentity,
    precedence: 170,
    traffic: `http.request.host == "${nixCacheAuthProxyHost}"`,
    ruleSettings: {
      forward: {
        workerId: authProxyNixCacheWorkerId,
      },
    },
  },
  { protect: true },
)

export const gatewayAuthProxyGitSignForwardPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-git-sign-forward'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-git-sign-forward'),
    description: 'Forward Git Sign API traffic to the auth-proxy-git-sign Worker.',
    action: 'forward',
    enabled: true,
    filters: ['http'],
    identity: serviceTokenIdentity,
    precedence: 180,
    traffic: `http.request.host == "${gitSignAuthProxyHost}"`,
    ruleSettings: {
      forward: {
        workerId: authProxyGitSignWorkerId,
      },
    },
  },
  { protect: true },
)
