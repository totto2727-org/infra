import * as pulumi from '@pulumi/pulumi'
import { beforeAll, expect, test } from 'vite-plus/test'

const resources: pulumi.runtime.MockResourceArgs[] = []

beforeAll(async () => {
  await pulumi.runtime.setMocks(
    {
      call: (args) => {
        throw new Error(`Unexpected provider invocation: ${args.token}`)
      },
      newResource: (args) => {
        resources.push(args)
        // oxlint-disable-next-line typescript/no-unsafe-assignment -- Pulumi mock inputs must be echoed as resource state.
        return { id: `id-${args.name}`, state: args.inputs }
      },
    },
    'github',
    'production',
  )
  pulumi.runtime.setAllConfig({ 'githubOwners:totto2727OrgToken': 'test-org-token' }, [
    'githubOwners:totto2727OrgToken',
  ])
  const repositories = await import('./totto2727-org.ts')
  const { promise, resolve } = Promise.withResolvers<boolean>()
  pulumi
    .all(
      Object.values(repositories).flatMap(({ repository, ruleset, vulnerabilityAlerts }) => [
        repository.id,
        ruleset.id,
        vulnerabilityAlerts.id,
      ]),
    )
    .apply(() => {
      resolve(true)
    })
  await promise
})

test.each([
  { repository: 'alchemy-workerd', contexts: ['check', 'verify'] },
  { repository: 'auth-proxy', contexts: ['check', 'verify'] },
  { repository: 'fatedb', contexts: ['check', 'verify'] },
  { repository: 'projektor', contexts: ['check', 'verify'] },
  { repository: 'mbtlint', contexts: ['check', 'verify'] },
  { repository: 'mdts', contexts: ['check', 'verify'] },
  { repository: 'nix-cache', contexts: ['check', 'verify'] },
  { repository: 'decision-kit', contexts: ['check', 'verify'] },
  { repository: 'caseyard', contexts: ['check', 'verify'] },
  { repository: 'effect-http', contexts: ['check', 'verify'] },
  { repository: 'effect-identify', contexts: ['check', 'verify'] },
  { repository: 'effect-ui-plugins', contexts: ['check', 'verify'] },
  { repository: 'syntree.mbt', contexts: ['check', 'verify'] },
  { repository: 'tui.mbt', contexts: ['check', 'verify'] },
  { repository: 'llm', contexts: ['test', 'verify'] },
  { repository: 'geo', contexts: ['test', 'verify'] },
  {
    repository: 'reylo',
    contexts: ['SQLite and HCL on ubuntu-latest', 'SQLite and HCL on windows-latest', 'verify'],
  },
  { repository: 'x', contexts: ['verify'] },
  { repository: 'open-connector', contexts: ['Lint, Typecheck & Test'] },
  { repository: 'unkernel-nixos', contexts: ['check-and-build'] },
  { repository: 'tsukuyomi-lang', contexts: ['check', 'verify'] },
  { repository: 'tsukuyomi-benchmarks', contexts: ['check', 'verify'] },
  { repository: 'tsukuyomi-wasm', contexts: ['check', 'verify'] },
])('requires the current $repository CI checks without weakening branch protection', ({ repository, contexts }) => {
  expect(resources.find(({ name }) => name === `default-branch-totto2727-org-${repository}`)?.inputs).toMatchObject({
    conditions: { refName: { excludes: [], includes: ['~DEFAULT_BRANCH'] } },
    enforcement: 'active',
    repository,
    rules: {
      deletion: true,
      nonFastForward: true,
      pullRequest: {
        allowedMergeMethods: ['merge'],
        requiredApprovingReviewCount: 0,
      },
      requiredStatusChecks: {
        doNotEnforceOnCreate: false,
        requiredChecks: contexts.map((context) => ({ context, integrationId: 15_368 })),
        strictRequiredStatusChecksPolicy: false,
      },
    },
    target: 'branch',
  })
})

test('adopts the existing public alchemy-workerd repository', () => {
  const repository = resources.find(({ name }) => name === 'repository-totto2727-org-alchemy-workerd')
  expect(repository).toMatchObject({
    id: 'alchemy-workerd',
    inputs: { name: 'alchemy-workerd', visibility: 'public', hasIssues: true },
  })
})

test('adopts the existing public auth-proxy repository', () => {
  const repository = resources.find(({ name }) => name === 'repository-totto2727-org-auth-proxy')
  expect(repository).toMatchObject({
    id: 'auth-proxy',
    inputs: { name: 'auth-proxy', visibility: 'public', hasIssues: true },
  })
})

test('adopts the existing public fatedb repository', () => {
  const repository = resources.find(({ name }) => name === 'repository-totto2727-org-fatedb')
  expect(repository).toMatchObject({
    id: 'fatedb',
    inputs: { name: 'fatedb', visibility: 'public', hasIssues: true },
  })
})

test('adopts the existing public unkernel-nixos repository', () => {
  const repository = resources.find(({ name }) => name === 'repository-totto2727-org-unkernel-nixos')
  expect(repository).toMatchObject({
    id: 'unkernel-nixos',
    inputs: { name: 'unkernel-nixos', visibility: 'public', hasIssues: true },
  })
})

test('declares the new public tsukuyomi-lang repository with autoInit and standard protections', () => {
  const repository = resources.find(({ name }) => name === 'repository-totto2727-org-tsukuyomi-lang')
  expect(repository).toMatchObject({
    inputs: {
      autoInit: true,
      description:
        'Tsukuyomi (.tky): self-hosted Effect-typed ML language with Perceus RC, M:N fibers, Wasm/Native backends, and multi-target UI',
      hasIssues: true,
      isTemplate: false,
      name: 'tsukuyomi-lang',
      securityAndAnalysis: {
        secretScanning: { status: 'enabled' },
        secretScanningPushProtection: { status: 'enabled' },
      },
      visibility: 'public',
    },
  })
  expect(repository?.id).toBe('')
  expect(repository?.provider).toContain('pulumi:providers:github::totto2727-org::id-totto2727-org')
  const alerts = resources.find(({ name }) => name === 'vulnerability-alerts-totto2727-org-tsukuyomi-lang')
  expect(alerts?.inputs).toMatchObject({ enabled: true, repository: 'tsukuyomi-lang' })
})

test('declares the new public tsukuyomi-benchmarks repository without autoInit and with standard protections', () => {
  const repository = resources.find(({ name }) => name === 'repository-totto2727-org-tsukuyomi-benchmarks')
  expect(repository).toMatchObject({
    inputs: {
      autoInit: false,
      description:
        'Multi-language compiler and generated-artifact benchmarks and Effect TS / MoonBit compatibility matrix for Tsukuyomi',
      hasIssues: true,
      isTemplate: false,
      name: 'tsukuyomi-benchmarks',
      securityAndAnalysis: {
        secretScanning: { status: 'enabled' },
        secretScanningPushProtection: { status: 'enabled' },
      },
      visibility: 'public',
    },
  })
  expect(repository?.id).toBe('')
  expect(repository?.provider).toContain('pulumi:providers:github::totto2727-org::id-totto2727-org')
  const alerts = resources.find(({ name }) => name === 'vulnerability-alerts-totto2727-org-tsukuyomi-benchmarks')
  expect(alerts?.inputs).toMatchObject({ enabled: true, repository: 'tsukuyomi-benchmarks' })
})

test('declares the new public tsukuyomi-wasm repository without autoInit and with standard protections', () => {
  const repository = resources.find(({ name }) => name === 'repository-totto2727-org-tsukuyomi-wasm')
  expect(repository).toMatchObject({
    inputs: {
      autoInit: false,
      description:
        'Versioned self-hosted Tsukuyomi Wasm compiler seeds (tky.wasm) and minimal Cloudflare Workers distribution',
      hasIssues: true,
      homepageUrl: 'https://tsukuyomi-wasm.totto2727.dev',
      isTemplate: false,
      name: 'tsukuyomi-wasm',
      securityAndAnalysis: {
        secretScanning: { status: 'enabled' },
        secretScanningPushProtection: { status: 'enabled' },
      },
      visibility: 'public',
    },
  })
  expect(repository?.id).toBe('')
  expect(repository?.provider).toContain('pulumi:providers:github::totto2727-org::id-totto2727-org')
  const alerts = resources.find(({ name }) => name === 'vulnerability-alerts-totto2727-org-tsukuyomi-wasm')
  expect(alerts?.inputs).toMatchObject({ enabled: true, repository: 'tsukuyomi-wasm' })
})

test.each([
  { name: 'syntree.mbt', sourceRepo: 'syntree-mbt' },
  { name: 'tui.mbt', sourceRepo: 'tui-mbt' },
  { name: 'llm', sourceRepo: 'llm' },
])('adopts the existing public $name fork with its upstream source', ({ name, sourceRepo }) => {
  const repository = resources.find((resource) => resource.name === `repository-totto2727-org-${name}`)
  expect(repository).toMatchObject({
    id: name,
    inputs: {
      name,
      fork: 'true',
      hasIssues: false,
      sourceOwner: 'mizchi',
      sourceRepo,
      visibility: 'public',
    },
  })
  expect(repository?.inputs).not.toHaveProperty('template')
})

test('tracks the reylo fork under the reylosql upstream owner', () => {
  const repository = resources.find(({ name }) => name === 'repository-totto2727-org-reylo')
  expect(repository?.inputs).toMatchObject({
    name: 'reylo',
    fork: 'true',
    hasIssues: false,
    sourceOwner: 'reylosql',
    sourceRepo: 'reylo',
    visibility: 'public',
  })
})

test('adopts the public moon-nix fork without requiring a nonexistent CI check', () => {
  const repository = resources.find(({ name }) => name === 'repository-totto2727-org-moon-nix')
  expect(repository).toMatchObject({
    id: 'moon-nix',
    inputs: {
      name: 'moon-nix',
      fork: 'true',
      hasIssues: false,
      sourceOwner: 'moonbit-community',
      sourceRepo: 'moon-nix',
      visibility: 'public',
    },
  })
  const ruleset = resources.find(({ name }) => name === 'default-branch-totto2727-org-moon-nix')
  expect(ruleset?.inputs).toMatchObject({ enforcement: 'active', rules: { deletion: true, nonFastForward: true } })
  expect(ruleset?.inputs.rules).not.toHaveProperty('requiredStatusChecks')
})

test.each(['workspace', 'cloudflare-os-starter'])(
  'omits required status checks for %s without GitHub Actions workflows',
  (name) => {
    const ruleset = resources.find((resource) => resource.name === `default-branch-totto2727-org-${name}`)
    expect(ruleset?.inputs).toMatchObject({ enforcement: 'active', rules: { deletion: true, nonFastForward: true } })
    expect(ruleset?.inputs.rules).not.toHaveProperty('requiredStatusChecks')
  },
)

test('tracks the renamed Model repository with its original template and protections', () => {
  const repository = resources.find(({ name }) => name === 'repository-totto2727-org-model')
  expect(repository).toMatchObject({
    id: 'model',
    inputs: {
      name: 'model',
      hasIssues: true,
      template: {
        includeAllBranches: false,
        owner: 'totto2727-org',
        repository: 'template-moonbit-simple',
      },
      visibility: 'public',
    },
  })
  const ruleset = resources.find(({ name }) => name === 'default-branch-totto2727-org-model')
  expect(ruleset?.inputs).toMatchObject({
    repository: 'model',
    enforcement: 'active',
    rules: {
      deletion: true,
      nonFastForward: true,
      requiredStatusChecks: {
        requiredChecks: [
          { context: 'check', integrationId: 15_368 },
          { context: 'verify', integrationId: 15_368 },
        ],
      },
    },
  })
  const alerts = resources.find(({ name }) => name === 'vulnerability-alerts-totto2727-org-model')
  expect(alerts?.inputs).toMatchObject({ repository: 'model', enabled: true })
})

test('tracks the renamed Caseyard repository with its protections', () => {
  const repository = resources.find(({ name }) => name === 'repository-totto2727-org-caseyard')
  expect(repository).toMatchObject({
    id: '',
    inputs: {
      name: 'caseyard',
      description: 'Reusable Go CLI end-to-end test helpers',
      hasIssues: true,
      visibility: 'public',
    },
  })
  const ruleset = resources.find(({ name }) => name === 'default-branch-totto2727-org-caseyard')
  expect(ruleset?.inputs).toMatchObject({
    repository: 'caseyard',
    enforcement: 'active',
    rules: {
      deletion: true,
      nonFastForward: true,
      requiredStatusChecks: {
        requiredChecks: [
          { context: 'check', integrationId: 15_368 },
          { context: 'verify', integrationId: 15_368 },
        ],
      },
    },
  })
  const alerts = resources.find(({ name }) => name === 'vulnerability-alerts-totto2727-org-caseyard')
  expect(alerts?.inputs).toMatchObject({ repository: 'caseyard', enabled: true })
  expect(resources.map(({ name }) => name)).not.toContain('repository-totto2727-org-e2e')
})

test('adopts the public effect-ui-plugins repository with its template and the shared security policy', () => {
  const repository = resources.find(({ name }) => name === 'repository-totto2727-org-effect-ui-plugins')
  expect(repository).toMatchObject({
    id: 'effect-ui-plugins',
    inputs: {
      name: 'effect-ui-plugins',
      description: 'Alchemy and Markdown integrations for Effect UI',
      hasIssues: true,
      isTemplate: false,
      template: {
        includeAllBranches: false,
        owner: 'totto2727-org',
        repository: 'template-vite-plus-lib',
      },
      visibility: 'public',
      securityAndAnalysis: {
        secretScanning: { status: 'enabled' },
        secretScanningPushProtection: { status: 'enabled' },
      },
    },
  })
  expect(repository?.inputs).not.toHaveProperty('autoInit')
  expect(repository?.provider).toContain('pulumi:providers:github::totto2727-org::id-totto2727-org')
})

test.each(['effect-http', 'effect-identify'])(
  'adopts existing %s with the shared public security policy without changing its template source',
  (name) => {
    const repository = resources.find((resource) => resource.name === `repository-totto2727-org-${name}`)
    expect(repository).toMatchObject({
      id: name,
      inputs: {
        name,
        hasIssues: true,
        visibility: 'public',
        securityAndAnalysis: {
          secretScanning: { status: 'enabled' },
          secretScanningPushProtection: { status: 'enabled' },
        },
        template: {
          includeAllBranches: false,
          owner: 'totto2727-org',
          repository: 'template-vite-plus-lib',
        },
      },
    })
    expect(repository?.provider).toContain('pulumi:providers:github::totto2727-org::id-totto2727-org')
  },
)

test.each([
  { name: 'mbtlint', source: 'template-moonbit-simple' },
  { name: 'decision-kit', source: 'template-vite-plus-lib' },
])('adopts the public $name repository with its original template', ({ name, source }) => {
  expect(resources.find((resource) => resource.name === `repository-totto2727-org-${name}`)).toMatchObject({
    id: name,
    inputs: {
      name,
      hasIssues: true,
      isTemplate: false,
      template: { includeAllBranches: false, owner: 'totto2727-org', repository: source },
      visibility: 'public',
    },
  })
})
