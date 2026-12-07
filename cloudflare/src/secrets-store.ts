import * as cloudflare from '@pulumi/cloudflare'
import * as pulumi from '@pulumi/pulumi'

import * as config from './config.ts'

const authProxySecretsConfig = new pulumi.Config('authProxySecrets')

// Cloudflare Secrets Store allows one store per account.
export const secretsStore = new cloudflare.SecretsStore(
  config.resourceName('secrets-store'),
  {
    accountId: config.accountID,
    name: 'default_secrets_store',
  },
  { protect: true },
)

export const githubAppIdSecret = new cloudflare.SecretsStoreSecret(
  config.resourceName('secret-github-app-id'),
  {
    accountId: config.accountID,
    storeId: secretsStore.id,
    name: 'GITHUB_APP_ID',
    comment: 'GitHub App ID for auth-proxy short-lived installation tokens',
    scopes: ['workers'],
    value: authProxySecretsConfig.requireSecret('githubAppId'),
  },
  { protect: true },
)

export const githubAppInstallationIdSecret = new cloudflare.SecretsStoreSecret(
  config.resourceName('secret-github-app-installation-id'),
  {
    accountId: config.accountID,
    storeId: secretsStore.id,
    name: 'GITHUB_APP_INSTALLATION_ID',
    comment: 'GitHub App installation ID for auth-proxy',
    scopes: ['workers'],
    value: authProxySecretsConfig.requireSecret('githubAppInstallationId'),
  },
  { protect: true },
)

export const githubAppPrivateKeySecret = new cloudflare.SecretsStoreSecret(
  config.resourceName('secret-github-app-private-key'),
  {
    accountId: config.accountID,
    storeId: secretsStore.id,
    name: 'GITHUB_APP_PRIVATE_KEY',
    comment: 'GitHub App private key PEM for auth-proxy',
    scopes: ['workers'],
    value: authProxySecretsConfig.requireSecret('githubAppPrivateKey'),
  },
  { protect: true },
)

export const githubReadAllTokenSecret = new cloudflare.SecretsStoreSecret(
  config.resourceName('secret-github-read-all-token'),
  {
    accountId: config.accountID,
    storeId: secretsStore.id,
    name: 'GITHUB_READ_ALL_TOKEN',
    comment: 'totto2727-ai read-only fallback token for GitHub clone/fetch and read queries',
    scopes: ['workers'],
    value: authProxySecretsConfig.requireSecret('githubReadAllToken'),
  },
  { protect: true },
)

export const cloudflareBrowserRunTokenSecret = new cloudflare.SecretsStoreSecret(
  config.resourceName('secret-cloudflare-browser-run-token'),
  {
    accountId: config.accountID,
    storeId: secretsStore.id,
    name: 'CLOUDFLARE_BROWSER_RUN_TOKEN',
    comment: 'Cloudflare API token for Browser Run',
    scopes: ['workers'],
    value: authProxySecretsConfig.requireSecret('cloudflareBrowserRunToken'),
  },
  { protect: true },
)

export const context7ApiKeySecret = new cloudflare.SecretsStoreSecret(
  config.resourceName('secret-context7-api-key'),
  {
    accountId: config.accountID,
    storeId: secretsStore.id,
    name: 'CONTEXT7_API_KEY',
    comment: 'Context7 API key for auth-proxy',
    scopes: ['workers'],
    value: authProxySecretsConfig.requireSecret('context7ApiKey'),
  },
  { protect: true },
)

export const monidApiKeySecret = new cloudflare.SecretsStoreSecret(
  config.resourceName('secret-monid-api-key'),
  {
    accountId: config.accountID,
    storeId: secretsStore.id,
    name: 'MONID_API_KEY',
    comment: 'Monid API key for auth-proxy',
    scopes: ['workers'],
    value: authProxySecretsConfig.requireSecret('monidApiKey'),
  },
  { protect: true },
)

export const projektorApiTokenSecret = new cloudflare.SecretsStoreSecret(
  config.resourceName('secret-projektor-api-token'),
  {
    accountId: config.accountID,
    storeId: secretsStore.id,
    name: 'PROJEKTOR_API_TOKEN',
    comment: 'Projektor API token for auth-proxy',
    scopes: ['workers'],
    value: authProxySecretsConfig.requireSecret('projektorApiToken'),
  },
  { protect: true },
)

export const tursoApiTokenSecret = new cloudflare.SecretsStoreSecret(
  config.resourceName('secret-turso-api-token'),
  {
    accountId: config.accountID,
    storeId: secretsStore.id,
    name: 'TURSO_API_TOKEN',
    comment: 'Turso Platform API token for api.turso.tech',
    scopes: ['workers'],
    value: authProxySecretsConfig.requireSecret('tursoApiToken'),
  },
  { protect: true },
)

export const tursoDbAuthTokenSecret = new cloudflare.SecretsStoreSecret(
  config.resourceName('secret-turso-db-auth-token'),
  {
    accountId: config.accountID,
    storeId: secretsStore.id,
    name: 'TURSO_DB_AUTH_TOKEN',
    comment: 'Turso database HTTP auth token for *.turso.io',
    scopes: ['workers'],
    value: authProxySecretsConfig.requireSecret('tursoDbAuthToken'),
  },
  { protect: true },
)

export const secretsStoreId = secretsStore.id
export const secretsStoreName = secretsStore.name
