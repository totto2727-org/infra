import * as pulumi from '@pulumi/pulumi'
import { afterAll, beforeAll, expect, test, vi } from 'vite-plus/test'

const mockGithubWorkerId = '0123456789abcdef0123456789abcdef'
const mockFatedbWorkerId = '11111111111111111111111111111111'
const mockCloudflareBrowserWorkerId = '22222222222222222222222222222222'
const mockContext7WorkerId = '33333333333333333333333333333333'
const mockMonidWorkerId = '44444444444444444444444444444444'
const mockProjektorWorkerId = '55555555555555555555555555555555'
const resources: pulumi.runtime.MockResourceArgs[] = []
const options = new Map<string, pulumi.CustomResourceOptions>()
const lookupCalls: pulumi.runtime.MockCallArgs[] = []
let resolvedWorkerIds: {
  cloudflareBrowser: string | undefined
  context7: string | undefined
  fatedb: string | undefined
  github: string | undefined
  monid: string | undefined
  projektor: string | undefined
} = {
  cloudflareBrowser: undefined,
  context7: undefined,
  fatedb: undefined,
  github: undefined,
  monid: undefined,
  projektor: undefined,
}
let resolveWorkerId: typeof import('./zero-trust-gateway-auth-proxy.ts').resolveWorkerId

const mockHostMacSerialNumber = 'TEST-HOST-MAC-SERIAL'
const mockHostMacSerialListId = 'id-iac-prod-host-mac-serial-list'
const expectedHostMacIdentity = `device.os.type == "mac" or device.serial_number in $${mockHostMacSerialListId}`
const expectedGuestIdentity = `device.os.type == "linux" and not (device.serial_number in $${mockHostMacSerialListId})`

beforeAll(async () => {
  vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'test-account')
  pulumi.runtime.setAllConfig({ 'zeroTrust:hostMacSerialNumber': mockHostMacSerialNumber }, [
    'zeroTrust:hostMacSerialNumber',
  ])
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
      new Promise<void>((resolve) => module.hostMacSerialList.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyHostMacDoNotInspectPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyDoNotInspectPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyGithubForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyFatedbForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyCloudflareBrowserForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyContext7ForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyMonidForwardPolicy.urn.apply(() => resolve())),
      new Promise<void>((resolve) => module.gatewayAuthProxyProjektorForwardPolicy.urn.apply(() => resolve())),
    ])
    return {}
  })
})

afterAll(() => {
  pulumi.runtime.setAllConfig({})
  vi.unstubAllEnvs()
})

test('looks up all six auth-proxy immutable Worker IDs via a single getWorkers call', () => {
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
    monid: mockMonidWorkerId,
    projektor: mockProjektorWorkerId,
  })
  for (const id of Object.values(resolvedWorkerIds)) {
    expect(id).toMatch(/^[0-9a-f]{32}$/)
  }
})

test('declares a protected SERIAL list and host-Mac Do Not Inspect policy from encrypted config', () => {
  const serialList = resources.find(({ name }) => name === 'iac-prod-host-mac-serial-list')
  expect(serialList).toEqual(
    expect.objectContaining({
      custom: true,
      name: 'iac-prod-host-mac-serial-list',
      type: 'cloudflare:index/zeroTrustList:ZeroTrustList',
      inputs: {
        accountId: 'test-account',
        name: 'iac-prod-host-mac-serial-list',
        description: 'Hardware serial numbers of host Macs excluded from auth-proxy Gateway inspection and forwarding.',
        type: 'SERIAL',
        items: expect.objectContaining({
          '4dabf18193072939515e22adb298388d': '1b47061264138c4ac30d75fd1eb44270',
          value: [{ value: mockHostMacSerialNumber, description: 'Host Mac' }],
        }),
      },
    }),
  )
  expect(options.get('iac-prod-host-mac-serial-list')).toEqual(expect.objectContaining({ protect: true }))

  const hostMacPolicy = resources.find(({ name }) => name === 'iac-prod-gateway-auth-proxy-host-mac-do-not-inspect')
  expect(hostMacPolicy).toEqual(
    expect.objectContaining({
      custom: true,
      name: 'iac-prod-gateway-auth-proxy-host-mac-do-not-inspect',
      type: 'cloudflare:index/zeroTrustGatewayPolicy:ZeroTrustGatewayPolicy',
      inputs: {
        accountId: 'test-account',
        name: 'iac-prod-gateway-auth-proxy-host-mac-do-not-inspect',
        description: 'Skip TLS decryption for the host Mac across all HTTP traffic.',
        action: 'off',
        enabled: true,
        filters: ['http'],
        identity: expectedHostMacIdentity,
        precedence: 5,
      },
    }),
  )
  expect(hostMacPolicy?.inputs).not.toHaveProperty('traffic')
  expect(options.get('iac-prod-gateway-auth-proxy-host-mac-do-not-inspect')).toEqual(
    expect.objectContaining({ protect: true }),
  )
})

test('declares a Do Not Inspect policy with pre-decryption http.conn.hostname negation covering all nine target hosts', () => {
  const doNotInspectPolicy = resources.find(({ name }) => name === 'iac-prod-gateway-auth-proxy-do-not-inspect')
  const expectedDoNotInspectTraffic =
    'not (http.conn.hostname in {"github.com" "api.github.com" "uploads.github.com" "browser-api.totto2727.dev" "context7.com" "mcp.context7.com" "api.monid.ai" "projektor-api.totto2727.dev" "fatedb-api.totto2727.dev"})'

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

test('declares six protected Forward HTTP policies routing each service to its dedicated Worker ID', () => {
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
      traffic: 'http.request.host in {"api.monid.ai"}',
      workerId: mockMonidWorkerId,
    },
    {
      name: 'iac-prod-gateway-auth-proxy-projektor-forward',
      description: 'Forward Projektor API traffic to the auth-proxy-projektor Worker.',
      precedence: 160,
      traffic: 'http.request.host in {"projektor-api.totto2727.dev"}',
      workerId: mockProjektorWorkerId,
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
          identity: expectedGuestIdentity,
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
