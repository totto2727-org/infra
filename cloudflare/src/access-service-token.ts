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
