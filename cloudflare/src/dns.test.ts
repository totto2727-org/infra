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
  const { browserApiDns, dmarc, fatedbApiDns, gitSignApiDns, nixCacheApiDns } = await import('./dns.ts')
  await Promise.all([
    new Promise<void>((resolve) => dmarc.id.apply(() => resolve())),
    new Promise<void>((resolve) => fatedbApiDns.id.apply(() => resolve())),
    new Promise<void>((resolve) => browserApiDns.id.apply(() => resolve())),
    new Promise<void>((resolve) => nixCacheApiDns.id.apply(() => resolve())),
    new Promise<void>((resolve) => gitSignApiDns.id.apply(() => resolve())),
  ])
  for (const [request] of registration.mock.calls) {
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
        name: 'iac-prod-dns-nix-cache-api',
        id: '',
        protect: true,
      },
      {
        name: 'iac-prod-dns-git-sign-api',
        id: '',
        protect: true,
      },
    ])
  })

  test('preserves the exact quoted TXT values and registers proxied discard-only AAAA for fatedb-api', () => {
    expect(resources.map(({ type, name, inputs }) => ({ type, name, inputs }))).toEqual([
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
        name: 'iac-prod-dns-nix-cache-api',
        inputs: {
          zoneId: '502c8e36ae3b0e13da67e015e67c6b35',
          name: 'nix-cache-api.totto2727.dev',
          type: 'AAAA',
          content: '100::',
          ttl: 1,
          proxied: true,
          tags: [],
        },
      },
      {
        type: 'cloudflare:index/dnsRecord:DnsRecord',
        name: 'iac-prod-dns-git-sign-api',
        inputs: {
          zoneId: '502c8e36ae3b0e13da67e015e67c6b35',
          name: 'git-sign-api.totto2727.dev',
          type: 'AAAA',
          content: '100::',
          ttl: 1,
          proxied: true,
          tags: [],
        },
      },
    ])
  })
})
