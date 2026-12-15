import * as cloudflare from '@pulumi/cloudflare'

import { allowFatedbOpenConnectorServiceToken, allowPasskeys, allowWarpAiBotServiceToken } from './access-policy.ts'
import * as config from './config.ts'
import { passkeys } from './identity-provider.ts'
import { zeroTrustOrganization } from './zero-trust-settings.ts'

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

export const yachi8000Orca = new cloudflare.ZeroTrustAccessApplication(
  config.resourceName('yachi8000-orca'),
  {
    accountId: config.accountID,
    allowAuthenticateViaWarp: true,
    allowedIdps: [passkeys.id],
    appLauncherVisible: true,
    autoRedirectToIdentity: false,
    destinations: [{ type: 'public', uri: 'yachi8000-orca.totto2727.dev' }],
    domain: 'yachi8000-orca.totto2727.dev',
    name: config.resourceName('yachi8000-orca'),
    policies: [
      { id: allowPasskeys.id, precedence: 1 },
      { id: allowWarpAiBotServiceToken.id, precedence: 2 },
    ],
    sessionDuration: '24h',
    tags: [environmentTag.name, managedByTag.name, pulumiProjectTag.name, pulumiStackTag.name, repositoryTag.name],
    type: 'self_hosted',
  },
  { dependsOn: [zeroTrustOrganization], protect: true },
)

// Existing Cloudflare One Client (WARP) device enrollment application.
// Enforces passkey login for human devices and adds Service Auth for AI bot guests.
export const warpDeviceEnrollment = new cloudflare.ZeroTrustAccessApplication(
  config.resourceName('warp-device-enrollment'),
  {
    accountId: config.accountID,
    allowedIdps: [passkeys.id],
    autoRedirectToIdentity: false,
    name: 'Warp Login App',
    policies: [
      { id: allowPasskeys.id, precedence: 1 },
      { id: allowWarpAiBotServiceToken.id, precedence: 2 },
    ],
    sessionDuration: '24h',
    type: 'warp',
  },
  { import: `accounts/${config.accountID}/deee2e7b-299f-4e83-9a4f-3658b7730d2b`, protect: true },
)

export const projektorAccessAudience = projektor.aud
export const projektorAccessDomain = projektor.domain
export const cloudflareOsAccessAudience = cloudflareOs.aud
export const cloudflareOsAccessDomain = cloudflareOs.domain
export const fatedbAccessAudience = fatedb.aud
export const fatedbAccessDomain = fatedb.domain
export const openConnectorAccessAudience = openConnector.aud
export const openConnectorAccessDomain = openConnector.domain
export const yachi8000OrcaAccessAudience = yachi8000Orca.aud
export const yachi8000OrcaAccessDomain = yachi8000Orca.domain
