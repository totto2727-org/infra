import * as cloudflare from '@pulumi/cloudflare'
import * as pulumi from '@pulumi/pulumi'

import * as config from './config.ts'

export const fatedbOpenConnectorServiceToken = new cloudflare.ZeroTrustAccessServiceToken(
  config.resourceName('fatedb-open-connector-service-token'),
  {
    accountId: config.accountID,
    duration: '8760h',
    name: config.resourceName('fatedb-open-connector'),
  },
  { protect: true },
)

export const fatedbOpenConnectorServiceTokenClientId = fatedbOpenConnectorServiceToken.clientId
export const fatedbOpenConnectorServiceTokenClientSecret = pulumi.secret(fatedbOpenConnectorServiceToken.clientSecret)

export const warpAiBotServiceToken = new cloudflare.ZeroTrustAccessServiceToken(
  config.resourceName('warp-ai-bot-service-token'),
  {
    accountId: config.accountID,
    duration: 'forever',
    name: config.resourceName('warp-ai-bot'),
  },
  { protect: true },
)

export const warpAiBotServiceTokenClientId = warpAiBotServiceToken.clientId
export const warpAiBotServiceTokenClientSecret = pulumi.secret(warpAiBotServiceToken.clientSecret)

export const warpBotMeshServiceToken = new cloudflare.ZeroTrustAccessServiceToken(
  config.resourceName('warp-bot-mesh-service-token'),
  {
    accountId: config.accountID,
    duration: 'forever',
    name: config.resourceName('warp-bot-mesh'),
  },
  { protect: true },
)

export const warpBotMeshServiceTokenClientId = warpBotMeshServiceToken.clientId
export const warpBotMeshServiceTokenClientSecret = pulumi.secret(warpBotMeshServiceToken.clientSecret)

export const nixCacheCiServiceToken = new cloudflare.ZeroTrustAccessServiceToken(
  config.resourceName('nix-cache-ci-service-token'),
  {
    accountId: config.accountID,
    duration: 'forever',
    name: config.resourceName('nix-cache-ci'),
  },
  { protect: true },
)

export const nixCacheCiServiceTokenClientId = nixCacheCiServiceToken.clientId
export const nixCacheCiServiceTokenClientSecret = pulumi.secret(nixCacheCiServiceToken.clientSecret)
