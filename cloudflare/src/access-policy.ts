import * as cloudflare from '@pulumi/cloudflare'

import * as group from './access-group.ts'
import {
  fatedbOpenConnectorServiceToken,
  nixCacheCiServiceToken,
  warpAiBotServiceToken,
  warpBotMeshServiceToken,
} from './access-service-token.ts'
import * as config from './config.ts'

export const allowPasskeys = new cloudflare.ZeroTrustAccessPolicy(
  config.resourceName('must-authenticate-with-passkeys'),
  {
    accountId: config.accountID,
    decision: 'allow',
    includes: [{ group: { id: group.passkeyUsers.id } }],
    name: config.resourceName('must-authenticate-with-passkeys'),
    sessionDuration: '24h',
  },
  { protect: true },
)

export const allowFatedbOpenConnectorServiceToken = new cloudflare.ZeroTrustAccessPolicy(
  config.resourceName('allow-fatedb-open-connector-service-token'),
  {
    accountId: config.accountID,
    decision: 'non_identity',
    includes: [{ serviceToken: { tokenId: fatedbOpenConnectorServiceToken.id } }],
    name: config.resourceName('allow-fatedb-open-connector-service-token'),
  },
  { protect: true },
)

export const allowWarpAiBotServiceToken = new cloudflare.ZeroTrustAccessPolicy(
  config.resourceName('allow-warp-ai-bot-service-token'),
  {
    accountId: config.accountID,
    decision: 'non_identity',
    includes: [{ serviceToken: { tokenId: warpAiBotServiceToken.id } }],
    name: config.resourceName('allow-warp-ai-bot-service-token'),
  },
  { protect: true },
)

export const allowWarpBotMeshServiceToken = new cloudflare.ZeroTrustAccessPolicy(
  config.resourceName('allow-warp-bot-mesh-service-token'),
  {
    accountId: config.accountID,
    decision: 'non_identity',
    includes: [{ serviceToken: { tokenId: warpBotMeshServiceToken.id } }],
    name: config.resourceName('allow-warp-bot-mesh-service-token'),
  },
  { protect: true },
)

export const allowNixCacheCiServiceToken = new cloudflare.ZeroTrustAccessPolicy(
  config.resourceName('allow-nix-cache-ci-service-token'),
  {
    accountId: config.accountID,
    decision: 'non_identity',
    includes: [{ serviceToken: { tokenId: nixCacheCiServiceToken.id } }],
    name: config.resourceName('allow-nix-cache-ci-service-token'),
  },
  { protect: true },
)
