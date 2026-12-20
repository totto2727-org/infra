import * as pulumi from '@pulumi/pulumi'
import { afterAll, beforeAll, expect, test, vi } from 'vite-plus/test'

const resources: pulumi.runtime.MockResourceArgs[] = []
const options = new Map<string, pulumi.CustomResourceOptions>()

beforeAll(async () => {
  vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'test-account')
  await pulumi.runtime.setMocks(
    {
      call: (args) => {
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
    const settings = await import('./zero-trust-settings.ts')
    await Promise.all(
      Object.values(settings).map((resource) => new Promise<void>((resolve) => resource.urn.apply(() => resolve()))),
    )
    return {}
  })
})

afterAll(() => vi.unstubAllEnvs())

const expectedResources = [
  {
    name: 'zero-trust-organization',
    token: 'zeroTrustOrganization:ZeroTrustOrganization',
    id: 'test-account',
    inputs: {
      accountId: 'test-account',
      authDomain: 'totto2727.cloudflareaccess.com',
      name: 'totto2727.cloudflareaccess.com',
      loginDesign: {},
      isUiReadOnly: false,
      allowAuthenticateViaWarp: false,
      warpAuthNonBrowser401: false,
      denyUnmatchedRequests: false,
      denyUnmatchedRequestsExemptedZoneNames: [],
      strictServiceTokenAuth: false,
      serviceTokenInactivity: {
        enabled: false,
        action: 'disable',
        inactivityThresholdDays: 30,
      },
    },
  },
  {
    name: 'gateway-settings',
    token: 'zeroTrustGatewaySettings:ZeroTrustGatewaySettings',
    id: 'test-account',
    inputs: {
      accountId: 'test-account',
      settings: {
        tlsDecrypt: { enabled: true },
        extendedEmailMatching: { enabled: false },
        certificate: { id: 'aab62902-08c8-4a06-aee7-fea2b805c45c' },
      },
    },
  },
  {
    name: 'default-dns-location',
    token: 'zeroTrustDnsLocation:ZeroTrustDnsLocation',
    id: 'test-account/bc7353169b28418ea3b00c598069cce3',
    inputs: {
      accountId: 'test-account',
      name: 'Default Location',
      networks: [],
      clientDefault: true,
      ecsSupport: false,
      dnsDestinationIpsId: '0e4a32c6-6fb8-4858-9296-98f51631e8e6',
      maxTtl: { mode: 'inherit' },
    },
  },
  {
    name: 'default-device-profile',
    token: 'zeroTrustDeviceDefaultProfile:ZeroTrustDeviceDefaultProfile',
    id: 'test-account',
    inputs: {
      accountId: 'test-account',
      allowModeSwitch: false,
      allowUpdates: false,
      allowedToLeave: true,
      autoConnect: 0,
      captivePortal: 180,
      disableAutoFallback: false,
      serviceModeV2: { mode: 'warp' },
      supportUrl: '',
      switchLocked: false,
      includes: [
        {
          address: '100.96.0.0/12',
          description: 'Cloudflare Mesh (WARP-to-WARP) default virtual IP range',
        },
        {
          address: '100.80.2.0/24',
          description: 'Cloudflare Mesh AI bot device IPv4 subnet',
        },
      ],
      excludeOfficeIps: false,
      dnsSearchSuffixes: [],
      registerInterfaceIpWithDns: true,
      sccmVpnBoundarySupport: false,
      uninstallProtection: false,
      tunnelProtocol: 'masque',
    },
  },
  {
    name: 'default-device-local-domain-fallback',
    token: 'zeroTrustDeviceDefaultProfileLocalDomainFallback:ZeroTrustDeviceDefaultProfileLocalDomainFallback',
    id: 'test-account',
    inputs: {
      accountId: 'test-account',
      domains: [
        { suffix: 'home.arpa' },
        { suffix: 'intranet' },
        { suffix: 'internal' },
        { suffix: 'private' },
        { suffix: 'localdomain' },
        { suffix: 'domain' },
        { suffix: 'lan' },
        { suffix: 'home' },
        { suffix: 'host' },
        { suffix: 'corp' },
        { suffix: 'local' },
        { suffix: 'localhost' },
        { suffix: 'invalid' },
        { suffix: 'test' },
      ],
    },
  },
  {
    name: 'connectivity-settings',
    token: 'zeroTrustConnectivitySettings:ZeroTrustConnectivitySettings',
    id: 'test-account',
    inputs: { accountId: 'test-account', icmpProxyEnabled: false, offrampWarpEnabled: true },
  },
  {
    name: 'dlp-settings',
    token: 'zeroTrustDlpSettings:ZeroTrustDlpSettings',
    id: 'test-account',
    inputs: {
      accountId: 'test-account',
      aiContextAnalysis: false,
      ocr: false,
      payloadLogging: { maskingLevel: 'default' },
    },
  },
  {
    name: 'one-time-pin-identity-provider',
    token: 'zeroTrustAccessIdentityProvider:ZeroTrustAccessIdentityProvider',
    id: 'accounts/test-account/5b7f588f-66e8-434e-bb36-a69a837a61ed',
    inputs: {
      accountId: 'test-account',
      name: '',
      type: 'onetimepin',
      config: {},
    },
  },
]

for (const expected of expectedResources) {
  test(`imports and protects ${expected.name} with exact observed native inputs`, () => {
    const name = `iac-prod-${expected.name}`
    expect(resources.find((resource) => resource.name === name)).toEqual(
      expect.objectContaining({
        custom: true,
        id: expected.id,
        name,
        type: `cloudflare:index/${expected.token}`,
        inputs: expected.inputs,
      }),
    )
    expect(options.get(name)).toEqual(expect.objectContaining({ import: expected.id, protect: true }))
  })
}

test('registers only native shared settings, not managed catalogs or other-app resources', () => {
  const zeroTrustSettingsResources = resources.filter(
    (resource) => resource.type !== 'cloudflare:index/zeroTrustAccessServiceToken:ZeroTrustAccessServiceToken',
  )
  expect(zeroTrustSettingsResources).toHaveLength(expectedResources.length + 3)
  expect(resources.every((resource) => resource.type.startsWith('cloudflare:index/'))).toBe(true)
})

test('declares protected custom device profiles splitting Mesh-only guest OS and proxy-only AI bot roles by Service Token UUID', () => {
  const defaultProfile = resources.find((resource) => resource.name === 'iac-prod-default-device-profile')
  expect(defaultProfile?.inputs).not.toHaveProperty('excludes')

  expect(resources.find((resource) => resource.name === 'iac-prod-bot-mesh-device-profile')).toEqual(
    expect.objectContaining({
      custom: true,
      name: 'iac-prod-bot-mesh-device-profile',
      type: 'cloudflare:index/zeroTrustDeviceCustomProfile:ZeroTrustDeviceCustomProfile',
      inputs: {
        accountId: 'test-account',
        name: 'iac-prod-bot-mesh-device-profile',
        description:
          'Mesh-only WARP profile for guest host OS enrolled via warp-bot-mesh Service Token (100.80.2.0/24 Include-only, no Gateway HTTP inspection or auth-proxy).',
        enabled: true,
        precedence: 90,
        match: 'identity.service_token_uuid == "id-iac-prod-warp-bot-mesh-service-token"',
        allowModeSwitch: false,
        allowUpdates: false,
        allowedToLeave: true,
        autoConnect: 10,
        captivePortal: 180,
        disableAutoFallback: false,
        dnsSearchSuffixes: [],
        excludeOfficeIps: false,
        includes: [
          {
            address: '100.96.0.0/12',
            description: 'Cloudflare Mesh (WARP-to-WARP) default virtual IP range (return traffic for Human->Bot)',
          },
          {
            address: '100.80.2.0/24',
            description: 'Cloudflare Mesh AI bot device IPv4 subnet',
          },
        ],
        registerInterfaceIpWithDns: true,
        sccmVpnBoundarySupport: false,
        serviceModeV2: { mode: 'warp' },
        supportUrl: '',
        switchLocked: false,
        tunnelProtocol: 'masque',
        uninstallProtection: false,
      },
    }),
  )
  const botMeshProfile = resources.find((resource) => resource.name === 'iac-prod-bot-mesh-device-profile')
  expect(botMeshProfile?.inputs).not.toHaveProperty('excludes')
  expect(options.get('iac-prod-bot-mesh-device-profile')).toEqual(expect.objectContaining({ protect: true }))
  expect(options.get('iac-prod-bot-mesh-device-profile')).not.toHaveProperty('import')

  expect(resources.find((resource) => resource.name === 'iac-prod-ai-bot-device-profile')).toEqual(
    expect.objectContaining({
      custom: true,
      name: 'iac-prod-ai-bot-device-profile',
      type: 'cloudflare:index/zeroTrustDeviceCustomProfile:ZeroTrustDeviceCustomProfile',
      inputs: {
        accountId: 'test-account',
        name: 'iac-prod-ai-bot-device-profile',
        description:
          'Local proxy WARP profile for proxy-only AI bot unkernel instances enrolled via warp-ai-bot Service Token (auth-proxy only, no Mesh).',
        enabled: true,
        precedence: 100,
        match: 'identity.service_token_uuid == "id-iac-prod-warp-ai-bot-service-token"',
        allowModeSwitch: false,
        allowUpdates: false,
        allowedToLeave: true,
        autoConnect: 0,
        captivePortal: 180,
        disableAutoFallback: false,
        dnsSearchSuffixes: [],
        excludes: [
          { address: '10.0.0.0/8' },
          { address: '100.64.0.0/10' },
          { address: '169.254.0.0/16', description: 'DHCP Unspecified' },
          { address: '172.16.0.0/12' },
          { address: '192.0.0.0/24' },
          { address: '192.168.0.0/16' },
          { address: '224.0.0.0/24' },
          { address: '240.0.0.0/4' },
          { address: '255.255.255.255/32', description: 'DHCP Broadcast' },
          { address: 'fe80::/10', description: 'IPv6 Link Local' },
          { address: 'fd00::/8' },
          { address: 'ff01::/16' },
          { address: 'ff02::/16' },
          { address: 'ff03::/16' },
          { address: 'ff04::/16' },
          { address: 'ff05::/16' },
        ],
        excludeOfficeIps: false,
        registerInterfaceIpWithDns: true,
        sccmVpnBoundarySupport: false,
        serviceModeV2: { mode: 'proxy', port: 40000 },
        supportUrl: '',
        switchLocked: false,
        tunnelProtocol: 'masque',
        uninstallProtection: false,
      },
    }),
  )
  const profile = resources.find((resource) => resource.name === 'iac-prod-ai-bot-device-profile')
  expect(profile?.inputs).not.toHaveProperty('includes')
  expect(options.get('iac-prod-ai-bot-device-profile')).toEqual(expect.objectContaining({ protect: true }))
  expect(options.get('iac-prod-ai-bot-device-profile')).not.toHaveProperty('import')
})

test('uses authorized native singleton initialization for the five existing device settings without a fake import', () => {
  expect(resources.find((resource) => resource.name === 'iac-prod-device-settings')).toEqual(
    expect.objectContaining({
      custom: true,
      name: 'iac-prod-device-settings',
      type: 'cloudflare:index/zeroTrustDeviceSettings:ZeroTrustDeviceSettings',
      inputs: {
        accountId: 'test-account',
        gatewayProxyEnabled: true,
        gatewayUdpProxyEnabled: true,
        rootCertificateInstallationEnabled: true,
        disableForTime: 0,
        useZtVirtualIp: true,
      },
    }),
  )
  expect(options.get('iac-prod-device-settings')).toEqual(expect.objectContaining({ protect: true }))
  expect(options.get('iac-prod-device-settings')).not.toHaveProperty('import')
})

test('keeps inactivity enforcement disabled with valid explicit inputs rather than reusing incomplete imported state', () => {
  const organization = resources.find((resource) => resource.name === 'iac-prod-zero-trust-organization')
  expect(organization?.inputs).toHaveProperty('serviceTokenInactivity', {
    enabled: false,
    action: 'disable',
    inactivityThresholdDays: 30,
  })
})

test('manages the observed disabled strict service-token authentication without ignoring drift', () => {
  const organization = resources.find((resource) => resource.name === 'iac-prod-zero-trust-organization')
  expect(organization?.inputs).toHaveProperty('strictServiceTokenAuth', false)
  expect(options.get('iac-prod-zero-trust-organization')).not.toHaveProperty('ignoreChanges')
})

test('OTP omits computed callbacks and SCIM configuration unsupported by onetimepin', () => {
  const identityProvider = resources.find((resource) => resource.name === 'iac-prod-one-time-pin-identity-provider')
  expect(identityProvider?.inputs).toHaveProperty('config', {})
  expect(identityProvider?.inputs).not.toHaveProperty('config.redirectUrl')
  expect(identityProvider?.inputs).not.toHaveProperty('scimConfig')
})
