import * as pulumi from '@pulumi/pulumi'
import { afterAll, beforeAll, expect, test, vi } from 'vite-plus/test'

const mockWorkerId = '0123456789abcdef0123456789abcdef'
const resources: pulumi.runtime.MockResourceArgs[] = []
const options = new Map<string, pulumi.CustomResourceOptions>()
const lookupCalls: pulumi.runtime.MockCallArgs[] = []
let resolvedWorkerId: string | undefined
let resolveWorkerId: typeof import('./zero-trust-gateway-auth-proxy.ts').resolveWorkerId

beforeAll(async () => {
  vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'test-account')
  await pulumi.runtime.setMocks(
    {
      call: (args) => {
        lookupCalls.push(args)
        if (args.token === 'cloudflare:index/getWorkers:getWorkers') {
          return {
            results: [
              { id: 'fedcba9876543210fedcba9876543210', name: 'other-worker' },
              { id: mockWorkerId, name: 'auth-proxy' },
            ],
          }
        }
        throw new Error(`Unexpected provider invocation: ${args.token}`)
      },
      newResource: (args) => {
        if (args.type !== 'pulumi:pulumi:Stack') resources.push(args)
        // oxlint-disable-next-line typescript/no-unsafe-assignment -- Echo native mock inputs as resource state.
        return { id: args.id || `id-${args.name}`, state: args.inputs }
      },
    },
    'cloudflare',
    'production',
  )
  await pulumi.runtime.runInPulumiStack(async () => {
    pulumi.runtime.registerStackTransformation((args) => {
      if (args.type.startsWith('cloudflare:')) options.set(args.name, args.opts)
      return undefined
    })
    const module = await import('./zero-trust-gateway-auth-proxy.ts')
    resolveWorkerId = module.resolveWorkerId
    await Promise.all([
      new Promise<void>((resolve) =>
        module.authProxyWorkerId.apply((value) => {
          resolvedWorkerId = value
          resolve()
        }),
      ),
      new Promise<void>((resolve) => module.gatewayAuthProxyDoNotInspectPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyForwardPolicy.urn.apply(() => resolve())),
    ])
    return {}
  })
})

afterAll(() => vi.unstubAllEnvs())

test('looks up the auth-proxy immutable Worker ID via getWorkers', () => {
  expect(lookupCalls).toEqual([
    expect.objectContaining({
      token: 'cloudflare:index/getWorkers:getWorkers',
      inputs: {
        accountId: 'test-account',
        maxItems: 1000,
      },
    }),
  ])
  expect(resolvedWorkerId).toBe(mockWorkerId)
  expect(resolvedWorkerId).not.toBe('auth-proxy')
  expect(resolvedWorkerId).toMatch(/^[0-9a-f]{32}$/)
})

test('declares a Do Not Inspect policy with pre-decryption http.conn.hostname negation complementing the Forward policy', () => {
  const doNotInspectPolicy = resources.find(({ name }) => name === 'iac-prod-gateway-auth-proxy-do-not-inspect')
  const forwardPolicy = resources.find(({ name }) => name === 'iac-prod-gateway-auth-proxy-forward')
  const expectedDoNotInspectTraffic =
    'not (http.conn.hostname in {"github.com" "api.github.com" "uploads.github.com" "api.cloudflare.com" "context7.com" "mcp.context7.com" "api.monid.ai" "projektor-api.totto2727.dev" "api.turso.tech"} or http.conn.hostname matches "^.+\\\\.turso\\\\.io$")'

  expect(doNotInspectPolicy).toEqual(
    expect.objectContaining({
      custom: true,
      name: 'iac-prod-gateway-auth-proxy-do-not-inspect',
      type: 'cloudflare:index/zeroTrustGatewayPolicy:ZeroTrustGatewayPolicy',
      inputs: {
        accountId: 'test-account',
        name: 'iac-prod-gateway-auth-proxy-do-not-inspect',
        description: 'Skip TLS decryption for all hosts except the auth-proxy target services.',
        action: 'off',
        enabled: true,
        filters: ['http'],
        precedence: 10,
        traffic: expectedDoNotInspectTraffic,
      },
    }),
  )
  expect(doNotInspectPolicy?.inputs.traffic).not.toContain('not in')
  expect(doNotInspectPolicy?.inputs.traffic).not.toContain('http.request.host')
  expect(doNotInspectPolicy?.inputs.traffic).toBe(
    `not (${String(forwardPolicy?.inputs.traffic).replaceAll('http.request.host', 'http.conn.hostname')})`,
  )
  expect(options.get('iac-prod-gateway-auth-proxy-do-not-inspect')).toEqual(expect.objectContaining({ protect: true }))
})

test('declares a Forward HTTP policy routing all six target services to the immutable auth-proxy Worker ID', () => {
  const policy = resources.find(({ name }) => name === 'iac-prod-gateway-auth-proxy-forward')
  expect(policy).toEqual(
    expect.objectContaining({
      custom: true,
      name: 'iac-prod-gateway-auth-proxy-forward',
      type: 'cloudflare:index/zeroTrustGatewayPolicy:ZeroTrustGatewayPolicy',
      inputs: {
        accountId: 'test-account',
        name: 'iac-prod-gateway-auth-proxy-forward',
        description: 'Forward auth-proxy target service traffic to the auth-proxy Worker.',
        action: 'forward',
        enabled: true,
        filters: ['http'],
        precedence: 100,
        traffic:
          'http.request.host in {"github.com" "api.github.com" "uploads.github.com" "api.cloudflare.com" "context7.com" "mcp.context7.com" "api.monid.ai" "projektor-api.totto2727.dev" "api.turso.tech"} or http.request.host matches "^.+\\\\.turso\\\\.io$"',
        ruleSettings: {
          forward: {
            workerId: mockWorkerId,
          },
        },
      },
    }),
  )
  expect(options.get('iac-prod-gateway-auth-proxy-forward')).toEqual(expect.objectContaining({ protect: true }))
})

test('resolveWorkerId rejects missing, duplicate, non-immutable, or truncated Worker results', () => {
  expect(() => resolveWorkerId([], 'auth-proxy')).toThrow(/found 0/)
  expect(() =>
    resolveWorkerId(
      [
        { id: mockWorkerId, name: 'auth-proxy' },
        { id: 'fedcba9876543210fedcba9876543210', name: 'auth-proxy' },
      ],
      'auth-proxy',
    ),
  ).toThrow(/found 2/)
  expect(() => resolveWorkerId([{ id: 'auth-proxy', name: 'auth-proxy' }], 'auth-proxy')).toThrow(/immutable Worker ID/)
  expect(() =>
    resolveWorkerId(
      Array.from({ length: 1000 }, (_, index) => ({
        id: index.toString(16).padStart(32, '0'),
        name: `worker-${index}`,
      })),
      'auth-proxy',
    ),
  ).toThrow(/1000-item limit/)
})
