import * as cloudflare from '@pulumi/cloudflare'
import * as pulumi from '@pulumi/pulumi'

import * as config from './config.ts'

const zeroTrustConfig = new pulumi.Config('zeroTrust')
const hostMacSerialNumber = zeroTrustConfig.requireSecret('hostMacSerialNumber')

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

// Reusable serial-number list so the host Mac's hardware serial number is kept
// in Pulumi encrypted secret config and never committed in plaintext.
export const hostMacSerialList = new cloudflare.ZeroTrustList(
  config.resourceName('host-mac-serial-list'),
  {
    accountId: config.accountID,
    name: config.resourceName('host-mac-serial-list'),
    description: 'Hardware serial numbers of host Macs excluded from auth-proxy Gateway inspection and forwarding.',
    type: 'SERIAL',
    items: [{ value: hostMacSerialNumber, description: 'Host Mac' }],
  },
  { protect: true },
)

const hostMacIdentity = pulumi.interpolate`device.os.type == "mac" or device.serial_number in $${hostMacSerialList.id}`
const authProxyGuestIdentity = pulumi.interpolate`device.os.type == "linux" and not (device.serial_number in $${hostMacSerialList.id})`

// Defense-in-depth: bypass TLS decryption for the host Mac (by OS and serial number)
// even if traffic to an auth-proxy host ever reaches Gateway.
export const gatewayAuthProxyHostMacDoNotInspectPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-host-mac-do-not-inspect'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-host-mac-do-not-inspect'),
    description: 'Skip TLS decryption for the host Mac across all HTTP traffic.',
    action: 'off',
    enabled: true,
    filters: ['http'],
    identity: hostMacIdentity,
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
// Scoped to Linux guests and explicitly excluding the host Mac serial number list.
export const gatewayAuthProxyGithubForwardPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-github-forward'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-github-forward'),
    description: 'Forward GitHub traffic to the auth-proxy-github Worker.',
    action: 'forward',
    enabled: true,
    filters: ['http'],
    identity: authProxyGuestIdentity,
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
    identity: authProxyGuestIdentity,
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

export const gatewayAuthProxyCloudflareBrowserForwardPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-auth-proxy-cloudflare-browser-forward'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-auth-proxy-cloudflare-browser-forward'),
    description: 'Forward Cloudflare Browser Run API traffic to the auth-proxy-cloudflare-browser Worker.',
    action: 'forward',
    enabled: true,
    filters: ['http'],
    identity: authProxyGuestIdentity,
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
    identity: authProxyGuestIdentity,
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
    identity: authProxyGuestIdentity,
    precedence: 150,
    traffic: buildHostTraffic('http.request.host', monidAuthProxyHosts),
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
    identity: authProxyGuestIdentity,
    precedence: 160,
    traffic: buildHostTraffic('http.request.host', projektorAuthProxyHosts),
    ruleSettings: {
      forward: {
        workerId: authProxyProjektorWorkerId,
      },
    },
  },
  { protect: true },
)
