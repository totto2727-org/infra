import * as pulumi from '@pulumi/pulumi'
import { afterAll, beforeAll, expect, test, vi } from 'vite-plus/test'

const mockGithubWorkerId = '0123456789abcdef0123456789abcdef'
const mockFatedbWorkerId = '11111111111111111111111111111111'
const mockApiTokenWorkerId = '22222222222222222222222222222222'
const resources: pulumi.runtime.MockResourceArgs[] = []
const options = new Map<string, pulumi.CustomResourceOptions>()
const lookupCalls: pulumi.runtime.MockCallArgs[] = []
let resolvedWorkerIds: {
  apiToken: string | undefined
  fatedb: string | undefined
  github: string | undefined
} = {
  apiToken: undefined,
  fatedb: undefined,
  github: undefined,
}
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
              { id: mockGithubWorkerId, name: 'auth-proxy-github' },
              { id: mockFatedbWorkerId, name: 'auth-proxy-fatedb' },
              { id: mockApiTokenWorkerId, name: 'auth-proxy-api-token' },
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
        module.authProxyGithubWorkerId.apply((value) => {
          resolvedWorkerIds.github = value
          resolve()
        }),
      ),
      new Promise<void>((resolve) =>
        module.authProxyFatedbWorkerId.apply((value) => {
          resolvedWorkerIds.fatedb = value
          resolve()
        }),
      ),
      new Promise<void>((resolve) =>
        module.authProxyApiTokenWorkerId.apply((value) => {
          resolvedWorkerIds.apiToken = value
          resolve()
        }),
      ),
      new Promise<void>((resolve) => module.gatewayAuthProxyDoNotInspectPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyGithubForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyFatedbForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyApiTokenForwardPolicy.urn.apply(() => resolve())),
    ])
    return {}
  })
})

afterAll(() => vi.unstubAllEnvs())

test('looks up all three auth-proxy immutable Worker IDs via a single getWorkers call', () => {
  expect(lookupCalls).toEqual([
    expect.objectContaining({
      token: 'cloudflare:index/getWorkers:getWorkers',
      inputs: {
        accountId: 'test-account',
        maxItems: 1000,
      },
    }),
  ])
  expect(resolvedWorkerIds).toEqual({
    apiToken: mockApiTokenWorkerId,
    fatedb: mockFatedbWorkerId,
    github: mockGithubWorkerId,
  })
  for (const id of Object.values(resolvedWorkerIds)) {
    expect(id).toMatch(/^[0-9a-f]{32}$/)
  }
})

test('declares a Do Not Inspect policy with pre-decryption http.conn.hostname negation covering all nine target hosts', () => {
  const doNotInspectPolicy = resources.find(({ name }) => name === 'iac-prod-gateway-auth-proxy-do-not-inspect')
  const expectedDoNotInspectTraffic =
    'not (http.conn.hostname in {"github.com" "api.github.com" "uploads.github.com" "api.cloudflare.com" "context7.com" "mcp.context7.com" "api.monid.ai" "projektor-api.totto2727.dev" "fatedb-api.totto2727.dev"})'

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
  expect(options.get('iac-prod-gateway-auth-proxy-do-not-inspect')).toEqual(expect.objectContaining({ protect: true }))
})

test('declares three protected Forward HTTP policies routing each host group to its dedicated Worker ID', () => {
  const expectedPolicies = [
    {
      name: 'iac-prod-gateway-auth-proxy-github-forward',
      description: 'Forward GitHub traffic to the auth-proxy-github Worker.',
      precedence: 110,
      traffic: 'http.request.host in {"github.com" "api.github.com" "uploads.github.com"}',
      workerId: mockGithubWorkerId,
    },
    {
      name: 'iac-prod-gateway-auth-proxy-fatedb-forward',
      description: 'Forward FateDB API traffic to the auth-proxy-fatedb Worker.',
      precedence: 120,
      traffic: 'http.request.host in {"fatedb-api.totto2727.dev"}',
      workerId: mockFatedbWorkerId,
    },
    {
      name: 'iac-prod-gateway-auth-proxy-api-token-forward',
      description: 'Forward API-token service traffic to the auth-proxy-api-token Worker.',
      precedence: 130,
      traffic:
        'http.request.host in {"api.cloudflare.com" "context7.com" "mcp.context7.com" "api.monid.ai" "projektor-api.totto2727.dev"}',
      workerId: mockApiTokenWorkerId,
    },
  ]

  for (const expected of expectedPolicies) {
    const policy = resources.find(({ name }) => name === expected.name)
    expect(policy).toEqual(
      expect.objectContaining({
        custom: true,
        name: expected.name,
        type: 'cloudflare:index/zeroTrustGatewayPolicy:ZeroTrustGatewayPolicy',
        inputs: {
          accountId: 'test-account',
          name: expected.name,
          description: expected.description,
          action: 'forward',
          enabled: true,
          filters: ['http'],
          precedence: expected.precedence,
          traffic: expected.traffic,
          ruleSettings: {
            forward: {
              workerId: expected.workerId,
            },
          },
        },
      }),
    )
    expect(options.get(expected.name)).toEqual(expect.objectContaining({ protect: true }))
  }

  expect(resources.find(({ name }) => name === 'iac-prod-gateway-auth-proxy-forward')).toBeUndefined()
})

test('resolveWorkerId rejects missing, duplicate, non-immutable, or truncated Worker results', () => {
  expect(() => resolveWorkerId([], 'auth-proxy-github')).toThrow(/found 0/)
  expect(() =>
    resolveWorkerId(
      [
        { id: mockGithubWorkerId, name: 'auth-proxy-github' },
        { id: 'fedcba9876543210fedcba9876543210', name: 'auth-proxy-github' },
      ],
      'auth-proxy-github',
    ),
  ).toThrow(/found 2/)
  expect(() => resolveWorkerId([{ id: 'auth-proxy-github', name: 'auth-proxy-github' }], 'auth-proxy-github')).toThrow(
    /immutable Worker ID/,
  )
  expect(() =>
    resolveWorkerId(
      Array.from({ length: 1000 }, (_, index) => ({
        id: index.toString(16).padStart(32, '0'),
        name: `worker-${index}`,
      })),
      'auth-proxy-github',
    ),
  ).toThrow(/1000-item limit/)
})
