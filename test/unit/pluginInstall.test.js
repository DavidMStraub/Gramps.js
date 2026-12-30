import {describe, it, expect, beforeEach, vi} from 'vitest'
import {TREE_CONFIG_PLUGINS, TREE_CONFIG_PLUGIN_MENU} from '../../src/api.js'
import {
  DEFAULT_PLUGIN_MIRRORS,
  fetchIndex,
  getConsent,
  getInstalled,
  getMirrors,
  hasConsent,
  installPatch,
  localized,
  mirrorName,
  newerReleases,
  fetchWithdrawn,
  findWithdrawal,
  parseIndex,
  parseWithdrawn,
  removePatch,
  setConsent,
} from '../../src/plugins/install.js'
import {PLUGIN_API_VERSION} from '../../src/plugins/host.js'

const SHA = 'a'.repeat(40)
const SHA2 = 'c'.repeat(40)
const SHA3 = 'e'.repeat(40)
const SHA256 = 'b'.repeat(64)
const MIRROR = 'https://mirror.example.org'

const DATE = '2026-01-01T00:00:00Z'

// a version as the mirror's index.json lists it
const indexVersion = (overrides = {}) => ({
  version: '1.0.0',
  tag: 'v1.0.0',
  sha: SHA,
  sha256: SHA256,
  pluginApi: PLUGIN_API_VERSION,
  date: DATE,
  notes: 'First release',
  ...overrides,
})

const indexPlugin = (overrides = {}, versions = [indexVersion()]) => ({
  id: 'owner/repo',
  repoId: 1,
  key: 'demo',
  name: 'Demo',
  description: 'A demo',
  versions,
  ...overrides,
})

// a plugin as the tree config keeps it
const installed = (overrides = {}) => ({
  mirror: MIRROR,
  id: 'owner/repo',
  sha: SHA,
  sha256: SHA256,
  key: 'demo',
  name: 'Demo',
  description: 'A demo',
  version: '1.0.0',
  ...overrides,
})

const release = (version, sha, notes = '') => ({
  version,
  sha,
  date: DATE,
  notes,
})

describe('mirrors', () => {
  it('defaults to the official mirror', () => {
    expect(getMirrors(undefined)).toBe(DEFAULT_PLUGIN_MIRRORS)
    expect(getMirrors({})).toBe(DEFAULT_PLUGIN_MIRRORS)
    const mirrors = [{name: 'Local', url: 'http://localhost:8003'}]
    expect(getMirrors({pluginMirrors: mirrors})).toBe(mirrors)
    expect(getMirrors({pluginMirrors: []})).toEqual([])
  })

  it('names a mirror by its config entry, or by its URL', () => {
    const mirrors = [{name: 'Local', url: 'http://localhost:8003/'}]
    expect(mirrorName('http://localhost:8003', mirrors)).toBe('Local')
    expect(mirrorName('https://other.example/', mirrors)).toBe(
      'https://other.example'
    )
  })
})

describe('mirror index', () => {
  it('offers the newest version this app can load, with its releases', () => {
    const [plugin] = parseIndex(
      {
        plugins: [
          indexPlugin({extra: 'dropped'}, [
            indexVersion({version: '3.0.0', sha: SHA3, pluginApi: '2.0'}),
            indexVersion({version: '2.0.0', sha: SHA2, notes: 'Second'}),
            indexVersion(),
          ]),
        ],
      },
      `${MIRROR}/`
    )
    expect(plugin).toEqual({
      ...installed({sha: SHA2, version: '2.0.0'}),
      releases: [
        release('2.0.0', SHA2, 'Second'),
        release('1.0.0', SHA, 'First release'),
      ],
    })
  })

  it.each([
    [{pluginApi: '2.0'}],
    [{pluginApi: 1}],
    [{sha: 'main'}],
    [{sha256: 'x'}],
    [{version: 1}],
  ])('drops the version %j', overrides => {
    const [plugin] = parseIndex(
      {
        plugins: [
          indexPlugin({}, [
            indexVersion({version: '2.0.0', sha: SHA2, ...overrides}),
            indexVersion(),
          ]),
        ],
      },
      MIRROR
    )
    expect(plugin.version).toBe('1.0.0')
    expect(plugin.releases).toHaveLength(1)
  })

  it.each([
    [{key: 'grampsjs'}],
    [{key: 'Bad'}],
    [{id: 'norepo'}],
    [{id: '../x'}],
    [{name: 5}],
    [{description: undefined}],
    [{versions: []}],
    [{versions: 'x'}],
    [{versions: [indexVersion({pluginApi: '2.0'})]}],
  ])('drops the plugin %j', overrides => {
    expect(parseIndex({plugins: [indexPlugin(overrides)]}, MIRROR)).toEqual([])
  })

  it('keeps notes and dates as text', () => {
    const [plugin] = parseIndex(
      {plugins: [indexPlugin({}, [indexVersion({notes: 5, date: null})])]},
      MIRROR
    )
    expect(plugin.releases).toEqual([
      {version: '1.0.0', sha: SHA, date: '', notes: ''},
    ])
  })

  it.each([[null], [{}], [{plugins: 'x'}]])(
    'reads the index %j as empty',
    data => {
      expect(parseIndex(data, MIRROR)).toEqual([])
    }
  )

  it("fetches the mirror's index.json", async () => {
    const fetchJson = vi.fn(async () => ({plugins: [indexPlugin()]}))
    const [plugin] = await fetchIndex(`${MIRROR}/`, fetchJson)
    expect(plugin.sha).toBe(SHA)
    expect(fetchJson).toHaveBeenCalledWith(`${MIRROR}/index.json`)
  })
})

describe('newer releases', () => {
  const plugin = {
    releases: [
      release('3.0.0', SHA3),
      release('2.0.0', SHA2),
      release('1.0.0', SHA),
    ],
  }

  it('are the ones after the installed version', () => {
    expect(newerReleases(plugin, installed()).map(r => r.version)).toEqual([
      '3.0.0',
      '2.0.0',
    ])
    expect(
      newerReleases(plugin, installed({sha: SHA3})).map(r => r.version)
    ).toEqual([])
  })

  it('are just the newest when the installed version is not listed', () => {
    expect(
      newerReleases(plugin, installed({sha: 'd'.repeat(40)})).map(
        r => r.version
      )
    ).toEqual(['3.0.0'])
    expect(newerReleases({}, installed())).toEqual([])
  })
})

describe('installing', () => {
  it('reads only valid entries from the tree config', () => {
    const treeConfig = {
      [TREE_CONFIG_PLUGINS]: [installed(), {id: 'x'}, null],
    }
    expect(getInstalled(treeConfig)).toEqual([installed()])
    expect(getInstalled({[TREE_CONFIG_PLUGINS]: 'x'})).toEqual([])
    expect(getInstalled(undefined)).toEqual([])
  })

  it('adds a plugin', () => {
    const other = installed({id: 'other/repo', key: 'other'})
    expect(installPatch({[TREE_CONFIG_PLUGINS]: [other]}, installed())).toEqual(
      {[TREE_CONFIG_PLUGINS]: [other, installed()]}
    )
  })

  it('replaces the installed version in place', () => {
    const other = installed({id: 'other/repo', key: 'other'})
    const update = installed({sha: 'c'.repeat(40), version: '2.0.0'})
    expect(
      installPatch({[TREE_CONFIG_PLUGINS]: [installed(), other]}, update)
    ).toEqual({[TREE_CONFIG_PLUGINS]: [update, other]})
  })

  it('keeps the plugin without its releases', () => {
    const offered = {...installed(), releases: [release('1.0.0', SHA, 'x')]}
    expect(installPatch({}, offered)).toEqual({
      [TREE_CONFIG_PLUGINS]: [installed()],
    })
  })

  it('refuses a key another installed plugin has', () => {
    const treeConfig = {[TREE_CONFIG_PLUGINS]: [installed()]}
    expect(() =>
      installPatch(treeConfig, installed({id: 'fork/repo'}))
    ).toThrow(/already used by owner\/repo/)
  })

  it('removes a plugin, its menu entries and its configuration', () => {
    const other = installed({id: 'other/repo', key: 'other'})
    const treeConfig = {
      [TREE_CONFIG_PLUGINS]: [installed(), other],
      [TREE_CONFIG_PLUGIN_MENU]: ['demo/main', 'other/main', 'demos/main'],
      'plugin.demo': {a: 1},
      'plugin.other': {b: 2},
    }
    const patch = removePatch(treeConfig, 'owner/repo')
    expect(JSON.parse(JSON.stringify({...treeConfig, ...patch}))).toEqual({
      'plugin.other': {b: 2},
      [TREE_CONFIG_PLUGINS]: [other],
      [TREE_CONFIG_PLUGIN_MENU]: ['other/main', 'demos/main'],
    })
  })
})

describe('consent', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('is kept per tree and user', () => {
    setConsent('tree1', 'user1', 'owner/repo', SHA256)
    expect(getConsent('tree1', 'user1')).toEqual({'owner/repo': SHA256})
    expect(getConsent('tree1', 'user2')).toEqual({})
    expect(getConsent('tree2', 'user1')).toEqual({})
  })

  it('applies to one plugin file only', () => {
    setConsent('tree1', 'user1', 'owner/repo', SHA256)
    const consent = getConsent('tree1', 'user1')
    expect(hasConsent(installed(), consent)).toBe(true)
    // another version, or another build of the same commit
    expect(
      hasConsent(installed({sha: SHA2, sha256: 'd'.repeat(64)}), consent)
    ).toBe(false)
    expect(hasConsent(installed({sha256: 'd'.repeat(64)}), consent)).toBe(false)
    expect(hasConsent(installed({id: 'other/repo'}), consent)).toBe(false)
    expect(
      hasConsent(installed({sha256: undefined}), {'owner/repo': undefined})
    ).toBe(false)
    expect(hasConsent(installed(), undefined)).toBe(false)
  })

  it('can be withdrawn', () => {
    setConsent('tree1', 'user1', 'owner/repo', SHA256)
    setConsent('tree1', 'user1', 'other/repo', SHA256)
    setConsent('tree1', 'user1', 'owner/repo', null)
    expect(getConsent('tree1', 'user1')).toEqual({'other/repo': SHA256})
  })

  it('survives broken storage', () => {
    localStorage.setItem('grampsjs_plugin_consent', '{not json')
    expect(getConsent('tree1', 'user1')).toEqual({})
    setConsent('tree1', 'user1', 'owner/repo', SHA256)
    expect(getConsent('tree1', 'user1')).toEqual({'owner/repo': SHA256})
  })
})

describe('withdrawals', () => {
  const OTHER = 'd'.repeat(64)

  it('leaves withdrawn versions out of the index', () => {
    const [plugin] = parseIndex(
      {
        plugins: [
          indexPlugin({}, [
            indexVersion({
              version: '2.0.0',
              sha: SHA2,
              sha256: OTHER,
              withdrawn: 'Broken',
            }),
            indexVersion(),
          ]),
        ],
      },
      MIRROR
    )
    expect(plugin.version).toBe('1.0.0')
    expect(plugin.releases.map(r => r.version)).toEqual(['1.0.0'])
  })

  it('offers no plugin whose every version is withdrawn', () => {
    expect(
      parseIndex(
        {plugins: [indexPlugin({}, [indexVersion({withdrawn: 'Abandoned'})])]},
        MIRROR
      )
    ).toEqual([])
  })

  it('reads withdrawn.json and drops invalid entries', () => {
    expect(
      parseWithdrawn({
        withdrawn: [
          {
            id: 'owner/repo',
            version: '1.0.0',
            reason: 'Broken',
            sha256: [SHA256, 'x'],
          },
          {id: 'owner/repo', reason: 'Abandoned', sha256: []},
          {id: '../x', reason: 'x', sha256: []},
          {id: 'a/b', sha256: []},
        ],
      })
    ).toEqual([
      {id: 'owner/repo', version: '1.0.0', reason: 'Broken', sha256: [SHA256]},
      {id: 'owner/repo', reason: 'Abandoned', sha256: []},
    ])
    expect(parseWithdrawn(null)).toEqual([])
  })

  it('matches a withdrawn version by its hash', () => {
    const withdrawn = [
      {id: 'owner/repo', version: '1.0.0', reason: 'Broken', sha256: [SHA256]},
    ]
    expect(findWithdrawal(installed(), withdrawn)?.reason).toBe('Broken')
    // a version field in the tree config does not change the hash
    expect(
      findWithdrawal(installed({version: '9.9.9'}), withdrawn)
    ).toBeDefined()
    expect(
      findWithdrawal(installed({sha256: OTHER}), withdrawn)
    ).toBeUndefined()
    expect(
      findWithdrawal(installed({id: 'other/repo'}), withdrawn)
    ).toBeUndefined()
  })

  it('matches every version of a withdrawn plugin', () => {
    const withdrawn = [{id: 'owner/repo', reason: 'Abandoned', sha256: []}]
    expect(findWithdrawal(installed({sha256: OTHER}), withdrawn)).toBeDefined()
  })

  it('withdraws nothing when withdrawn.json cannot be read', async () => {
    const fetchJson = vi.fn(async () => {
      throw new Error('404')
    })
    expect(await fetchWithdrawn(MIRROR, fetchJson)).toEqual([])
    expect(fetchJson).toHaveBeenCalledWith(`${MIRROR}/withdrawn.json`)
  })
})

describe('translations', () => {
  const translations = {de: {name: 'Vorführung', description: 'Eine Demo'}}

  it('are kept with the installed plugin', () => {
    const [plugin] = parseIndex(
      {plugins: [indexPlugin({translations})]},
      MIRROR
    )
    expect(plugin.translations).toEqual(translations)
    expect(installPatch({}, plugin)).toEqual({
      [TREE_CONFIG_PLUGINS]: [installed({translations})],
    })
  })

  it('are read without their invalid parts', () => {
    const [plugin] = parseIndex(
      {
        plugins: [
          indexPlugin({
            translations: {
              de: {name: 5, description: 'Eine Demo', extra: 'x'},
              fr: {name: ''},
              it: null,
              'pt-BR': {name: 'x'},
            },
          }),
        ],
      },
      MIRROR
    )
    expect(plugin.translations).toEqual({de: {description: 'Eine Demo'}})
  })

  it.each([[undefined], [null], ['x'], [[]], [{}], [{de: {}}]])(
    'are left out when they are %j',
    value => {
      const [plugin] = parseIndex(
        {plugins: [indexPlugin({translations: value})]},
        MIRROR
      )
      expect(plugin).not.toHaveProperty('translations')
    }
  )

  it('fall back to the base language, then to the untranslated text', () => {
    const plugin = installed({
      translations: {...translations, de_AT: {name: 'Demo AT'}},
    })
    expect(localized(plugin, 'name', 'de_AT')).toBe('Demo AT')
    expect(localized(plugin, 'description', 'de_AT')).toBe('Eine Demo')
    expect(localized(plugin, 'name', 'de')).toBe('Vorführung')
    expect(localized(plugin, 'name', 'fr')).toBe('Demo')
    expect(localized(plugin, 'name', undefined)).toBe('Demo')
    expect(localized(installed(), 'name', 'de')).toBe('Demo')
  })
})

describe('licences', () => {
  it('reads the licence from the index', () => {
    const [plugin] = parseIndex(
      {plugins: [indexPlugin({license: 'GPL-3.0'})]},
      MIRROR
    )
    expect(plugin.license).toBe('GPL-3.0')
  })

  it.each([[undefined], [''], ['<b>MIT</b>'], [42]])(
    'leaves out the licence %j',
    license => {
      const [plugin] = parseIndex({plugins: [indexPlugin({license})]}, MIRROR)
      expect(plugin).not.toHaveProperty('license')
    }
  )

  it('keeps the licence with the installed plugin', () => {
    const [plugin] = parseIndex(
      {plugins: [indexPlugin({license: 'MIT'})]},
      MIRROR
    )
    expect(installPatch({}, plugin)[TREE_CONFIG_PLUGINS][0].license).toBe('MIT')
    const [none] = parseIndex({plugins: [indexPlugin()]}, MIRROR)
    expect(installPatch({}, none)[TREE_CONFIG_PLUGINS][0]).not.toHaveProperty(
      'license'
    )
  })
})
