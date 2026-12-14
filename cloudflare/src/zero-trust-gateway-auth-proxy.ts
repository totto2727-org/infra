import * as cloudflare from '@pulumi/cloudflare'

import * as config from './config.ts'

// Cloudflare assigns `non_identity@<team-name>.cloudflareaccess.com` to devices
// enrolled via a Service Token (Service Auth) policy.
const serviceTokenEnrollmentEmail = 'non_identity@totto2727.cloudflareaccess.com'
const serviceTokenIdentity = `identity.email == "${serviceTokenEnrollmentEmail}"`
const nonServiceTokenIdentity = `not (identity.email in {"${serviceTokenEnrollmentEmail}"})`

const authProxyGithubWorkerName = 'auth-proxy-github'
const authProxyFatedbWorkerName = 'auth-proxy-fatedb'
const authProxyCloudflareBrowserWorkerName = 'auth-proxy-cloudflare-browser'
const authProxyContext7WorkerName = 'auth-proxy-context7'
const authProxyMonidWorkerName = 'auth-proxy-monid'
const authProxyProjektorWorkerName = 'auth-proxy-projektor'
const workerCatalogLimit = 1000

const githubAuthProxyHosts = ['github.com', 'api.github.com', 'uploads.github.com'] as const
const cloudflareBrowserAuthProxyHost = 'browser-api.totto2727.dev'
const cloudflareBrowserAuthProxyHosts = [cloudflareBrowserAuthProxyHost] as const
const context7AuthProxyHosts = ['context7.com', 'mcp.context7.com'] as const
const monidAuthProxyHosts = ['api.monid.ai'] as const
const projektorAuthProxyHosts = ['projektor-api.totto2727.dev'] as const
const fatedbAuthProxyHosts = ['fatedb-api.totto2727.dev'] as const

const allAuthProxyHosts = [
  ...githubAuthProxyHosts,
  ...cloudflareBrowserAuthProxyHosts,
  ...context7AuthProxyHosts,
  ...monidAuthProxyHosts,
  ...projektorAuthProxyHosts,
  ...fatedbAuthProxyHosts,
] as const

function buildHostTraffic(selector: 'http.conn.hostname' | 'http.request.host', hosts: readonly string[]) {
  const hostSet = hosts.map((host) => `"${host}"`).join(' ')
  return `${selector} in {${hostSet}}`
}

function buildStrictHostPairTraffic(hosts: readonly string[]) {
  const pairs = hosts.map((host) => `(http.conn.hostname == "${host}" and http.request.host == "${host}")`)
  return pairs.join(' or ')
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

// Bypass TLS decryption for all hosts outside the nine auth-proxy target hosts.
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
// Precedences 110–160 avoid colliding with the retired single-Worker policy (100) during cutover.
// Scoped exclusively to Service Token enrolled AI bot devices.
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
    traffic: buildStrictHostPairTraffic(githubAuthProxyHosts),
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
    traffic: buildStrictHostPairTraffic(fatedbAuthProxyHosts),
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
    traffic: buildStrictHostPairTraffic(cloudflareBrowserAuthProxyHosts),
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
    traffic: buildStrictHostPairTraffic(context7AuthProxyHosts),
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
    traffic: buildStrictHostPairTraffic(monidAuthProxyHosts),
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
    traffic: buildStrictHostPairTraffic(projektorAuthProxyHosts),
    ruleSettings: {
      forward: {
        workerId: authProxyProjektorWorkerId,
      },
    },
  },
  { protect: true },
)
