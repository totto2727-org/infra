import * as cloudflare from '@pulumi/cloudflare'

import * as config from './config.ts'

const authProxyWorkerName = 'auth-proxy'
const workerCatalogLimit = 1000
const immutableWorkerIdPattern = /^[0-9a-f]{32}$|^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

const authProxyHosts = [
  'github.com',
  'api.github.com',
  'uploads.github.com',
  'api.cloudflare.com',
  'context7.com',
  'mcp.context7.com',
  'api.monid.ai',
  'projektor-api.totto2727.dev',
  'api.turso.tech',
] as const

const authProxyHostSet = authProxyHosts.map((host) => `"${host}"`).join(' ')
const tursoHostRegex = '^.+\\\\.turso\\\\.io$'
const authProxyTraffic = `http.request.host in {${authProxyHostSet}} or http.request.host matches "${tursoHostRegex}"`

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

// `cloudflare.getWorkerOutput` overwrites `id` with the input `workerId` ("auth-proxy"),
// whereas `cloudflare.getWorkersOutput` returns each Worker's immutable ID from the API.
export const authProxyWorkerId = cloudflare
  .getWorkersOutput({
    accountId: config.accountID,
    maxItems: workerCatalogLimit,
  })
  .apply(({ results }) => resolveWorkerId(results, authProxyWorkerName))

// Bypass TLS decryption for all hosts outside the six auth-proxy target services.
// Gateway evaluates Do Not Inspect ("off") policies before inspection and other HTTP actions.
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
    traffic: `not (${authProxyTraffic})`,
  },
  { protect: true },
)

// Forward decrypted HTTPS traffic for the six target services to the auth-proxy Worker,
// which injects credentials from its Worker secrets and enforces service-specific policies.
export const gatewayAuthProxyForwardPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-forward'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-forward'),
    description: 'Forward auth-proxy target service traffic to the auth-proxy Worker.',
    action: 'forward',
    enabled: true,
    filters: ['http'],
    precedence: 100,
    traffic: authProxyTraffic,
    ruleSettings: {
      forward: {
        workerId: authProxyWorkerId,
      },
    },
  },
  { protect: true },
)
