import { readFileSync } from 'node:fs'

import * as pulumi from '@pulumi/pulumi'
import { afterAll, beforeAll, expect, test, vi } from 'vite-plus/test'

const resources: pulumi.runtime.MockResourceArgs[] = []
const options = new Map<string, pulumi.CustomResourceOptions>()
let exportedStoreId: string | undefined
let exportedStoreName: string | undefined

const secretConfig = {
  'authProxySecrets:githubAppId': 'test-github-app-id',
  'authProxySecrets:githubAppInstallationId': 'test-github-app-installation-id',
  'authProxySecrets:githubAppPrivateKey': 'test-github-app-private-key',
  'authProxySecrets:githubReadAllToken': 'test-github-read-all-token',
  'authProxySecrets:cloudflareBrowserRunToken': 'test-cloudflare-browser-run-token',
  'authProxySecrets:context7ApiKey': 'test-context7-api-key',
  'authProxySecrets:monidApiKey': 'test-monid-api-key',
  'authProxySecrets:projektorApiToken': 'test-projektor-api-token',
  'authProxySecrets:tursoApiToken': 'test-turso-api-token',
  'authProxySecrets:tursoDbAuthToken': 'test-turso-db-auth-token',
}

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
  pulumi.runtime.setAllConfig(secretConfig, Object.keys(secretConfig))
  await pulumi.runtime.runInPulumiStack(async () => {
    pulumi.runtime.registerStackTransformation((args) => {
      if (args.type.startsWith('cloudflare:')) options.set(args.name, args.opts)
      return undefined
    })
    const module = await import('./secrets-store.ts')
    const { promise, resolve } = Promise.withResolvers<readonly [string, string]>()
    pulumi.all([module.secretsStoreId, module.secretsStoreName]).apply(resolve)
    const [storeId, storeName] = await promise
    exportedStoreId = storeId
    exportedStoreName = storeName
    return module
  })
})

afterAll(() => vi.unstubAllEnvs())

test('declares the account Secrets Store and exports its identifier and name', () => {
  const store = resources.find(({ type }) => type === 'cloudflare:index/secretsStore:SecretsStore')
  expect(store).toEqual(
    expect.objectContaining({
      custom: true,
      name: 'iac-prod-secrets-store',
      type: 'cloudflare:index/secretsStore:SecretsStore',
      inputs: {
        accountId: 'test-account',
        name: 'default_secrets_store',
      },
    }),
  )
  expect(options.get('iac-prod-secrets-store')).toEqual(expect.objectContaining({ protect: true }))
  expect(exportedStoreId).toBe('id-iac-prod-secrets-store')
  expect(exportedStoreName).toBe('default_secrets_store')
})

test('declares all auth-proxy Secrets Store secrets scoped to workers with Pulumi secret inputs', () => {
  const secrets = resources.filter(({ type }) => type === 'cloudflare:index/secretsStoreSecret:SecretsStoreSecret')
  expect(secrets).toHaveLength(10)
  expect(secrets.map(({ inputs }) => inputs['name'])).toEqual([
    'GITHUB_APP_ID',
    'GITHUB_APP_INSTALLATION_ID',
    'GITHUB_APP_PRIVATE_KEY',
    'GITHUB_READ_ALL_TOKEN',
    'CLOUDFLARE_BROWSER_RUN_TOKEN',
    'CONTEXT7_API_KEY',
    'MONID_API_KEY',
    'PROJEKTOR_API_TOKEN',
    'TURSO_API_TOKEN',
    'TURSO_DB_AUTH_TOKEN',
  ])
  for (const secret of secrets) {
    expect(secret.inputs).toEqual(
      expect.objectContaining({
        accountId: 'test-account',
        storeId: 'id-iac-prod-secrets-store',
        scopes: ['workers'],
      }),
    )
    expect(secret.inputs['value']).toEqual(expect.objectContaining({ value: expect.any(String) }))
    expect(options.get(secret.name)).toEqual(expect.objectContaining({ protect: true }))
  }
})

test('attaches the dedicated cloudflare/secrets-store ESC environment in Pulumi.production.yaml', () => {
  const stackConfig = readFileSync(new URL('../Pulumi.production.yaml', import.meta.url), 'utf8')
  expect(stackConfig).toContain('- cloudflare/production')
  expect(stackConfig).toContain('- cloudflare/secrets-store')
})
