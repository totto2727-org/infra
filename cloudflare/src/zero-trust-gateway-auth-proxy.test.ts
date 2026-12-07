import * as pulumi from '@pulumi/pulumi'
import { afterAll, beforeAll, expect, test, vi } from 'vite-plus/test'

const mockWorkerId = '0123456789abcdef0123456789abcdef'
const resources: pulumi.runtime.MockResourceArgs[] = []
const options = new Map<string, pulumi.CustomResourceOptions>()
const lookupCalls: pulumi.runtime.MockCallArgs[] = []
let resolvedWorkerId: string | undefined
let validateWorkerIdFn: ((workerId: string, source: string) => string) | undefined

beforeAll(async () => {
  vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'test-account')
  await pulumi.runtime.setMocks(
    {
      call: (args) => {
        lookupCalls.push(args)
        if (args.token === 'cloudflare:index/getWorker:getWorker') {
          return { id: mockWorkerId, name: 'auth-proxy' }
        }
        throw new Error(`Unexpected provider invocation: ${args.token}`)
      },
      newResource: (args) => {
        if (args.type !== 'pulumi:pulumi:Stack') resources.push(args)
        // oxlint-disable-next-line typescript/no-unsafe-assignment -- Echo native mock inputs as resource state.
        return { id: args.id ?? `id-${args.name}`, state: args.inputs }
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
    validateWorkerIdFn = module.validateWorkerId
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

test('looks up the auth-proxy Worker ID by name and rejects invalid Worker IDs', () => {
  expect(lookupCalls).toEqual([
    expect.objectContaining({
      token: 'cloudflare:index/getWorker:getWorker',
      inputs: {
        accountId: 'test-account',
        workerId: 'auth-proxy',
      },
    }),
  ])
  expect(resolvedWorkerId).toBe(mockWorkerId)
  expect(validateWorkerIdFn?.(mockWorkerId, 'test')).toBe(mockWorkerId)
  expect(() => validateWorkerIdFn?.('auth-proxy', 'test')).toThrow(/32-character lowercase hex/)
})

test('declares a Do Not Inspect policy that skips TLS decryption outside the six target services', () => {
  const policy = resources.find(({ name }) => name === 'iac-prod-gateway-auth-proxy-do-not-inspect')
  expect(policy).toEqual(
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
        traffic:
          'http.request.host not in {"github.com" "api.github.com" "uploads.github.com" "api.cloudflare.com" "context7.com" "mcp.context7.com" "api.monid.ai" "projektor-api.totto2727.dev" "api.turso.tech"} and not (http.request.host matches "^.+\\\\.turso\\\\.io$")',
      },
    }),
  )
  expect(options.get('iac-prod-gateway-auth-proxy-do-not-inspect')).toEqual(expect.objectContaining({ protect: true }))
})

test('declares a Forward HTTP policy routing all six target services to the auth-proxy Worker', () => {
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
