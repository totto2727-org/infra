import * as pulumi from '@pulumi/pulumi'
import { getMonitor } from '@pulumi/pulumi/runtime/settings.js'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vite-plus/test'

const resources: pulumi.runtime.MockResourceArgs[] = []
const imports: { name: string; id: string; protect: boolean }[] = []

beforeAll(async () => {
  vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'test-account')
  await pulumi.runtime.setMocks(
    {
      call: (args) => {
        if (args.token === 'cloudflare:index/getZeroTrustTunnelCloudflaredToken:getZeroTrustTunnelCloudflaredToken') {
          return {
            accountId: args.inputs.accountId,
            tunnelId: args.inputs.tunnelId,
            token: `tunnel-token-${String(args.inputs.tunnelId)}`,
          }
        }
        throw new Error(`Unexpected provider invocation: ${args.token}`)
      },
      newResource: (args) => {
        resources.push(args)
        // oxlint-disable-next-line typescript/no-unsafe-assignment -- Pulumi mock inputs are provider-owned state.
        return { id: args.name, state: args.inputs }
      },
    },
    'cloudflare',
    'production',
  )
  const monitor = getMonitor()
  if (!monitor) throw new Error('Pulumi mock monitor is required')
  const registration = vi.spyOn(monitor, 'registerResource')
  const { browserApiDns, dmarc, fatedbApiDns, yachi8000OrcaDns } = await import('./dns.ts')
  await Promise.all([
    new Promise<void>((resolve) => dmarc.id.apply(() => resolve())),
    new Promise<void>((resolve) => fatedbApiDns.id.apply(() => resolve())),
    new Promise<void>((resolve) => browserApiDns.id.apply(() => resolve())),
    new Promise<void>((resolve) => yachi8000OrcaDns.id.apply(() => resolve())),
  ])
  for (const [request] of registration.mock.calls) {
    if (request.getType() !== 'cloudflare:index/dnsRecord:DnsRecord') continue
    imports.push({ name: request.getName(), id: request.getImportid(), protect: request.getProtect() === true })
  }
})

afterAll(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('Shared DNS adoption', () => {
  test('imports and protects DMARC and registers protected placeholder DNS for fatedb-api', () => {
    expect(imports).toEqual([
      {
        name: 'iac-prod-dns-dmarc',
        id: '502c8e36ae3b0e13da67e015e67c6b35/ebd045e894a1bad55664cbce5afad9ca',
        protect: true,
      },
      {
        name: 'iac-prod-dns-fatedb-api',
        id: '',
        protect: true,
      },
      {
        name: 'iac-prod-dns-browser-api',
        id: '',
        protect: true,
      },
      {
        name: 'iac-prod-dns-yachi8000-orca',
        id: '',
        protect: true,
      },
    ])
  })

  test('preserves the exact quoted TXT values and registers proxied DNS records for auth-proxy and yachi8000-orca', () => {
    expect(
      resources
        .filter(({ type }) => type === 'cloudflare:index/dnsRecord:DnsRecord')
        .map(({ type, name, inputs }) => ({ type, name, inputs })),
    ).toEqual([
      {
        type: 'cloudflare:index/dnsRecord:DnsRecord',
        name: 'iac-prod-dns-dmarc',
        inputs: {
          zoneId: '502c8e36ae3b0e13da67e015e67c6b35',
          name: '_dmarc.totto2727.dev',
          type: 'TXT',
          content: '"v=DMARC1; p=none; rua=mailto:360da409adee42c39d6c4a3f54fbdbb6@dmarc-reports.cloudflare.net"',
          ttl: 1,
          proxied: false,
          tags: [],
        },
      },
      {
        type: 'cloudflare:index/dnsRecord:DnsRecord',
        name: 'iac-prod-dns-fatedb-api',
        inputs: {
          zoneId: '502c8e36ae3b0e13da67e015e67c6b35',
          name: 'fatedb-api.totto2727.dev',
          type: 'AAAA',
          content: '100::',
          ttl: 1,
          proxied: true,
          tags: [],
        },
      },
      {
        type: 'cloudflare:index/dnsRecord:DnsRecord',
        name: 'iac-prod-dns-browser-api',
        inputs: {
          zoneId: '502c8e36ae3b0e13da67e015e67c6b35',
          name: 'browser-api.totto2727.dev',
          type: 'AAAA',
          content: '100::',
          ttl: 1,
          proxied: true,
          tags: [],
        },
      },
      {
        type: 'cloudflare:index/dnsRecord:DnsRecord',
        name: 'iac-prod-dns-yachi8000-orca',
        inputs: {
          zoneId: '502c8e36ae3b0e13da67e015e67c6b35',
          name: 'yachi8000-orca.totto2727.dev',
          type: 'CNAME',
          content: 'iac-prod-yachi8000-oracle-tunnel.cfargotunnel.com',
          ttl: 1,
          proxied: true,
          tags: [],
        },
      },
    ])
  })
})
