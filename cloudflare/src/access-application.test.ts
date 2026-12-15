import * as pulumi from '@pulumi/pulumi'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vite-plus/test'

const applicationType = 'cloudflare:index/zeroTrustAccessApplication:ZeroTrustAccessApplication'
const policyType = 'cloudflare:index/zeroTrustAccessPolicy:ZeroTrustAccessPolicy'
const serviceTokenType = 'cloudflare:index/zeroTrustAccessServiceToken:ZeroTrustAccessServiceToken'
const tagType = 'cloudflare:index/zeroTrustAccessTag:ZeroTrustAccessTag'
const identityProviderType = 'cloudflare:index/zeroTrustAccessIdentityProvider:ZeroTrustAccessIdentityProvider'
const groupType = 'cloudflare:index/zeroTrustAccessGroup:ZeroTrustAccessGroup'
const resources: pulumi.runtime.MockResourceArgs[] = []
const resourceOptions = new Map<string, pulumi.CustomResourceOptions>()
let fatedbServiceTokenSecretOutput: pulumi.Output<string>
let warpAiBotServiceTokenSecretOutput: pulumi.Output<string>
let yachi8000OracleTunnelTokenOutput: pulumi.Output<string>
let outputs: {
  cloudflareOsAccessAudience: string
  cloudflareOsAccessDomain: string
  fatedbAccessAudience: string
  fatedbAccessDomain: string
  fatedbOpenConnectorServiceTokenClientId: string
  fatedbOpenConnectorServiceTokenClientSecret: string
  openConnectorAccessAudience: string
  openConnectorAccessDomain: string
  projektorAccessAudience: string
  projektorAccessDomain: string
  warpAiBotServiceTokenClientId: string
  warpAiBotServiceTokenClientSecret: string
  yachi8000OrcaAccessAudience: string
  yachi8000OrcaAccessDomain: string
  yachi8000OracleTunnelId: string
  yachi8000OracleTunnelToken: string
}

const mocks: pulumi.runtime.Mocks = {
  call: (args) => {
    switch (args.token) {
      case 'cloudflare:index/getAccountRoles:getAccountRoles':
        return { results: [{ name: 'Super Administrator - All Privileges', id: 'access-test-role' }] }
      case 'cloudflare:index/getAccountPermissionGroups:getAccountPermissionGroups':
        return { results: [{ name: 'Super Administrator - All Privileges', id: 'access-test-permission-group' }] }
      case 'cloudflare:index/getResourceGroups:getResourceGroups':
        return { results: [{ name: 'com.cloudflare.api.account.test-account', id: 'access-test-resource-group' }] }
      case 'cloudflare:index/getWorkers:getWorkers':
        return {
          results: [
            { id: '0123456789abcdef0123456789abcdef', name: 'auth-proxy-github' },
            { id: '11111111111111111111111111111111', name: 'auth-proxy-fatedb' },
            { id: '22222222222222222222222222222222', name: 'auth-proxy-cloudflare-browser' },
            { id: '33333333333333333333333333333333', name: 'auth-proxy-context7' },
            { id: '44444444444444444444444444444444', name: 'auth-proxy-monid' },
            { id: '55555555555555555555555555555555', name: 'auth-proxy-projektor' },
          ],
        }
      case 'cloudflare:index/getZeroTrustTunnelCloudflaredToken:getZeroTrustTunnelCloudflaredToken':
        return {
          accountId: args.inputs.accountId,
          tunnelId: args.inputs.tunnelId,
          token: `tunnel-token-${String(args.inputs.tunnelId)}`,
        }
      default:
        throw new Error(`Unexpected provider invocation: ${args.token}`)
    }
  },
  newResource: (args) => {
    resources.push(args)
    return {
      id: `id-${args.name}`,
      // oxlint-disable-next-line typescript/no-unsafe-assignment -- Pulumi declares provider mock inputs as any and expects them echoed as state.
      state:
        args.type === applicationType
          ? { ...args.inputs, aud: `aud-${args.name}` }
          : args.type === serviceTokenType
            ? { ...args.inputs, clientId: `client-id-${args.name}`, clientSecret: `client-secret-${args.name}` }
            : args.inputs,
    }
  },
}

beforeAll(async () => {
  vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'test-account')
  pulumi.runtime.setAllConfig({})
  await pulumi.runtime.setMocks(mocks, 'cloudflare', 'production')

  await pulumi.runtime.runInPulumiStack(async () => {
    pulumi.runtime.registerStackTransformation((args) => {
      if (
        args.type === applicationType ||
        args.type === policyType ||
        args.type === serviceTokenType ||
        args.type === tagType
      ) {
        resourceOptions.set(args.name, args.opts)
      }
      return { props: args.props, opts: args.opts }
    })
    const stack = await import('../index.ts')
    fatedbServiceTokenSecretOutput = stack.fatedbOpenConnectorServiceTokenClientSecret
    warpAiBotServiceTokenSecretOutput = stack.warpAiBotServiceTokenClientSecret
    yachi8000OracleTunnelTokenOutput = stack.yachi8000OracleTunnelToken
    const { promise, resolve } = Promise.withResolvers<typeof outputs>()
    pulumi
      .output({
        cloudflareOsAccessAudience: stack.cloudflareOsAccessAudience,
        cloudflareOsAccessDomain: stack.cloudflareOsAccessDomain,
        fatedbAccessAudience: stack.fatedbAccessAudience,
        fatedbAccessDomain: stack.fatedbAccessDomain,
        fatedbOpenConnectorServiceTokenClientId: stack.fatedbOpenConnectorServiceTokenClientId,
        fatedbOpenConnectorServiceTokenClientSecret: stack.fatedbOpenConnectorServiceTokenClientSecret,
        openConnectorAccessAudience: stack.openConnectorAccessAudience,
        openConnectorAccessDomain: stack.openConnectorAccessDomain,
        projektorAccessAudience: stack.projektorAccessAudience,
        projektorAccessDomain: stack.projektorAccessDomain,
        warpAiBotServiceTokenClientId: stack.warpAiBotServiceTokenClientId,
        warpAiBotServiceTokenClientSecret: stack.warpAiBotServiceTokenClientSecret,
        yachi8000OrcaAccessAudience: stack.yachi8000OrcaAccessAudience,
        yachi8000OrcaAccessDomain: stack.yachi8000OrcaAccessDomain,
        yachi8000OracleTunnelId: stack.yachi8000OracleTunnelId,
        yachi8000OracleTunnelToken: stack.yachi8000OracleTunnelToken,
      })
      .apply((value) => {
        resolve(value)
      })
    outputs = await promise
    return {}
  })
})

afterAll(() => {
  pulumi.runtime.setAllConfig({})
  vi.unstubAllEnvs()
})

describe('Deployment Access applications', () => {
  test('protects the Web hosts and only the OAuth consent paths on the API hosts', () => {
    const applications = resources.filter((resource) => resource.type === applicationType)

    for (const { name, domain, additionalDestinations, allowAuthenticateViaWarp, policies } of [
      {
        name: 'projektor',
        domain: 'projektor.totto2727.dev',
        additionalDestinations: ['projektor-api.totto2727.dev/oauth/authorize'],
        policies: [{ id: 'id-iac-prod-must-authenticate-with-passkeys', precedence: 1 }],
      },
      {
        name: 'cloudflare-os',
        domain: 'cloudflare.totto2727.dev',
        additionalDestinations: [],
        policies: [{ id: 'id-iac-prod-must-authenticate-with-passkeys', precedence: 1 }],
      },
      {
        name: 'fatedb',
        domain: 'fatedb.totto2727.dev',
        additionalDestinations: [],
        policies: [
          { id: 'id-iac-prod-must-authenticate-with-passkeys', precedence: 1 },
          { id: 'id-iac-prod-allow-fatedb-open-connector-service-token', precedence: 2 },
        ],
      },
      {
        name: 'open-connector',
        domain: 'open-connector.totto2727.dev',
        additionalDestinations: ['open-connector-api.totto2727.dev/oauth/mcp/authorize'],
        policies: [{ id: 'id-iac-prod-must-authenticate-with-passkeys', precedence: 1 }],
      },
      {
        name: 'yachi8000-orca',
        domain: 'yachi8000-orca.totto2727.dev',
        additionalDestinations: [],
        allowAuthenticateViaWarp: true,
        policies: [
          { id: 'id-iac-prod-must-authenticate-with-passkeys', precedence: 1 },
          { id: 'id-iac-prod-allow-warp-ai-bot-service-token', precedence: 2 },
        ],
      },
    ]) {
      expect(applications.find((application) => application.name === `iac-prod-${name}`)).toMatchObject({
        inputs: {
          accountId: 'test-account',
          ...(allowAuthenticateViaWarp ? { allowAuthenticateViaWarp } : {}),
          allowedIdps: ['id-iac-prod-passkeys-identity-provider'],
          appLauncherVisible: true,
          autoRedirectToIdentity: false,
          destinations: [domain, ...additionalDestinations].map((uri) => ({ type: 'public', uri })),
          domain,
          name: `iac-prod-${name}`,
          policies,
          sessionDuration: '24h',
          type: 'self_hosted',
        },
      })
    }
  })

  test('removes SAML resources and keeps only passkey, FateDB, and WARP enrollment policies', () => {
    expect(resources.filter((resource) => resource.name.includes('saml'))).toEqual([])
    expect(resources.filter((resource) => resource.type === policyType)).toHaveLength(3)
    expect(resources.filter((resource) => resource.type === groupType)).toHaveLength(1)
    expect(resources.filter((resource) => resource.type === serviceTokenType)).toHaveLength(2)
  })

  test('provisions a protected WARP AI bot service token and imports the WARP enrollment app with Passkeys + Service Auth policies', () => {
    const serviceToken = resources.find((resource) => resource.name === 'iac-prod-warp-ai-bot-service-token')
    expect(serviceToken?.type).toBe(serviceTokenType)
    expect(serviceToken?.inputs).toEqual({
      accountId: 'test-account',
      duration: '8760h',
      name: 'iac-prod-warp-ai-bot',
    })
    expect(resourceOptions.get('iac-prod-warp-ai-bot-service-token')?.protect).toBe(true)

    expect(resources.find((resource) => resource.name === 'iac-prod-allow-warp-enrollment-emails')).toBeUndefined()

    const botPolicy = resources.find((resource) => resource.name === 'iac-prod-allow-warp-ai-bot-service-token')
    expect(botPolicy?.inputs).toEqual({
      accountId: 'test-account',
      decision: 'non_identity',
      includes: [{ serviceToken: { tokenId: 'id-iac-prod-warp-ai-bot-service-token' } }],
      name: 'iac-prod-allow-warp-ai-bot-service-token',
    })
    expect(resourceOptions.get('iac-prod-allow-warp-ai-bot-service-token')?.protect).toBe(true)

    const warpApp = resources.find((resource) => resource.name === 'iac-prod-warp-device-enrollment')
    expect(warpApp?.inputs).toEqual({
      accountId: 'test-account',
      allowedIdps: ['id-iac-prod-passkeys-identity-provider'],
      autoRedirectToIdentity: false,
      name: 'Warp Login App',
      policies: [
        { id: 'id-iac-prod-must-authenticate-with-passkeys', precedence: 1 },
        { id: 'id-iac-prod-allow-warp-ai-bot-service-token', precedence: 2 },
      ],
      sessionDuration: '24h',
      type: 'warp',
    })
    expect(resourceOptions.get('iac-prod-warp-device-enrollment')).toEqual(
      expect.objectContaining({ import: 'accounts/test-account/deee2e7b-299f-4e83-9a4f-3658b7730d2b', protect: true }),
    )
  })

  test('provisions a protected service token and non_identity policy for FateDB OpenConnector', () => {
    const serviceToken = resources.find((resource) => resource.name === 'iac-prod-fatedb-open-connector-service-token')
    expect(serviceToken?.type).toBe(serviceTokenType)
    expect(serviceToken?.inputs).toEqual({
      accountId: 'test-account',
      duration: '8760h',
      name: 'iac-prod-fatedb-open-connector',
    })
    expect(resourceOptions.get('iac-prod-fatedb-open-connector-service-token')?.protect).toBe(true)

    const policy = resources.find((resource) => resource.name === 'iac-prod-allow-fatedb-open-connector-service-token')
    expect(policy?.type).toBe(policyType)
    expect(policy?.inputs).toEqual({
      accountId: 'test-account',
      decision: 'non_identity',
      includes: [{ serviceToken: { tokenId: 'id-iac-prod-fatedb-open-connector-service-token' } }],
      name: 'iac-prod-allow-fatedb-open-connector-service-token',
    })
    expect(resourceOptions.get('iac-prod-allow-fatedb-open-connector-service-token')?.protect).toBe(true)
  })

  test('preserves the passkey provider alongside the existing account OTP provider', () => {
    const providers = resources.filter((resource) => resource.type === identityProviderType)
    expect(providers).toHaveLength(2)
    expect(providers.find((provider) => provider.name === 'iac-prod-passkeys-identity-provider')?.inputs).toEqual({
      accountId: 'test-account',
      config: { loginPageAutoPrompt: false },
      name: 'iac-prod-passkeys',
      type: 'passkeys',
    })
    expect(
      providers.find((provider) => provider.name === 'iac-prod-one-time-pin-identity-provider')?.inputs,
    ).toMatchObject({
      type: 'onetimepin',
    })
  })

  test('requires both an assigned email and the passkey login method', () => {
    const passkeyGroup = resources.find((resource) => resource.name === 'iac-prod-passkey-users-access-group')
    expect(passkeyGroup?.type).toBe(groupType)
    expect(passkeyGroup?.inputs).toEqual({
      accountId: 'test-account',
      includes: [
        { email: { email: 'kaihatu.totto2727@gmail.com' } },
        { email: { email: 'hayato.2000.0727@gmail.com' } },
      ],
      name: 'iac-prod-passkey-users',
      requires: [{ loginMethod: { id: 'id-iac-prod-passkeys-identity-provider' } }],
    })
    expect(resources.find((resource) => resource.name === 'iac-prod-must-authenticate-with-passkeys')?.inputs).toEqual({
      accountId: 'test-account',
      decision: 'allow',
      includes: [{ group: { id: 'id-iac-prod-passkey-users-access-group' } }],
      name: 'iac-prod-must-authenticate-with-passkeys',
      sessionDuration: '24h',
    })
  })

  test('creates ownership tags once and attaches them to all applications', () => {
    const tagNames = [
      'environment:production',
      'managed-by:pulumi',
      'pulumi-project:cloudflare',
      'pulumi-stack:production',
      'repository:totto2727-org/monorepo',
    ]
    const registeredTags = resources.filter((resource) => resource.type === tagType)
    expect(registeredTags).toHaveLength(tagNames.length)
    expect(registeredTags).toEqual(
      ['environment', 'managedBy', 'pulumiProject', 'pulumiStack', 'repository'].map((key, index) =>
        expect.objectContaining({
          name: `iac-prod-access-tag-${key}`,
          inputs: { accountId: 'test-account', name: tagNames[index] },
        }),
      ),
    )
    for (const resource of resources.filter(
      (resource) => resource.type === tagType || resource.type === applicationType,
    )) {
      expect(resourceOptions.get(resource.name)?.protect).toBe(true)
    }
    for (const application of resources.filter(
      (resource) => resource.type === applicationType && resource.inputs.type === 'self_hosted',
    )) {
      expect(application.inputs).toMatchObject({ tags: tagNames })
    }
  })

  test('exports distinct provider audiences and FateDB service token credentials with secret protection', async () => {
    expect(outputs).toEqual({
      cloudflareOsAccessAudience: 'aud-iac-prod-cloudflare-os',
      cloudflareOsAccessDomain: 'cloudflare.totto2727.dev',
      fatedbAccessAudience: 'aud-iac-prod-fatedb',
      fatedbAccessDomain: 'fatedb.totto2727.dev',
      fatedbOpenConnectorServiceTokenClientId: 'client-id-iac-prod-fatedb-open-connector-service-token',
      fatedbOpenConnectorServiceTokenClientSecret: 'client-secret-iac-prod-fatedb-open-connector-service-token',
      openConnectorAccessAudience: 'aud-iac-prod-open-connector',
      openConnectorAccessDomain: 'open-connector.totto2727.dev',
      projektorAccessAudience: 'aud-iac-prod-projektor',
      projektorAccessDomain: 'projektor.totto2727.dev',
      warpAiBotServiceTokenClientId: 'client-id-iac-prod-warp-ai-bot-service-token',
      warpAiBotServiceTokenClientSecret: 'client-secret-iac-prod-warp-ai-bot-service-token',
      yachi8000OrcaAccessAudience: 'aud-iac-prod-yachi8000-orca',
      yachi8000OrcaAccessDomain: 'yachi8000-orca.totto2727.dev',
      yachi8000OracleTunnelId: 'id-iac-prod-yachi8000-oracle-tunnel',
      yachi8000OracleTunnelToken: 'tunnel-token-id-iac-prod-yachi8000-oracle-tunnel',
    })
    expect(await pulumi.isSecret(fatedbServiceTokenSecretOutput)).toBe(true)
    expect(await pulumi.isSecret(warpAiBotServiceTokenSecretOutput)).toBe(true)
    expect(await pulumi.isSecret(yachi8000OracleTunnelTokenOutput)).toBe(true)
  })
})
