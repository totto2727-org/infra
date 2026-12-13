import * as cloudflare from '@pulumi/cloudflare'

import * as config from './config.ts'

const authProxyGithubWorkerName = 'auth-proxy-github'
const authProxyFatedbWorkerName = 'auth-proxy-fatedb'
const authProxyApiTokenWorkerName = 'auth-proxy-api-token'
const workerCatalogLimit = 1000
const immutableWorkerIdPattern = /^[0-9a-f]{32}$|^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

const githubAuthProxyHosts = ['github.com', 'api.github.com', 'uploads.github.com'] as const
const apiTokenAuthProxyHosts = [
  'api.cloudflare.com',
  'context7.com',
  'mcp.context7.com',
  'api.monid.ai',
  'projektor-api.totto2727.dev',
] as const
const fatedbAuthProxyHosts = ['fatedb-api.totto2727.dev'] as const

const allAuthProxyHosts = [...githubAuthProxyHosts, ...apiTokenAuthProxyHosts, ...fatedbAuthProxyHosts] as const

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
  if (!immutableWorkerIdPattern.test(match.id)) {
    throw new Error(`Expected Worker ${name} to have an immutable Worker ID; got "${match.id}"`)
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

export const authProxyApiTokenWorkerId = workersCatalog.apply(({ results }) =>
  resolveWorkerId(results, authProxyApiTokenWorkerName),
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

// Forward decrypted HTTPS traffic for each credential boundary to its dedicated Worker.
// Precedences 110/120/130 avoid colliding with the retired single-Worker policy (100) during cutover.
export const gatewayAuthProxyGithubForwardPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-github-forward'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-github-forward'),
    description: 'Forward GitHub traffic to the auth-proxy-github Worker.',
    action: 'forward',
    enabled: true,
    filters: ['http'],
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
    precedence: 120,
    traffic: buildHostTraffic('http.request.host', fatedbAuthProxyHosts),
    ruleSettings: {
      forward: {
        workerId: authProxyFatedbWorkerId,
      },
    },
  },
  { protect: true },
)

export const gatewayAuthProxyApiTokenForwardPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-api-token-forward'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-api-token-forward'),
    description: 'Forward API-token service traffic to the auth-proxy-api-token Worker.',
    action: 'forward',
    enabled: true,
    filters: ['http'],
    precedence: 130,
    traffic: buildHostTraffic('http.request.host', apiTokenAuthProxyHosts),
    ruleSettings: {
      forward: {
        workerId: authProxyApiTokenWorkerId,
      },
    },
  },
  { protect: true },
)
