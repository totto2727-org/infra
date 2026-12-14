import * as cloudflare from '@pulumi/cloudflare'

import * as group from './access-group.ts'
import { fatedbOpenConnectorServiceToken, warpAiBotServiceToken } from './access-service-token.ts'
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

export const allowWarpEnrollmentEmails = new cloudflare.ZeroTrustAccessPolicy(
  config.resourceName('allow-warp-enrollment-emails'),
  {
    accountId: config.accountID,
    decision: 'allow',
    includes: [{ email: { email: 'kaihatu.totto2727@gmail.com' } }],
    name: 'Allow emails: 2026/11/25',
    sessionDuration: '24h',
  },
  { import: `${config.accountID}/b9076324-091f-4809-870d-f9970ba66f57`, protect: true },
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
