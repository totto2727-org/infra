import * as cloudflare from '@pulumi/cloudflare'
import * as pulumi from '@pulumi/pulumi'

import * as config from './config.ts'

const workerIdPattern = /^[0-9a-f]{32}$/

export const authProxyServiceHosts = {
  github: ['github.com', 'api.github.com', 'uploads.github.com'],
  cloudflareBrowserRun: ['api.cloudflare.com'],
  context7: ['context7.com', 'mcp.context7.com'],
  monid: ['api.monid.ai'],
  projektor: ['projektor-api.totto2727.dev'],
  tursoApi: ['api.turso.tech'],
} as const

export const authProxyExactHosts = [
  ...authProxyServiceHosts.github,
  ...authProxyServiceHosts.cloudflareBrowserRun,
  ...authProxyServiceHosts.context7,
  ...authProxyServiceHosts.monid,
  ...authProxyServiceHosts.projektor,
  ...authProxyServiceHosts.tursoApi,
] as const

// Turso database endpoints use per-database *.turso.io HTTPS hostnames (/v2/pipeline).
export const authProxyHostRegexes = ['^.+\\.turso\\.io$'] as const

const quotedHostSet = authProxyExactHosts.map((host) => `"${host}"`).join(' ')
const wirefilterRegexLiteral = (pattern: string) => JSON.stringify(pattern)

export const authProxyDoNotInspectTraffic = [
  `http.request.host not in {${quotedHostSet}}`,
  ...authProxyHostRegexes.map((pattern) => `not (http.request.host matches ${wirefilterRegexLiteral(pattern)})`),
].join(' and ')

export const authProxyForwardTraffic = [
  `http.request.host in {${quotedHostSet}}`,
  ...authProxyHostRegexes.map((pattern) => `http.request.host matches ${wirefilterRegexLiteral(pattern)}`),
].join(' or ')

export function validateWorkerId(workerId: string, source: string): string {
  if (!workerIdPattern.test(workerId)) {
    throw new Error(`Expected 32-character lowercase hex Cloudflare Worker ID from ${source}; got "${workerId}"`)
  }
  return workerId
}

export const authProxyWorkerId: pulumi.Output<string> =
  config.authProxyWorkerIdOverride !== undefined
    ? pulumi.output(
        validateWorkerId(
          config.authProxyWorkerIdOverride,
          'cloudflare:authProxyWorkerId / CLOUDFLARE_AUTH_PROXY_WORKER_ID',
        ),
      )
    : cloudflare
        .getWorkerOutput({
          accountId: config.accountID,
          workerId: config.authProxyWorkerName,
        })
        .id.apply((id) => validateWorkerId(id, `getWorker(${config.authProxyWorkerName})`))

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
    traffic: authProxyDoNotInspectTraffic,
  },
  { protect: true },
)

// Forward decrypted HTTPS traffic for the six target services to the auth-proxy Middleware Worker,
// which injects credentials from Cloudflare Secrets Store and enforces service-specific policies.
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
    traffic: authProxyForwardTraffic,
    ruleSettings: {
      forward: {
        workerId: authProxyWorkerId,
      },
    },
  },
  { protect: true },
)
