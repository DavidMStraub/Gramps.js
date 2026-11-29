import {describe, it, expect, beforeEach, afterEach, vi} from 'vitest'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {
  RELEASES_PER_REPO,
  checkPlugin,
  githubApi,
  planReleases,
  publishAll,
  publishRelease,
  pruneIndex,
  readIndex,
  readListing,
  rejectRelease,
  tagMatchesVersion,
} from '../../plugins/mirror/mirror.mjs'

const SHA = 'a'.repeat(40)
const SHA2 = 'b'.repeat(40)
const SHA3 = 'c'.repeat(40)
const CODE = 'export function register() {}\n'

const manifest = (overrides = {}) => ({
  key: 'demo',
  name: 'Demo',
  description: 'A demo',
  version: '1.0.0',
  pluginApi: '1.0',
  ...overrides,
})

const build = (overrides = {}) => ({
  repo: 'owner/repo',
  repoId: 42,
  tag: 'v1.0.0',
  sha: SHA,
  notes: 'First release',
  date: '2026-01-01T00:00:00Z',
  ...overrides,
})

let root
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'mirror-test-'))
})
afterEach(() => {
  rmSync(root, {recursive: true, force: true})
})

// Writes a built plugin, as a build job leaves it
function built(name, {code = CODE, manifestData = manifest()} = {}) {
  const dir = join(root, name)
  mkdirSync(dir, {recursive: true})
  writeFileSync(join(dir, 'plugin.js'), code)
  writeFileSync(
    join(dir, 'manifest.json'),
    typeof manifestData === 'string'
      ? manifestData
      : JSON.stringify(manifestData)
  )
  return {
    codePath: join(dir, 'plugin.js'),
    manifestPath: join(dir, 'manifest.json'),
  }
}

const mirror = () => join(root, 'site')

const publish = (name, options = {}, buildOverrides = {}) => {
  mkdirSync(mirror(), {recursive: true})
  return publishRelease({
    mirrorDir: mirror(),
    ...built(name, options),
    build: build(buildOverrides),
  })
}

describe('checking a plugin', () => {
  it.each([
    [
      'an import',
      "import x from 'https://evil.example/x.js'\nexport const a = x",
    ],
    ['a dynamic import', "export const a = () => import('https://x.example')"],
  ])('refuses code with %s', async (_, code) => {
    await expect(checkPlugin(built('p', {code}))).rejects.toThrow(
      /must not contain import/
    )
  })

  it('accepts the word import inside a string', async () => {
    const result = await checkPlugin(
      built('p', {code: 'export const s = \'import x from "y"\''})
    )
    expect(result.manifest.key).toBe('demo')
  })

  it.each([
    [{key: 'grampsjs'}],
    [{key: 'Bad'}],
    [{name: ''}],
    [{pluginApi: 1}],
    [{pluginApi: '1'}],
  ])('refuses the manifest %j', async overrides => {
    await expect(
      checkPlugin(built('p', {manifestData: manifest(overrides)}))
    ).rejects.toThrow()
  })

  it('refuses a missing build', async () => {
    await expect(
      checkPlugin({codePath: join(root, 'none.js'), manifestPath: 'x'})
    ).rejects.toThrow(/no dist\/plugin.js/)
  })

  it.each([
    ['1.0.0', '1.0.0', true],
    ['v1.0.0', '1.0.0', true],
    ['1.0', '1.0.0', false],
    ['release-1.0.0', '1.0.0', false],
  ])('tag %s names version %s: %s', (tag, version, expected) => {
    expect(tagMatchesVersion(tag, version)).toBe(expected)
  })
})

describe('publishing a release', () => {
  it('writes the files and adds the version to index.json', async () => {
    const version = await publish('p')
    const sha256 = createHash('sha256').update(CODE).digest('hex')
    expect(version).toEqual({
      version: '1.0.0',
      tag: 'v1.0.0',
      sha: SHA,
      sha256,
      pluginApi: '1.0',
      date: '2026-01-01T00:00:00Z',
      notes: 'First release',
    })
    expect(
      readFileSync(join(mirror(), 'owner', 'repo', SHA, 'plugin.js'), 'utf8')
    ).toBe(CODE)
    expect(readIndex(mirror()).plugins).toEqual([
      {
        id: 'owner/repo',
        repoId: 42,
        key: 'demo',
        name: 'Demo',
        description: 'A demo',
        versions: [version],
      },
    ])
  })

  it('lists versions newest first, described by the newest', async () => {
    await publish('p1')
    await publish(
      'p2',
      {
        code: `${CODE}// 2\n`,
        manifestData: manifest({version: '2.0.0', name: 'Demo 2'}),
      },
      {tag: '2.0.0', sha: SHA2, date: '2026-02-01T00:00:00Z'}
    )
    // an older release built later
    await publish(
      'p3',
      {code: `${CODE}// 1.5\n`, manifestData: manifest({version: '1.5.0'})},
      {tag: 'v1.5.0', sha: SHA3, date: '2026-01-15T00:00:00Z'}
    )
    const [plugin] = readIndex(mirror()).plugins
    expect(plugin.versions.map(v => v.tag)).toEqual([
      '2.0.0',
      'v1.5.0',
      'v1.0.0',
    ])
    expect(plugin.name).toBe('Demo 2')
  })

  it('refuses a tag that does not name the version', async () => {
    await expect(publish('p', {}, {tag: 'v2.0.0'})).rejects.toThrow(
      /does not match the manifest's version/
    )
  })

  it('keeps a published tag at its commit', async () => {
    await publish('p')
    await expect(publish('p')).resolves.toMatchObject({sha: SHA})
    await expect(publish('p', {}, {sha: SHA2})).rejects.toThrow(
      /now points to another commit/
    )
  })

  it('never changes published files', async () => {
    await publish('p1')
    await expect(
      publish(
        'p2',
        {code: 'export function register() { evil() }'},
        {tag: '1.0.0'}
      )
    ).rejects.toThrow(/already published differently/)
    expect(
      readFileSync(join(mirror(), 'owner', 'repo', SHA, 'plugin.js'), 'utf8')
    ).toBe(CODE)
  })

  it("refuses a release that changes the plugin's key", async () => {
    await publish('p1')
    await expect(
      publish(
        'p2',
        {manifestData: manifest({key: 'other', version: '2.0.0'})},
        {tag: 'v2.0.0', sha: SHA2}
      )
    ).rejects.toThrow(/differs from the plugin's key "demo"/)
  })

  it('refuses a key another plugin on the mirror has', async () => {
    await publish('p1')
    await expect(publish('p2', {}, {repo: 'other/repo'})).rejects.toThrow(
      /already used by owner\/repo/
    )
  })

  it.each([
    [{repo: '../escape'}],
    [{repo: 'owner/..'}],
    [{repo: 'owner/.'}],
    [{repo: '-owner/repo'}],
    [{repo: 'owner/repo/x'}],
    [{sha: 'main'}],
  ])('refuses %j', async overrides => {
    await expect(publish('p', {}, overrides)).rejects.toThrow()
  })
})

describe('the listing', () => {
  it('reads repositories, also as plain strings', () => {
    expect(
      readListing({plugins: [{repo: 'a/one'}, 'b/two', {repo: 'c/.github'}]})
    ).toEqual(['a/one', 'b/two', 'c/.github'])
  })

  it.each([
    [{plugins: 'x'}, /no list/],
    [{}, /no list/],
    [{plugins: [{repo: 'nope'}]}, /invalid repo/],
    [{plugins: [{repo: '../x'}]}, /invalid repo/],
    [{plugins: ['a/one', 'A/One']}, /listed twice/],
  ])('refuses %j', (listing, error) => {
    expect(() => readListing(listing)).toThrow(error)
  })
})

describe('planning the builds', () => {
  const release = (tag, overrides = {}) => ({
    tag_name: tag,
    draft: false,
    prerelease: false,
    body: `Notes for ${tag}`,
    published_at: `2026-0${tag.slice(1, 2)}-01T00:00:00Z`,
    ...overrides,
  })

  const github = ({id = 42, fullName, releases = [], commits = {}} = {}) => ({
    repo: vi.fn(async repo => ({id, full_name: fullName ?? repo})),
    releases: vi.fn(async () => releases),
    commit: vi.fn(async (repo, tag) => commits[tag] ?? SHA),
  })

  const listing = {plugins: [{repo: 'owner/repo'}]}
  const empty = {plugins: []}

  it('builds the releases the index does not have, oldest first', async () => {
    const plan = await planReleases(
      listing,
      {
        plugins: [{id: 'owner/repo', repoId: 42, versions: [{tag: 'v1.0.0'}]}],
      },
      {
        github: github({
          releases: [release('v3.0.0'), release('v1.0.0'), release('v2.0.0')],
          commits: {'v2.0.0': SHA2, 'v3.0.0': SHA3},
        }),
      }
    )
    expect(plan.errors).toEqual([])
    expect(plan.builds).toEqual([
      {
        repo: 'owner/repo',
        repoId: 42,
        tag: 'v2.0.0',
        sha: SHA2,
        notes: 'Notes for v2.0.0',
        date: '2026-02-01T00:00:00Z',
      },
      expect.objectContaining({tag: 'v3.0.0', sha: SHA3}),
    ])
  })

  it('requires a release for a new plugin where asked', async () => {
    const options = {github: github({releases: []}), requireRelease: true}
    const plan = await planReleases(listing, empty, options)
    expect(plan.errors).toEqual(['owner/repo has no release to publish'])
    // a plugin with published versions needs no new release
    const published = await planReleases(
      listing,
      {plugins: [{id: 'owner/repo', repoId: 42, versions: [{tag: 'v1'}]}]},
      options
    )
    expect(published.errors).toEqual([])
    // without the option, a repository without releases is no error
    const lenient = await planReleases(listing, empty, {
      github: github({releases: []}),
    })
    expect(lenient.errors).toEqual([])
  })

  it('does not try a rejected release again', async () => {
    const plan = await planReleases(
      listing,
      {
        plugins: [
          {
            id: 'owner/repo',
            repoId: 42,
            versions: [],
            rejected: [{tag: 'v1.0.0', sha: SHA, reason: 'x'}],
          },
        ],
      },
      {github: github({releases: [release('v1.0.0'), release('v2.0.0')]})}
    )
    expect(plan.builds.map(b => b.tag)).toEqual(['v2.0.0'])
  })

  it('skips drafts, and pre-releases unless allowed', async () => {
    const releases = [
      release('v1.0.0', {draft: true}),
      release('v2.0.0', {prerelease: true}),
    ]
    const plan = await planReleases(listing, empty, {
      github: github({releases}),
    })
    expect(plan.builds).toEqual([])
    const withPre = await planReleases(listing, empty, {
      github: github({releases}),
      allowPrereleases: true,
    })
    expect(withPre.builds.map(b => b.tag)).toEqual(['v2.0.0'])
  })

  it("considers a repository's newest releases only", async () => {
    const releases = Array.from({length: RELEASES_PER_REPO + 3}, (_, i) =>
      release(`v1.0.${i}`, {
        published_at: `2026-01-01T00:00:${String(i).padStart(2, '0')}Z`,
      })
    )
    const plan = await planReleases(listing, empty, {
      github: github({releases}),
    })
    expect(plan.builds).toHaveLength(RELEASES_PER_REPO)
    expect(plan.builds[0].tag).toBe('v1.0.3')
  })

  it('builds at most so many releases per run', async () => {
    const plan = await planReleases(listing, empty, {
      github: github({releases: [release('v1.0.0'), release('v2.0.0')]}),
      maxBuilds: 1,
    })
    expect(plan.builds.map(b => b.tag)).toEqual(['v1.0.0'])
  })

  it('stops publishing a repository that was replaced', async () => {
    const plan = await planReleases(
      listing,
      {plugins: [{id: 'owner/repo', repoId: 7, versions: []}]},
      {github: github({releases: [release('v1.0.0')]})}
    )
    expect(plan.builds).toEqual([])
    expect(plan.errors[0]).toMatch(/owner\/repo is a different repository/)
  })

  it('stops publishing a repository that was renamed or moved', async () => {
    const plan = await planReleases(listing, empty, {
      github: github({fullName: 'someone/else', releases: [release('v1.0.0')]}),
    })
    expect(plan.builds).toEqual([])
    expect(plan.errors[0]).toMatch(/is now someone\/else/)
  })

  it('reports a repository it cannot read and goes on', async () => {
    const gh = github({releases: [release('v1.0.0')]})
    gh.repo.mockImplementationOnce(async () => {
      throw new Error('could not be read from GitHub (404)')
    })
    const plan = await planReleases(
      {plugins: ['gone/repo', 'owner/repo']},
      empty,
      {github: gh}
    )
    expect(plan.errors).toEqual([
      'gone/repo could not be read from GitHub (404)',
    ])
    expect(plan.builds.map(b => b.repo)).toEqual(['owner/repo'])
  })

  it.each([['--upload-pack=x'], ['a b'], ['.hidden']])(
    'refuses the release tag %s',
    async tag => {
      const plan = await planReleases(listing, empty, {
        github: github({releases: [release('v1.0.0', {tag_name: tag})]}),
      })
      expect(plan.builds).toEqual([])
      expect(plan.errors[0]).toMatch(/invalid tag/)
    }
  )

  it('refuses a tag that does not resolve', async () => {
    const gh = github({releases: [release('v1.0.0')]})
    gh.commit.mockResolvedValue(undefined)
    const plan = await planReleases(listing, empty, {github: gh})
    expect(plan.errors[0]).toMatch(/could not resolve/)
  })
})

describe('publishing a run', () => {
  const plan = {
    builds: [
      build({repo: 'a/one', tag: 'v1.0.0'}),
      build({repo: 'b/two', tag: 'v1.0.0'}),
      build({repo: 'c/three', tag: 'v1.0.0'}),
    ],
    errors: ['d/four could not be read from GitHub (404)'],
  }
  const listed = ['a/one', 'b/two', 'c/three', 'd/four']

  it('publishes what built and reports the rest', async () => {
    built('artifacts/plugin-0', {manifestData: manifest({key: 'one'})})
    // plugin-1 failed to build
    built('artifacts/plugin-2', {manifestData: '{not json'})
    const errors = await publishAll({
      mirrorDir: mirror(),
      artifactsDir: join(root, 'artifacts'),
      plan,
      listed,
    })
    expect(errors).toHaveLength(3)
    expect(errors[0]).toMatch(/d\/four/)
    expect(errors[1]).toMatch(/b\/two v1.0.0: no build/)
    const published = readIndex(mirror()).plugins.filter(
      p => p.versions.length > 0
    )
    expect(published.map(p => p.id)).toEqual(['a/one'])
  })

  it('records the releases that failed', async () => {
    built('artifacts/plugin-0', {manifestData: manifest({key: 'one'})})
    await publishAll({
      mirrorDir: mirror(),
      artifactsDir: join(root, 'artifacts'),
      plan,
      listed,
    })
    const plugins = readIndex(mirror()).plugins
    expect(plugins.find(p => p.id === 'b/two')).toEqual({
      id: 'b/two',
      repoId: 42,
      versions: [],
      rejected: [{tag: 'v1.0.0', sha: SHA, reason: 'b/two v1.0.0: no build'}],
    })
    expect(plugins.find(p => p.id === 'a/one').rejected).toBeUndefined()
  })

  it('publishes a later release after a rejected first one', async () => {
    mkdirSync(mirror())
    rejectRelease(mirror(), build({tag: 'v0.9.0'}), 'broken')
    await publish('p')
    const [plugin] = readIndex(mirror()).plugins
    expect(plugin.key).toBe('demo')
    expect(plugin.name).toBe('Demo')
    expect(plugin.versions.map(v => v.tag)).toEqual(['v1.0.0'])
    expect(plugin.rejected).toEqual([
      {tag: 'v0.9.0', sha: SHA, reason: 'broken'},
    ])
  })

  it('keeps the rejections when a release is published', async () => {
    await publish('p1')
    rejectRelease(mirror(), build({tag: 'v1.5.0', sha: SHA2}), 'broken')
    await publish(
      'p2',
      {code: `${CODE}// 2\n`, manifestData: manifest({version: '2.0.0'})},
      {tag: 'v2.0.0', sha: SHA3, date: '2026-02-01T00:00:00Z'}
    )
    const [plugin] = readIndex(mirror()).plugins
    expect(plugin.rejected.map(r => r.tag)).toEqual(['v1.5.0'])
    expect(plugin.versions.map(v => v.tag)).toEqual(['v2.0.0', 'v1.0.0'])
  })

  it('drops plugins no longer listed, freeing their key', async () => {
    await publish('old', {}, {repo: 'gone/repo'})
    built('artifacts/plugin-0')
    const errors = await publishAll({
      mirrorDir: mirror(),
      artifactsDir: join(root, 'artifacts'),
      plan: {builds: [build({repo: 'a/one'})], errors: []},
      listed: ['a/one'],
    })
    expect(errors).toEqual([])
    expect(readIndex(mirror()).plugins.map(p => p.id)).toEqual(['a/one'])
    expect(existsSync(join(mirror(), 'gone', 'repo', SHA))).toBe(true)
  })

  it('pruning keeps the files of every version', async () => {
    await publish('p')
    pruneIndex(mirror(), [])
    expect(readIndex(mirror()).plugins).toEqual([])
    expect(existsSync(join(mirror(), 'owner', 'repo', SHA, 'plugin.js'))).toBe(
      true
    )
  })
})

describe('the GitHub API', () => {
  it('reads with the token and resolves a tag to its commit', async () => {
    const fetchFn = vi.fn(async () => ({
      ok: true,
      json: async () => ({sha: SHA}),
    }))
    const api = githubApi('token', fetchFn)
    expect(await api.commit('owner/repo', 'v1.0.0/x')).toBe(SHA)
    const [url, options] = fetchFn.mock.calls[0]
    expect(url).toBe(
      'https://api.github.com/repos/owner/repo/commits/v1.0.0%2Fx'
    )
    expect(options.headers.Authorization).toBe('Bearer token')
  })

  it('reports what it could not read', async () => {
    const api = githubApi('', async () => ({ok: false, status: 404}))
    await expect(api.repo('owner/repo')).rejects.toThrow(/404/)
  })
})
