import * as cloudflare from '@pulumi/cloudflare'

import { allowFatedbOpenConnectorServiceToken, allowPasskeys } from './access-policy.ts'
import * as config from './config.ts'
import { passkeys } from './identity-provider.ts'

export const environmentTag = new cloudflare.ZeroTrustAccessTag(
  config.resourceName('access-tag-environment'),
  { accountId: config.accountID, name: config.accessApplicationTags.environment },
  { protect: true },
)
export const managedByTag = new cloudflare.ZeroTrustAccessTag(
  config.resourceName('access-tag-managedBy'),
  { accountId: config.accountID, name: config.accessApplicationTags.managedBy },
  { protect: true },
)
export const pulumiProjectTag = new cloudflare.ZeroTrustAccessTag(
  config.resourceName('access-tag-pulumiProject'),
  { accountId: config.accountID, name: config.accessApplicationTags.pulumiProject },
  { protect: true },
)
export const pulumiStackTag = new cloudflare.ZeroTrustAccessTag(
  config.resourceName('access-tag-pulumiStack'),
  { accountId: config.accountID, name: config.accessApplicationTags.pulumiStack },
  { protect: true },
)
export const repositoryTag = new cloudflare.ZeroTrustAccessTag(
  config.resourceName('access-tag-repository'),
  { accountId: config.accountID, name: config.accessApplicationTags.repository },
  { protect: true },
)

export const projektor = new cloudflare.ZeroTrustAccessApplication(
  config.resourceName('projektor'),
  {
    accountId: config.accountID,
    allowedIdps: [passkeys.id],
    appLauncherVisible: true,
    autoRedirectToIdentity: false,
    destinations: [
      { type: 'public', uri: 'projektor.totto2727.dev' },
      { type: 'public', uri: 'projektor-api.totto2727.dev/oauth/authorize' },
    ],
    domain: 'projektor.totto2727.dev',
    name: config.resourceName('projektor'),
    policies: [{ id: allowPasskeys.id, precedence: 1 }],
    sessionDuration: '24h',
    tags: [environmentTag.name, managedByTag.name, pulumiProjectTag.name, pulumiStackTag.name, repositoryTag.name],
    type: 'self_hosted',
  },
  { protect: true },
)
export const cloudflareOs = new cloudflare.ZeroTrustAccessApplication(
  config.resourceName('cloudflare-os'),
  {
    accountId: config.accountID,
    allowedIdps: [passkeys.id],
    appLauncherVisible: true,
    autoRedirectToIdentity: false,
    destinations: [{ type: 'public', uri: 'cloudflare.totto2727.dev' }],
    domain: 'cloudflare.totto2727.dev',
    name: config.resourceName('cloudflare-os'),
    policies: [{ id: allowPasskeys.id, precedence: 1 }],
    sessionDuration: '24h',
    tags: [environmentTag.name, managedByTag.name, pulumiProjectTag.name, pulumiStackTag.name, repositoryTag.name],
    type: 'self_hosted',
  },
  { protect: true },
)

export const openConnector = new cloudflare.ZeroTrustAccessApplication(
  config.resourceName('open-connector'),
  {
    accountId: config.accountID,
    allowedIdps: [passkeys.id],
    appLauncherVisible: true,
    autoRedirectToIdentity: false,
    destinations: [
      { type: 'public', uri: 'open-connector.totto2727.dev' },
      { type: 'public', uri: 'open-connector-api.totto2727.dev/oauth/mcp/authorize' },
    ],
    domain: 'open-connector.totto2727.dev',
    name: config.resourceName('open-connector'),
    policies: [{ id: allowPasskeys.id, precedence: 1 }],
    sessionDuration: '24h',
    tags: [environmentTag.name, managedByTag.name, pulumiProjectTag.name, pulumiStackTag.name, repositoryTag.name],
    type: 'self_hosted',
  },
  { protect: true },
)

export const fatedb = new cloudflare.ZeroTrustAccessApplication(
  config.resourceName('fatedb'),
  {
    accountId: config.accountID,
    allowedIdps: [passkeys.id],
    appLauncherVisible: true,
    autoRedirectToIdentity: false,
    destinations: [{ type: 'public', uri: 'fatedb.totto2727.dev' }],
    domain: 'fatedb.totto2727.dev',
    name: config.resourceName('fatedb'),
    policies: [
      { id: allowPasskeys.id, precedence: 1 },
      { id: allowFatedbOpenConnectorServiceToken.id, precedence: 2 },
    ],
    sessionDuration: '24h',
    tags: [environmentTag.name, managedByTag.name, pulumiProjectTag.name, pulumiStackTag.name, repositoryTag.name],
    type: 'self_hosted',
  },
  { protect: true },
)

export const projektorAccessAudience = projektor.aud
export const projektorAccessDomain = projektor.domain
export const cloudflareOsAccessAudience = cloudflareOs.aud
export const cloudflareOsAccessDomain = cloudflareOs.domain
export const fatedbAccessAudience = fatedb.aud
export const fatedbAccessDomain = fatedb.domain
export const openConnectorAccessAudience = openConnector.aud
export const openConnectorAccessDomain = openConnector.domain
