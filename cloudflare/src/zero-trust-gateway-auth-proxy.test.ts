import * as pulumi from '@pulumi/pulumi'
import { afterAll, beforeAll, expect, test, vi } from 'vite-plus/test'

const mockGithubWorkerId = '0123456789abcdef0123456789abcdef'
const mockFatedbWorkerId = '11111111111111111111111111111111'
const mockCloudflareBrowserWorkerId = '22222222222222222222222222222222'
const mockContext7WorkerId = '33333333333333333333333333333333'
const mockMonidWorkerId = '44444444444444444444444444444444'
const mockProjektorWorkerId = '55555555555555555555555555555555'
const mockNixCacheWorkerId = '66666666666666666666666666666666'
const mockGitSignWorkerId = '77777777777777777777777777777777'
const resources: pulumi.runtime.MockResourceArgs[] = []
const options = new Map<string, pulumi.CustomResourceOptions>()
const lookupCalls: pulumi.runtime.MockCallArgs[] = []
let resolvedWorkerIds: {
  cloudflareBrowser: string | undefined
  context7: string | undefined
  fatedb: string | undefined
  github: string | undefined
  gitSign: string | undefined
  monid: string | undefined
  nixCache: string | undefined
  projektor: string | undefined
} = {
  cloudflareBrowser: undefined,
  context7: undefined,
  fatedb: undefined,
  github: undefined,
  gitSign: undefined,
  monid: undefined,
  nixCache: undefined,
  projektor: undefined,
}
let resolveWorkerId: typeof import('./zero-trust-gateway-auth-proxy.ts').resolveWorkerId

const expectedServiceTokenIdentity = 'identity.email in {"non_identity@totto2727.cloudflareaccess.com"}'
const expectedNonServiceTokenIdentity = 'not (identity.email in {"non_identity@totto2727.cloudflareaccess.com"})'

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
              { id: mockCloudflareBrowserWorkerId, name: 'auth-proxy-cloudflare-browser' },
              { id: mockContext7WorkerId, name: 'auth-proxy-context7' },
              { id: mockMonidWorkerId, name: 'auth-proxy-monid' },
              { id: mockProjektorWorkerId, name: 'auth-proxy-projektor' },
              { id: mockNixCacheWorkerId, name: 'auth-proxy-nix-cache' },
              { id: mockGitSignWorkerId, name: 'auth-proxy-git-sign' },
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
        module.authProxyCloudflareBrowserWorkerId.apply((value) => {
          resolvedWorkerIds.cloudflareBrowser = value
          resolve()
        }),
      ),
      new Promise<void>((resolve) =>
        module.authProxyContext7WorkerId.apply((value) => {
          resolvedWorkerIds.context7 = value
          resolve()
        }),
      ),
      new Promise<void>((resolve) =>
        module.authProxyMonidWorkerId.apply((value) => {
          resolvedWorkerIds.monid = value
          resolve()
        }),
      ),
      new Promise<void>((resolve) =>
        module.authProxyProjektorWorkerId.apply((value) => {
          resolvedWorkerIds.projektor = value
          resolve()
        }),
      ),
      new Promise<void>((resolve) =>
        module.authProxyNixCacheWorkerId.apply((value) => {
          resolvedWorkerIds.nixCache = value
          resolve()
        }),
      ),
      new Promise<void>((resolve) =>
        module.authProxyGitSignWorkerId.apply((value) => {
          resolvedWorkerIds.gitSign = value
          resolve()
        }),
      ),
      new Promise<void>((resolve) =>
        module.gatewayAuthProxyNonServiceTokenDoNotInspectPolicy.urn.apply(() => resolve()),
      ),
      new Promise<void>((resolve) => module.gatewayAuthProxyDoNotInspectPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyGithubForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyFatedbForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyCloudflareBrowserForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyContext7ForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyMonidForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyProjektorForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyNixCacheForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyGitSignForwardPolicy.urn.apply(() => resolve())),
    ])
    return {}
  })
})

afterAll(() => {
  pulumi.runtime.setAllConfig({})
  vi.unstubAllEnvs()
})

test('looks up all eight auth-proxy immutable Worker IDs via a single getWorkers call', () => {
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
    cloudflareBrowser: mockCloudflareBrowserWorkerId,
    context7: mockContext7WorkerId,
    fatedb: mockFatedbWorkerId,
    github: mockGithubWorkerId,
    gitSign: mockGitSignWorkerId,
    monid: mockMonidWorkerId,
    nixCache: mockNixCacheWorkerId,
    projektor: mockProjektorWorkerId,
  })
  for (const id of Object.values(resolvedWorkerIds)) {
    expect(id).toMatch(/^[0-9a-f]{32}$/)
  }
})

test('declares a protected Do Not Inspect policy bypassing TLS decryption for all non-service-token devices', () => {
  const nonServiceTokenPolicy = resources.find(
    ({ name }) => name === 'iac-prod-gateway-auth-proxy-non-service-token-do-not-inspect',
  )
  expect(nonServiceTokenPolicy).toEqual(
    expect.objectContaining({
      custom: true,
      name: 'iac-prod-gateway-auth-proxy-non-service-token-do-not-inspect',
      type: 'cloudflare:index/zeroTrustGatewayPolicy:ZeroTrustGatewayPolicy',
      inputs: {
        accountId: 'test-account',
        name: 'iac-prod-gateway-auth-proxy-non-service-token-do-not-inspect',
        description: 'Skip TLS decryption for all HTTP traffic from non-service-token (human) devices.',
        action: 'off',
        enabled: true,
        filters: ['http'],
        identity: expectedNonServiceTokenIdentity,
        precedence: 5,
      },
    }),
  )
  expect(nonServiceTokenPolicy?.inputs.identity).not.toContain('!=')
  expect(nonServiceTokenPolicy?.inputs).not.toHaveProperty('traffic')
  expect(options.get('iac-prod-gateway-auth-proxy-non-service-token-do-not-inspect')).toEqual(
    expect.objectContaining({ protect: true }),
  )
})

test('declares a Do Not Inspect policy with pre-decryption http.conn.hostname negation covering all eleven target hosts', () => {
  const doNotInspectPolicy = resources.find(({ name }) => name === 'iac-prod-gateway-auth-proxy-do-not-inspect')
  const expectedDoNotInspectTraffic =
    'not (http.conn.hostname in {"github.com" "api.github.com" "uploads.github.com" "browser-api.totto2727.dev" "context7.com" "mcp.context7.com" "api.monid.ai" "projektor-api.totto2727.dev" "fatedb-api.totto2727.dev" "nix-cache-api.totto2727.dev" "git-sign-api.totto2727.dev"})'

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

test('declares eight protected Forward HTTP policies routing each service to its dedicated Worker ID', () => {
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
      traffic: 'http.request.host == "fatedb-api.totto2727.dev"',
      workerId: mockFatedbWorkerId,
    },
    {
      name: 'iac-prod-gateway-auth-proxy-cloudflare-browser-forward',
      description: 'Forward Cloudflare Browser Run API traffic to the auth-proxy-cloudflare-browser Worker.',
      precedence: 130,
      traffic: 'http.request.host == "browser-api.totto2727.dev"',
      workerId: mockCloudflareBrowserWorkerId,
    },
    {
      name: 'iac-prod-gateway-auth-proxy-context7-forward',
      description: 'Forward Context7 traffic to the auth-proxy-context7 Worker.',
      precedence: 140,
      traffic: 'http.request.host in {"context7.com" "mcp.context7.com"}',
      workerId: mockContext7WorkerId,
    },
    {
      name: 'iac-prod-gateway-auth-proxy-monid-forward',
      description: 'Forward Monid API traffic to the auth-proxy-monid Worker.',
      precedence: 150,
      traffic: 'http.request.host == "api.monid.ai"',
      workerId: mockMonidWorkerId,
    },
    {
      name: 'iac-prod-gateway-auth-proxy-projektor-forward',
      description: 'Forward Projektor API traffic to the auth-proxy-projektor Worker.',
      precedence: 160,
      traffic: 'http.request.host == "projektor-api.totto2727.dev"',
      workerId: mockProjektorWorkerId,
    },
    {
      name: 'iac-prod-gateway-auth-proxy-nix-cache-forward',
      description: 'Forward Nix Cache API traffic to the auth-proxy-nix-cache Worker.',
      precedence: 170,
      traffic: 'http.request.host == "nix-cache-api.totto2727.dev"',
      workerId: mockNixCacheWorkerId,
    },
    {
      name: 'iac-prod-gateway-auth-proxy-git-sign-forward',
      description: 'Forward Git Sign API traffic to the auth-proxy-git-sign Worker.',
      precedence: 180,
      traffic: 'http.request.host == "git-sign-api.totto2727.dev"',
      workerId: mockGitSignWorkerId,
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
          identity: expectedServiceTokenIdentity,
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
    expect(policy?.inputs.traffic).not.toContain('http.conn.hostname')
    expect(options.get(expected.name)).toEqual(expect.objectContaining({ protect: true }))
  }

  expect(resources.find(({ name }) => name === 'iac-prod-gateway-auth-proxy-forward')).toBeUndefined()
})

test('resolveWorkerId rejects missing, duplicate, empty-ID, or truncated Worker results', () => {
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
  expect(() => resolveWorkerId([{ id: '', name: 'auth-proxy-github' }], 'auth-proxy-github')).toThrow(/nonempty ID/)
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
