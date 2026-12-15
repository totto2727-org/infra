import * as cloudflare from '@pulumi/cloudflare'
import * as pulumi from '@pulumi/pulumi'

import * as config from './config.ts'

export const yachi8000OracleTunnel = new cloudflare.ZeroTrustTunnelCloudflared(
  config.resourceName('yachi8000-oracle-tunnel'),
  {
    accountId: config.accountID,
    configSrc: 'cloudflare',
    name: config.resourceName('yachi8000-oracle'),
  },
  { protect: true },
)

export const yachi8000OracleTunnelConfig = new cloudflare.ZeroTrustTunnelCloudflaredConfig(
  config.resourceName('yachi8000-oracle-tunnel-config'),
  {
    accountId: config.accountID,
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
    tunnelId: yachi8000OracleTunnel.id,
  },
  { protect: true },
)

export const yachi8000OracleTunnelId = yachi8000OracleTunnel.id
export const yachi8000OracleTunnelToken = pulumi.secret(
  cloudflare.getZeroTrustTunnelCloudflaredTokenOutput({
    accountId: config.accountID,
    tunnelId: yachi8000OracleTunnel.id,
  }).token,
)
