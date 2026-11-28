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
  mirrorName,
  parseIndex,
  removePatch,
  setConsent,
} from '../../src/plugins/install.js'
import {PLUGIN_API_VERSION} from '../../src/plugins/host.js'

const SHA = 'a'.repeat(40)
const SHA256 = 'b'.repeat(64)
const MIRROR = 'https://mirror.example.org'

const indexEntry = (overrides = {}) => ({
  id: 'owner/repo',
  sha: SHA,
  sha256: SHA256,
  key: 'demo',
  name: 'Demo',
  description: 'A demo',
  version: '1.0.0',
  pluginApi: PLUGIN_API_VERSION,
  ...overrides,
})

const installed = (overrides = {}) => {
  const {pluginApi, ...entry} = indexEntry(overrides)
  return {mirror: MIRROR, ...entry}
}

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
  it('keeps the plugins this app can load, with their mirror', () => {
    const plugins = parseIndex(
      {plugins: [indexEntry({extra: 'dropped'})]},
      `${MIRROR}/`
    )
    expect(plugins).toEqual([installed()])
  })

  it.each([
    [{pluginApi: '2.0'}],
    [{pluginApi: 1}],
    [{key: 'grampsjs'}],
    [{key: 'Bad'}],
    [{sha: 'main'}],
    [{sha256: 'x'}],
    [{id: 'norepo'}],
    [{name: 5}],
    [{description: undefined}],
  ])('drops the plugin %j', overrides => {
    expect(parseIndex({plugins: [indexEntry(overrides)]}, MIRROR)).toEqual([])
  })

  it.each([[null], [{}], [{plugins: 'x'}]])(
    'reads the index %j as empty',
    data => {
      expect(parseIndex(data, MIRROR)).toEqual([])
    }
  )

  it("fetches the mirror's index.json", async () => {
    const fetchJson = vi.fn(async () => ({plugins: [indexEntry()]}))
    expect(await fetchIndex(`${MIRROR}/`, fetchJson)).toEqual([installed()])
    expect(fetchJson).toHaveBeenCalledWith(`${MIRROR}/index.json`)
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

  it('refuses a key another installed plugin has', () => {
    const treeConfig = {[TREE_CONFIG_PLUGINS]: [installed()]}
    expect(() =>
      installPatch(treeConfig, installed({id: 'fork/repo'}))
    ).toThrow(/already used by owner\/repo/)
  })

  it('removes a plugin and its menu entries', () => {
    const other = installed({id: 'other/repo', key: 'other'})
    const treeConfig = {
      [TREE_CONFIG_PLUGINS]: [installed(), other],
      [TREE_CONFIG_PLUGIN_MENU]: ['demo/main', 'other/main', 'demos/main'],
    }
    expect(removePatch(treeConfig, 'owner/repo')).toEqual({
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
    setConsent('tree1', 'user1', 'owner/repo', SHA)
    expect(getConsent('tree1', 'user1')).toEqual({'owner/repo': SHA})
    expect(getConsent('tree1', 'user2')).toEqual({})
    expect(getConsent('tree2', 'user1')).toEqual({})
  })

  it('applies to one version only', () => {
    setConsent('tree1', 'user1', 'owner/repo', SHA)
    const consent = getConsent('tree1', 'user1')
    expect(hasConsent(installed(), consent)).toBe(true)
    expect(hasConsent(installed({sha: 'c'.repeat(40)}), consent)).toBe(false)
    expect(hasConsent(installed({id: 'other/repo'}), consent)).toBe(false)
    expect(hasConsent(installed(), undefined)).toBe(false)
  })

  it('can be withdrawn', () => {
    setConsent('tree1', 'user1', 'owner/repo', SHA)
    setConsent('tree1', 'user1', 'other/repo', SHA)
    setConsent('tree1', 'user1', 'owner/repo', null)
    expect(getConsent('tree1', 'user1')).toEqual({'other/repo': SHA})
  })

  it('survives broken storage', () => {
    localStorage.setItem('grampsjs_plugin_consent', '{not json')
    expect(getConsent('tree1', 'user1')).toEqual({})
    setConsent('tree1', 'user1', 'owner/repo', SHA)
    expect(getConsent('tree1', 'user1')).toEqual({'owner/repo': SHA})
  })
})
