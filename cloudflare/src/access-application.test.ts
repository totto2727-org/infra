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
let nixCacheCiReadServiceTokenSecretOutput: pulumi.Output<string>
let nixCacheCiServiceTokenSecretOutput: pulumi.Output<string>
let warpAiBotServiceTokenSecretOutput: pulumi.Output<string>
let warpBotMeshServiceTokenSecretOutput: pulumi.Output<string>
let outputs: {
  cloudflareOsAccessAudience: string
  cloudflareOsAccessDomain: string
  fatedbAccessAudience: string
  fatedbAccessDomain: string
  nixCacheCiAccessAudience: string
  nixCacheCiAccessDomain: string
  nixCacheCiReadAccessAudience: string
  nixCacheCiReadAccessDomain: string
  nixCacheCiReadServiceTokenClientId: string
  nixCacheCiReadServiceTokenClientSecret: string
  nixCacheCiServiceTokenClientId: string
  nixCacheCiServiceTokenClientSecret: string
  projektorAccessAudience: string
  projektorAccessDomain: string
  warpAiBotServiceTokenClientId: string
  warpAiBotServiceTokenClientSecret: string
  warpBotMeshServiceTokenClientId: string
  warpBotMeshServiceTokenClientSecret: string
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
            { id: '66666666666666666666666666666666', name: 'auth-proxy-nix-cache' },
            { id: '77777777777777777777777777777777', name: 'auth-proxy-git-sign' },
          ],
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
    nixCacheCiReadServiceTokenSecretOutput = stack.nixCacheCiReadServiceTokenClientSecret
    nixCacheCiServiceTokenSecretOutput = stack.nixCacheCiServiceTokenClientSecret
    warpAiBotServiceTokenSecretOutput = stack.warpAiBotServiceTokenClientSecret
    warpBotMeshServiceTokenSecretOutput = stack.warpBotMeshServiceTokenClientSecret
    const { promise, resolve } = Promise.withResolvers<typeof outputs>()
    pulumi
      .output({
        cloudflareOsAccessAudience: stack.cloudflareOsAccessAudience,
        cloudflareOsAccessDomain: stack.cloudflareOsAccessDomain,
        fatedbAccessAudience: stack.fatedbAccessAudience,
        fatedbAccessDomain: stack.fatedbAccessDomain,
        nixCacheCiAccessAudience: stack.nixCacheCiAccessAudience,
        nixCacheCiAccessDomain: stack.nixCacheCiAccessDomain,
        nixCacheCiReadAccessAudience: stack.nixCacheCiReadAccessAudience,
        nixCacheCiReadAccessDomain: stack.nixCacheCiReadAccessDomain,
        nixCacheCiReadServiceTokenClientId: stack.nixCacheCiReadServiceTokenClientId,
        nixCacheCiReadServiceTokenClientSecret: stack.nixCacheCiReadServiceTokenClientSecret,
        nixCacheCiServiceTokenClientId: stack.nixCacheCiServiceTokenClientId,
        nixCacheCiServiceTokenClientSecret: stack.nixCacheCiServiceTokenClientSecret,
        projektorAccessAudience: stack.projektorAccessAudience,
        projektorAccessDomain: stack.projektorAccessDomain,
        warpAiBotServiceTokenClientId: stack.warpAiBotServiceTokenClientId,
        warpAiBotServiceTokenClientSecret: stack.warpAiBotServiceTokenClientSecret,
        warpBotMeshServiceTokenClientId: stack.warpBotMeshServiceTokenClientId,
        warpBotMeshServiceTokenClientSecret: stack.warpBotMeshServiceTokenClientSecret,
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

    for (const { name, domain, additionalDestinations, policies } of [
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
        policies: [{ id: 'id-iac-prod-must-authenticate-with-passkeys', precedence: 1 }],
      },
    ]) {
      expect(applications.find((application) => application.name === `iac-prod-${name}`)).toMatchObject({
        inputs: {
          accountId: 'test-account',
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

  test('removes SAML and retired OpenConnector resources and keeps only passkey, Nix Cache CI, and WARP enrollment policies', () => {
    expect(resources.filter((resource) => resource.name.includes('saml'))).toEqual([])
    expect(resources.find((resource) => resource.name === 'iac-prod-open-connector')).toBeUndefined()
    expect(
      resources.find((resource) => resource.name === 'iac-prod-fatedb-open-connector-service-token'),
    ).toBeUndefined()
    expect(
      resources.find((resource) => resource.name === 'iac-prod-allow-fatedb-open-connector-service-token'),
    ).toBeUndefined()
    expect(resources.filter((resource) => resource.type === policyType)).toHaveLength(5)
    expect(resources.filter((resource) => resource.type === groupType)).toHaveLength(1)
    expect(resources.filter((resource) => resource.type === serviceTokenType)).toHaveLength(4)
  })

  test('provisions a protected service-token-only Access application for nix-cache-ci isolated from WARP and other apps', () => {
    const serviceToken = resources.find((resource) => resource.name === 'iac-prod-nix-cache-ci-service-token')
    expect(serviceToken?.type).toBe(serviceTokenType)
    expect(serviceToken?.inputs).toEqual({
      accountId: 'test-account',
      duration: 'forever',
      name: 'iac-prod-nix-cache-ci',
    })
    expect(resourceOptions.get('iac-prod-nix-cache-ci-service-token')?.protect).toBe(true)

    const policy = resources.find((resource) => resource.name === 'iac-prod-allow-nix-cache-ci-service-token')
    expect(policy?.type).toBe(policyType)
    expect(policy?.inputs).toEqual({
      accountId: 'test-account',
      decision: 'non_identity',
      includes: [{ serviceToken: { tokenId: 'id-iac-prod-nix-cache-ci-service-token' } }],
      name: 'iac-prod-allow-nix-cache-ci-service-token',
    })
    expect(resourceOptions.get('iac-prod-allow-nix-cache-ci-service-token')?.protect).toBe(true)

    const nixCacheCiApp = resources.find((resource) => resource.name === 'iac-prod-nix-cache-ci')
    expect(nixCacheCiApp?.type).toBe(applicationType)
    expect(nixCacheCiApp?.inputs).toMatchObject({
      accountId: 'test-account',
      allowedIdps: [],
      appLauncherVisible: false,
      autoRedirectToIdentity: false,
      destinations: [{ type: 'public', uri: 'nix-cache-ci.totto2727.dev' }],
      domain: 'nix-cache-ci.totto2727.dev',
      name: 'iac-prod-nix-cache-ci',
      policies: [{ id: 'id-iac-prod-allow-nix-cache-ci-service-token', precedence: 1 }],
      sessionDuration: '24h',
      type: 'self_hosted',
    })
    expect(resourceOptions.get('iac-prod-nix-cache-ci')?.protect).toBe(true)

    // Ensure the nix-cache-ci policy is attached ONLY to iac-prod-nix-cache-ci and never to WARP or other apps.
    const appsUsingNixCachePolicy = resources
      .filter((resource) => resource.type === applicationType)
      .filter((application) => {
        const policies = application.inputs.policies as { id: string }[] | undefined
        return policies?.some((item) => item.id === 'id-iac-prod-allow-nix-cache-ci-service-token') ?? false
      })
      .map((application) => application.name)
    expect(appsUsingNixCachePolicy).toEqual(['iac-prod-nix-cache-ci'])
  })

  test('provisions a protected service-token-only Access application for nix-cache-ci-read isolated from nix-cache-ci, WARP, and other apps', () => {
    const serviceToken = resources.find((resource) => resource.name === 'iac-prod-nix-cache-ci-read-service-token')
    expect(serviceToken?.type).toBe(serviceTokenType)
    expect(serviceToken?.inputs).toEqual({
      accountId: 'test-account',
      duration: 'forever',
      name: 'iac-prod-nix-cache-ci-read',
    })
    expect(resourceOptions.get('iac-prod-nix-cache-ci-read-service-token')?.protect).toBe(true)

    const policy = resources.find((resource) => resource.name === 'iac-prod-allow-nix-cache-ci-read-service-token')
    expect(policy?.type).toBe(policyType)
    expect(policy?.inputs).toEqual({
      accountId: 'test-account',
      decision: 'non_identity',
      includes: [{ serviceToken: { tokenId: 'id-iac-prod-nix-cache-ci-read-service-token' } }],
      name: 'iac-prod-allow-nix-cache-ci-read-service-token',
    })
    expect(resourceOptions.get('iac-prod-allow-nix-cache-ci-read-service-token')?.protect).toBe(true)

    const nixCacheCiReadApp = resources.find((resource) => resource.name === 'iac-prod-nix-cache-ci-read')
    expect(nixCacheCiReadApp?.type).toBe(applicationType)
    expect(nixCacheCiReadApp?.inputs).toMatchObject({
      accountId: 'test-account',
      allowedIdps: [],
      appLauncherVisible: false,
      autoRedirectToIdentity: false,
      destinations: [{ type: 'public', uri: 'nix-cache-ci-read.totto2727.dev' }],
      domain: 'nix-cache-ci-read.totto2727.dev',
      name: 'iac-prod-nix-cache-ci-read',
      policies: [{ id: 'id-iac-prod-allow-nix-cache-ci-read-service-token', precedence: 1 }],
      sessionDuration: '24h',
      type: 'self_hosted',
    })
    expect(resourceOptions.get('iac-prod-nix-cache-ci-read')?.protect).toBe(true)

    // Ensure the nix-cache-ci-read policy is attached ONLY to iac-prod-nix-cache-ci-read and never to nix-cache-ci, WARP, or other apps.
    const appsUsingNixCacheReadPolicy = resources
      .filter((resource) => resource.type === applicationType)
      .filter((application) => {
        const policies = application.inputs.policies as { id: string }[] | undefined
        return policies?.some((item) => item.id === 'id-iac-prod-allow-nix-cache-ci-read-service-token') ?? false
      })
      .map((application) => application.name)
    expect(appsUsingNixCacheReadPolicy).toEqual(['iac-prod-nix-cache-ci-read'])
  })

  test('provisions protected WARP AI bot and bot Mesh service tokens and imports the WARP enrollment app with Passkeys + Service Auth policies', () => {
    const aiBotToken = resources.find((resource) => resource.name === 'iac-prod-warp-ai-bot-service-token')
    expect(aiBotToken?.type).toBe(serviceTokenType)
    expect(aiBotToken?.inputs).toEqual({
      accountId: 'test-account',
      duration: 'forever',
      name: 'iac-prod-warp-ai-bot',
    })
    expect(resourceOptions.get('iac-prod-warp-ai-bot-service-token')?.protect).toBe(true)

    const botMeshToken = resources.find((resource) => resource.name === 'iac-prod-warp-bot-mesh-service-token')
    expect(botMeshToken?.type).toBe(serviceTokenType)
    expect(botMeshToken?.inputs).toEqual({
      accountId: 'test-account',
      duration: 'forever',
      name: 'iac-prod-warp-bot-mesh',
    })
    expect(resourceOptions.get('iac-prod-warp-bot-mesh-service-token')?.protect).toBe(true)

    expect(resources.find((resource) => resource.name === 'iac-prod-allow-warp-enrollment-emails')).toBeUndefined()

    const aiBotPolicy = resources.find((resource) => resource.name === 'iac-prod-allow-warp-ai-bot-service-token')
    expect(aiBotPolicy?.inputs).toEqual({
      accountId: 'test-account',
      decision: 'non_identity',
      includes: [{ serviceToken: { tokenId: 'id-iac-prod-warp-ai-bot-service-token' } }],
      name: 'iac-prod-allow-warp-ai-bot-service-token',
    })
    expect(resourceOptions.get('iac-prod-allow-warp-ai-bot-service-token')?.protect).toBe(true)

    const botMeshPolicy = resources.find((resource) => resource.name === 'iac-prod-allow-warp-bot-mesh-service-token')
    expect(botMeshPolicy?.inputs).toEqual({
      accountId: 'test-account',
      decision: 'non_identity',
      includes: [{ serviceToken: { tokenId: 'id-iac-prod-warp-bot-mesh-service-token' } }],
      name: 'iac-prod-allow-warp-bot-mesh-service-token',
    })
    expect(resourceOptions.get('iac-prod-allow-warp-bot-mesh-service-token')?.protect).toBe(true)

    const warpApp = resources.find((resource) => resource.name === 'iac-prod-warp-device-enrollment')
    expect(warpApp?.inputs).toEqual({
      accountId: 'test-account',
      allowedIdps: ['id-iac-prod-passkeys-identity-provider'],
      autoRedirectToIdentity: false,
      name: 'Warp Login App',
      policies: [
        { id: 'id-iac-prod-must-authenticate-with-passkeys', precedence: 1 },
        { id: 'id-iac-prod-allow-warp-ai-bot-service-token', precedence: 2 },
        { id: 'id-iac-prod-allow-warp-bot-mesh-service-token', precedence: 3 },
      ],
      sessionDuration: '24h',
      type: 'warp',
    })
    expect(resourceOptions.get('iac-prod-warp-device-enrollment')).toEqual(
      expect.objectContaining({ import: 'accounts/test-account/deee2e7b-299f-4e83-9a4f-3658b7730d2b', protect: true }),
    )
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

  test('exports distinct provider audiences and service token credentials with secret protection', async () => {
    expect(outputs).toEqual({
      cloudflareOsAccessAudience: 'aud-iac-prod-cloudflare-os',
      cloudflareOsAccessDomain: 'cloudflare.totto2727.dev',
      fatedbAccessAudience: 'aud-iac-prod-fatedb',
      fatedbAccessDomain: 'fatedb.totto2727.dev',
      nixCacheCiAccessAudience: 'aud-iac-prod-nix-cache-ci',
      nixCacheCiAccessDomain: 'nix-cache-ci.totto2727.dev',
      nixCacheCiReadAccessAudience: 'aud-iac-prod-nix-cache-ci-read',
      nixCacheCiReadAccessDomain: 'nix-cache-ci-read.totto2727.dev',
      nixCacheCiReadServiceTokenClientId: 'client-id-iac-prod-nix-cache-ci-read-service-token',
      nixCacheCiReadServiceTokenClientSecret: 'client-secret-iac-prod-nix-cache-ci-read-service-token',
      nixCacheCiServiceTokenClientId: 'client-id-iac-prod-nix-cache-ci-service-token',
      nixCacheCiServiceTokenClientSecret: 'client-secret-iac-prod-nix-cache-ci-service-token',
      projektorAccessAudience: 'aud-iac-prod-projektor',
      projektorAccessDomain: 'projektor.totto2727.dev',
      warpAiBotServiceTokenClientId: 'client-id-iac-prod-warp-ai-bot-service-token',
      warpAiBotServiceTokenClientSecret: 'client-secret-iac-prod-warp-ai-bot-service-token',
      warpBotMeshServiceTokenClientId: 'client-id-iac-prod-warp-bot-mesh-service-token',
      warpBotMeshServiceTokenClientSecret: 'client-secret-iac-prod-warp-bot-mesh-service-token',
    })
    expect(await pulumi.isSecret(nixCacheCiReadServiceTokenSecretOutput)).toBe(true)
    expect(await pulumi.isSecret(nixCacheCiServiceTokenSecretOutput)).toBe(true)
    expect(await pulumi.isSecret(warpAiBotServiceTokenSecretOutput)).toBe(true)
    expect(await pulumi.isSecret(warpBotMeshServiceTokenSecretOutput)).toBe(true)
  })
})
