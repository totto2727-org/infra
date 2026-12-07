import * as cloudflare from '@pulumi/cloudflare'

import * as config from './config.ts'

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

const authProxyWorker = cloudflare.getWorkerOutput({
  accountId: config.accountID,
  workerId: 'auth-proxy',
})

export const authProxyWorkerId = authProxyWorker.id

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
    traffic: `http.request.host not in {${authProxyHostSet}} and not (http.request.host matches "${tursoHostRegex}")`,
  },
  { protect: true },
)

// Forward decrypted HTTPS traffic for the six target services to the auth-proxy Worker,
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
    traffic: `http.request.host in {${authProxyHostSet}} or http.request.host matches "${tursoHostRegex}"`,
    ruleSettings: {
      forward: {
        workerId: authProxyWorkerId,
      },
    },
  },
  { protect: true },
)
