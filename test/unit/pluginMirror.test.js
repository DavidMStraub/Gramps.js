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
  planBuilds,
  publishAll,
  publishPlugin,
  pruneIndex,
  readIndex,
} from '../../plugins/mirror/mirror.mjs'

const SHA = 'a'.repeat(40)
const SHA2 = 'b'.repeat(40)
const CODE = 'export function register() {}\n'

const manifest = (overrides = {}) => ({
  key: 'demo',
  name: 'Demo',
  description: 'A demo',
  version: '1.0.0',
  pluginApi: '1.0',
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

describe('publishing a plugin', () => {
  it('writes the version and lists it in index.json', async () => {
    mkdirSync(mirror())
    const entry = await publishPlugin({
      mirrorDir: mirror(),
      ...built('p'),
      id: 'owner/repo',
      sha: SHA,
    })
    const sha256 = createHash('sha256').update(CODE).digest('hex')
    expect(entry).toEqual({id: 'owner/repo', sha: SHA, sha256})
    expect(
      readFileSync(join(mirror(), 'owner', 'repo', SHA, 'plugin.js'), 'utf8')
    ).toBe(CODE)
    expect(readIndex(mirror()).plugins).toEqual([
      {id: 'owner/repo', sha: SHA, sha256, ...manifest()},
    ])
  })

  it('replaces the listed version and keeps the earlier files', async () => {
    mkdirSync(mirror())
    const publish = (sha, code) =>
      publishPlugin({
        mirrorDir: mirror(),
        ...built(sha, {code}),
        id: 'owner/repo',
        sha,
      })
    await publish(SHA, CODE)
    await publish(SHA2, `${CODE}// v2\n`)
    expect(readIndex(mirror()).plugins.map(p => p.sha)).toEqual([SHA2])
    expect(existsSync(join(mirror(), 'owner', 'repo', SHA, 'plugin.js'))).toBe(
      true
    )
  })

  it('publishes the same files again without change', async () => {
    mkdirSync(mirror())
    const args = {
      mirrorDir: mirror(),
      ...built('p'),
      id: 'owner/repo',
      sha: SHA,
    }
    await publishPlugin(args)
    await expect(publishPlugin(args)).resolves.toMatchObject({sha: SHA})
  })

  it('never changes a published version', async () => {
    mkdirSync(mirror())
    await publishPlugin({
      mirrorDir: mirror(),
      ...built('p1'),
      id: 'owner/repo',
      sha: SHA,
    })
    await expect(
      publishPlugin({
        mirrorDir: mirror(),
        ...built('p2', {code: 'export function register() { evil() }'}),
        id: 'owner/repo',
        sha: SHA,
      })
    ).rejects.toThrow(/already published differently/)
    expect(
      readFileSync(join(mirror(), 'owner', 'repo', SHA, 'plugin.js'), 'utf8')
    ).toBe(CODE)
  })

  it.each([
    [
      'an import',
      "import x from 'https://evil.example/x.js'\nexport const a = x",
    ],
    ['a dynamic import', "export const a = () => import('https://x.example')"],
  ])('refuses code with %s', async (_, code) => {
    mkdirSync(mirror())
    await expect(
      publishPlugin({
        mirrorDir: mirror(),
        ...built('p', {code}),
        id: 'owner/repo',
        sha: SHA,
      })
    ).rejects.toThrow(/must not contain import/)
  })

  it('accepts the word import inside a string', async () => {
    mkdirSync(mirror())
    await expect(
      publishPlugin({
        mirrorDir: mirror(),
        ...built('p', {code: 'export const s = \'import x from "y"\''}),
        id: 'owner/repo',
        sha: SHA,
      })
    ).resolves.toMatchObject({sha: SHA})
  })

  it.each([
    [{key: 'grampsjs'}],
    [{key: 'Bad'}],
    [{name: ''}],
    [{pluginApi: 1}],
    [{pluginApi: '1'}],
  ])('refuses the manifest %j', async overrides => {
    mkdirSync(mirror())
    await expect(
      publishPlugin({
        mirrorDir: mirror(),
        ...built('p', {manifestData: manifest(overrides)}),
        id: 'owner/repo',
        sha: SHA,
      })
    ).rejects.toThrow()
  })

  it('refuses a key another plugin on the mirror has', async () => {
    mkdirSync(mirror())
    await publishPlugin({
      mirrorDir: mirror(),
      ...built('p1'),
      id: 'owner/repo',
      sha: SHA,
    })
    await expect(
      publishPlugin({
        mirrorDir: mirror(),
        ...built('p2'),
        id: 'other/repo',
        sha: SHA,
      })
    ).rejects.toThrow(/already used by owner\/repo/)
  })

  it.each([
    [{id: '../escape'}],
    [{id: 'owner/..'}],
    [{id: 'owner/.'}],
    [{id: '-owner/repo'}],
    [{id: 'owner/repo/x'}],
    [{sha: 'main'}],
  ])('refuses %j', async overrides => {
    mkdirSync(mirror())
    await expect(
      publishPlugin({
        mirrorDir: mirror(),
        ...built('p'),
        id: 'owner/repo',
        sha: SHA,
        ...overrides,
      })
    ).rejects.toThrow()
  })
})

describe('pruning the index', () => {
  it('lists only the given plugins', async () => {
    mkdirSync(mirror())
    await publishPlugin({
      mirrorDir: mirror(),
      ...built('p1'),
      id: 'owner/repo',
      sha: SHA,
    })
    await publishPlugin({
      mirrorDir: mirror(),
      ...built('p2', {manifestData: manifest({key: 'other'})}),
      id: 'other/repo',
      sha: SHA,
    })
    pruneIndex(mirror(), ['other/repo'])
    expect(readIndex(mirror()).plugins.map(p => p.id)).toEqual(['other/repo'])
    expect(existsSync(join(mirror(), 'owner', 'repo', SHA))).toBe(true)
  })
})

describe('planning the builds', () => {
  const resolveRef = vi.fn(async () => SHA2)

  it('builds each listed commit', async () => {
    const matrix = await planBuilds(
      {
        plugins: [
          {repo: 'a/one', sha: SHA},
          {repo: 'b/two', sha: SHA2},
        ],
      },
      {resolveRef}
    )
    expect(matrix).toEqual({
      include: [
        {index: 0, repo: 'a/one', sha: SHA},
        {index: 1, repo: 'b/two', sha: SHA2},
      ],
    })
  })

  it('resolves refs only where allowed', async () => {
    const listing = {plugins: [{repo: 'a/one', ref: 'main'}]}
    await expect(planBuilds(listing, {resolveRef})).rejects.toThrow(
      /commit SHAs only/
    )
    expect(await planBuilds(listing, {allowRefs: true, resolveRef})).toEqual({
      include: [{index: 0, repo: 'a/one', sha: SHA2}],
    })
    expect(resolveRef).toHaveBeenCalledWith('a/one', 'main')
  })

  it.each([
    [{plugins: 'x'}, /no list/],
    [{}, /no list/],
    [{plugins: [{repo: 'nope'}]}, /invalid repo/],
    [{plugins: [{repo: 'a/one'}]}, /needs a sha or a ref/],
    [{plugins: [{repo: 'a/one', sha: 'main'}]}, /invalid commit SHA/],
    [
      {
        plugins: [
          {repo: 'a/one', sha: SHA},
          {repo: 'a/one', sha: SHA2},
        ],
      },
      /listed twice/,
    ],
    [{plugins: [{repo: 'a/one', ref: '--upload-pack=x'}]}, /invalid ref/],
    [{plugins: [{repo: 'a/one', ref: 'a b'}]}, /invalid ref/],
  ])('refuses the listing %j', async (listing, error) => {
    await expect(
      planBuilds(listing, {allowRefs: true, resolveRef})
    ).rejects.toThrow(error)
  })

  it('refuses a ref that does not resolve', async () => {
    await expect(
      planBuilds(
        {plugins: [{repo: 'a/one', ref: 'gone'}]},
        {allowRefs: true, resolveRef: async () => undefined}
      )
    ).rejects.toThrow(/could not resolve/)
  })
})

describe('publishing a run', () => {
  const matrix = {
    include: [
      {index: 0, repo: 'a/one', sha: SHA},
      {index: 1, repo: 'b/two', sha: SHA},
      {index: 2, repo: 'c/three', sha: SHA},
    ],
  }

  it('publishes what built and reports the rest', async () => {
    const artifacts = join(root, 'artifacts')
    built('artifacts/plugin-0', {manifestData: manifest({key: 'one'})})
    // plugin-1 failed to build
    built('artifacts/plugin-2', {manifestData: '{not json'})
    const errors = await publishAll({
      mirrorDir: mirror(),
      artifactsDir: artifacts,
      matrix,
    })
    expect(errors).toHaveLength(2)
    expect(errors[0]).toMatch(/b\/two: no build/)
    expect(readIndex(mirror()).plugins.map(p => p.id)).toEqual(['a/one'])
  })

  it('keeps the earlier version of a plugin that failed', async () => {
    mkdirSync(mirror())
    await publishPlugin({
      mirrorDir: mirror(),
      ...built('old', {manifestData: manifest({key: 'two'})}),
      id: 'b/two',
      sha: SHA2,
    })
    await publishAll({
      mirrorDir: mirror(),
      artifactsDir: join(root, 'artifacts'),
      matrix,
    })
    expect(readIndex(mirror()).plugins).toMatchObject([
      {id: 'b/two', sha: SHA2},
    ])
  })

  it('drops plugins no longer listed, freeing their key', async () => {
    mkdirSync(mirror())
    await publishPlugin({
      mirrorDir: mirror(),
      ...built('old', {manifestData: manifest({key: 'shared'})}),
      id: 'gone/repo',
      sha: SHA,
    })
    built('artifacts/plugin-0', {manifestData: manifest({key: 'shared'})})
    const errors = await publishAll({
      mirrorDir: mirror(),
      artifactsDir: join(root, 'artifacts'),
      matrix: {include: [{index: 0, repo: 'a/one', sha: SHA}]},
    })
    expect(errors).toEqual([])
    expect(readIndex(mirror()).plugins.map(p => p.id)).toEqual(['a/one'])
    expect(existsSync(join(mirror(), 'gone', 'repo', SHA))).toBe(true)
  })
})
