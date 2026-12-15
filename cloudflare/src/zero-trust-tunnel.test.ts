import * as pulumi from '@pulumi/pulumi'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vite-plus/test'

const tunnelType = 'cloudflare:index/zeroTrustTunnelCloudflared:ZeroTrustTunnelCloudflared'
const tunnelConfigType = 'cloudflare:index/zeroTrustTunnelCloudflaredConfig:ZeroTrustTunnelCloudflaredConfig'
const resources: pulumi.runtime.MockResourceArgs[] = []
const options = new Map<string, pulumi.CustomResourceOptions>()
let tunnelTokenOutput: pulumi.Output<string>
let outputs: {
  yachi8000OracleTunnelId: string
  yachi8000OracleTunnelToken: string
}

beforeAll(async () => {
  vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'test-account')
  await pulumi.runtime.setMocks(
    {
      call: (args) => {
        if (args.token === 'cloudflare:index/getZeroTrustTunnelCloudflaredToken:getZeroTrustTunnelCloudflaredToken') {
          return {
            accountId: args.inputs.accountId,
            tunnelId: args.inputs.tunnelId,
            token: `tunnel-token-${String(args.inputs.tunnelId)}`,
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
    const tunnel = await import('./zero-trust-tunnel.ts')
    tunnelTokenOutput = tunnel.yachi8000OracleTunnelToken
    const { promise, resolve } = Promise.withResolvers<typeof outputs>()
    pulumi
      .output({
        yachi8000OracleTunnelId: tunnel.yachi8000OracleTunnelId,
        yachi8000OracleTunnelToken: tunnel.yachi8000OracleTunnelToken,
      })
      .apply((value) => {
        resolve(value)
      })
    await new Promise<void>((resolveConfig) => tunnel.yachi8000OracleTunnelConfig.urn.apply(() => resolveConfig()))
    outputs = await promise
    return {}
  })
})

afterAll(() => vi.unstubAllEnvs())

describe('yachi8000-oracle Cloudflare Tunnel', () => {
  test('provisions a protected remotely managed tunnel and ingress config routing Orca with a 404 catch-all', () => {
    expect(resources).toHaveLength(2)

    expect(resources.find((resource) => resource.name === 'iac-prod-yachi8000-oracle-tunnel')).toEqual(
      expect.objectContaining({
        custom: true,
        name: 'iac-prod-yachi8000-oracle-tunnel',
        type: tunnelType,
        inputs: {
          accountId: 'test-account',
          configSrc: 'cloudflare',
          name: 'iac-prod-yachi8000-oracle',
        },
      }),
    )
    expect(options.get('iac-prod-yachi8000-oracle-tunnel')).toEqual(expect.objectContaining({ protect: true }))

    expect(resources.find((resource) => resource.name === 'iac-prod-yachi8000-oracle-tunnel-config')).toEqual(
      expect.objectContaining({
        custom: true,
        name: 'iac-prod-yachi8000-oracle-tunnel-config',
        type: tunnelConfigType,
        inputs: {
          accountId: 'test-account',
          config: {
            ingresses: [
              {
                hostname: 'yachi8000-orca.totto2727.dev',
                service: 'http://127.0.0.1:16768',
              },
              {
                service: 'http_status:404',
              },
            ],
          },
          source: 'cloudflare',
          tunnelId: 'id-iac-prod-yachi8000-oracle-tunnel',
        },
      }),
    )
    expect(options.get('iac-prod-yachi8000-oracle-tunnel-config')).toEqual(expect.objectContaining({ protect: true }))
  })

  test('exports the tunnel ID and wraps the tunnel token as a Pulumi secret', async () => {
    expect(outputs).toEqual({
      yachi8000OracleTunnelId: 'id-iac-prod-yachi8000-oracle-tunnel',
      yachi8000OracleTunnelToken: 'tunnel-token-id-iac-prod-yachi8000-oracle-tunnel',
    })
    expect(await pulumi.isSecret(tunnelTokenOutput)).toBe(true)
  })
})
