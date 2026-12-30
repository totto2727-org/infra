import * as pulumi from '@pulumi/pulumi'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vite-plus/test'

const subnetType = 'cloudflare:index/zeroTrustDeviceSubnet:ZeroTrustDeviceSubnet'
const ipProfileType = 'cloudflare:index/zeroTrustDeviceIpProfile:ZeroTrustDeviceIpProfile'
const gatewayPolicyType = 'cloudflare:index/zeroTrustGatewayPolicy:ZeroTrustGatewayPolicy'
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
    const mesh = await import('./zero-trust-mesh-isolation.ts')
    await Promise.all(
      [
        mesh.aiBotDeviceSubnet,
        mesh.aiBotDeviceIpProfile,
        mesh.gatewayMeshHumanToBotAllowPolicy,
        mesh.gatewayMeshBotToBotAllowPolicy,
        mesh.gatewayMeshBotBlockNonBotPolicy,
      ].map((resource) => new Promise<void>((resolve) => resource.urn.apply(() => resolve()))),
    )
    return {}
  })
})

afterAll(() => vi.unstubAllEnvs())

describe('WARP Mesh AI bot IPv4 subnet isolation', () => {
  test('provisions only the protected AI bot Device IP subnet and profile while humans stay on default 100.96.0.0/12', () => {
    expect(resources).toHaveLength(5)

    expect(resources.find((resource) => resource.name === 'iac-prod-ai-bot-device-subnet')).toEqual(
      expect.objectContaining({
        custom: true,
        name: 'iac-prod-ai-bot-device-subnet',
        type: subnetType,
        inputs: {
          accountId: 'test-account',
          comment: 'Dedicated WARP Mesh IPv4 subnet for Service Token enrolled AI bot guests.',
          name: 'iac-prod-ai-bot-device-subnet',
          network: '100.80.2.0/24',
        },
      }),
    )

    expect(resources.find((resource) => resource.name === 'iac-prod-ai-bot-device-ip-profile')).toEqual(
      expect.objectContaining({
        custom: true,
        name: 'iac-prod-ai-bot-device-ip-profile',
        type: ipProfileType,
        inputs: {
          accountId: 'test-account',
          description: 'Assign AI bot guests enrolled via Service Token to the dedicated 100.80.2.0/24 Mesh subnet.',
          enabled: true,
          match: 'identity.email == "non_identity@totto2727.cloudflareaccess.com"',
          name: 'iac-prod-ai-bot-device-ip-profile',
          precedence: 100,
          subnetId: 'id-iac-prod-ai-bot-device-subnet',
        },
      }),
    )

    for (const resource of resources) {
      expect(options.get(resource.name)).toEqual(expect.objectContaining({ protect: true }))
    }
  })

  test('declares L4 Gateway policies allowing Human->Bot and Bot->Bot while blocking Bot->default/IPv6 Mesh', () => {
    expect(resources.find((resource) => resource.name === 'iac-prod-gateway-mesh-human-to-bot-allow')).toEqual(
      expect.objectContaining({
        custom: true,
        name: 'iac-prod-gateway-mesh-human-to-bot-allow',
        type: gatewayPolicyType,
        inputs: {
          accountId: 'test-account',
          action: 'allow',
          description: 'Allow human devices to reach AI bot guests in the 100.80.2.0/24 Mesh subnet.',
          enabled: true,
          filters: ['l4'],
          identity: 'not (identity.email in {"non_identity@totto2727.cloudflareaccess.com"})',
          name: 'iac-prod-gateway-mesh-human-to-bot-allow',
          precedence: 210,
          traffic: 'net.dst.ip in {100.80.2.0/24}',
        },
      }),
    )

    expect(resources.find((resource) => resource.name === 'iac-prod-gateway-mesh-bot-to-bot-allow')).toEqual(
      expect.objectContaining({
        custom: true,
        name: 'iac-prod-gateway-mesh-bot-to-bot-allow',
        type: gatewayPolicyType,
        inputs: {
          accountId: 'test-account',
          action: 'allow',
          description: 'Allow AI bot guests to reach other AI bot guests in the 100.80.2.0/24 Mesh subnet.',
          enabled: true,
          filters: ['l4'],
          identity: 'identity.email in {"non_identity@totto2727.cloudflareaccess.com"}',
          name: 'iac-prod-gateway-mesh-bot-to-bot-allow',
          precedence: 220,
          traffic: 'net.dst.ip in {100.80.2.0/24}',
        },
      }),
    )

    expect(resources.find((resource) => resource.name === 'iac-prod-gateway-mesh-bot-block-non-bot')).toEqual(
      expect.objectContaining({
        custom: true,
        name: 'iac-prod-gateway-mesh-bot-block-non-bot',
        type: gatewayPolicyType,
        inputs: {
          accountId: 'test-account',
          action: 'block',
          description:
            'Block AI bot guests from initiating connections to human Mesh devices (default 100.96.0.0/12) or WARP Mesh IPv6.',
          enabled: true,
          filters: ['l4'],
          identity: 'identity.email in {"non_identity@totto2727.cloudflareaccess.com"}',
          name: 'iac-prod-gateway-mesh-bot-block-non-bot',
          precedence: 230,
          traffic: 'net.dst.ip in {100.96.0.0/12 2606:4700:cf1:1000::/64}',
        },
      }),
    )
  })
})

test('does not declare dedicated Orca Mesh allow or block policies', () => {
  expect(resources.find((resource) => resource.name === 'iac-prod-gateway-mesh-orca-allow')).toBeUndefined()
  expect(resources.find((resource) => resource.name === 'iac-prod-gateway-mesh-orca-block')).toBeUndefined()
})
