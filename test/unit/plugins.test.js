import {describe, it, expect, afterEach, vi} from 'vitest'
import {LitElement} from 'lit'
import {createHash} from 'node:crypto'
import {
  getCards,
  getPlugins,
  getViews,
  isValidKey,
  registerCard,
  registerPlugin,
  registerView,
  setTranslations,
  translate,
  unregisterPlugin,
} from '../../src/plugins/registry.js'
import {
  createHost,
  isCompatibleApi,
  PLUGIN_API_VERSION,
} from '../../src/plugins/host.js'
import {
  evictPublished,
  fetchPublished,
  isLocalUrl,
  loadDevPlugin,
  loadInstalledPlugin,
  loadMirrorPlugin,
  canLoadPlugins,
  loadTreePlugins,
  sha256Hex,
  validateManifest,
} from '../../src/plugins/loader.js'
import {TREE_CONFIG_PLUGINS} from '../../src/api.js'
import {isTrustedMirror} from '../../src/plugins/install.js'
import {GrampsjsPluginMixin} from '../../plugins/sdk/index.js'

const KEYS = ['a', 'b', 'broken', 'dev']

afterEach(() => {
  KEYS.forEach(key => unregisterPlugin(key))
})

const manifest = (overrides = {}) => ({
  key: 'a',
  name: 'A',
  description: 'A plugin',
  version: '1.0.0',
  pluginApi: PLUGIN_API_VERSION,
  ...overrides,
})

const CODE = new TextEncoder().encode('export function register() {}')
const CODE_SHA256 = createHash('sha256').update(CODE).digest('hex')
const SHA = 'a'.repeat(40)
const MIRROR = 'https://mirror.example.org'

const entry = (overrides = {}) => ({
  mirror: MIRROR,
  id: 'owner/repo',
  sha: SHA,
  sha256: CODE_SHA256,
  ...overrides,
})

// `module` is what importing the code gives
const deps = ({manifestData = manifest(), module = {}, code = CODE} = {}) => ({
  fetchManifest: vi.fn(async () => manifestData),
  fetchBytes: vi.fn(async () => code.buffer.slice(0)),
  importModule: vi.fn(async () => module),
  importBytes: vi.fn(async () => module),
  evict: vi.fn(async () => {}),
})

// A Cache API stand-in holding responses by URL
function fakeCacheStorage() {
  const entries = new Map()
  const cache = {
    match: vi.fn(async url => entries.get(url)?.clone()),
    put: vi.fn(async (url, response) => {
      entries.set(url, response)
    }),
    delete: vi.fn(async url => entries.delete(url)),
  }
  return {entries, cache, open: vi.fn(async () => cache)}
}

const view = (name, tag, extra = {}) => ({name, tag, title: 'T', ...extra})

describe('plugin keys', () => {
  it.each([
    ['a', true],
    ['dna-stats', true],
    ['stats2', true],
    ['x'.repeat(32), true],
    ['x'.repeat(33), false],
    ['Dna', false],
    ['2dna', false],
    ['dna--stats', false],
    ['dna-', false],
    ['dna_stats', false],
    ['owner/repo', false],
    ['grampsjs', false],
    ['md', false],
    ['mwc', false],
    ['wa', false],
    ['', false],
    [undefined, false],
  ])('isValidKey(%j) is %s', (key, expected) => {
    expect(isValidKey(key)).toBe(expected)
  })

  it('rejects a key that is already loaded', () => {
    registerPlugin('a')
    expect(() => registerPlugin('a')).toThrow(/already loaded/)
  })
})

describe('plugin registry', () => {
  it('registers a plugin with its manifest', () => {
    registerPlugin('a', manifest())
    expect(getPlugins()).toEqual([{key: 'a', manifest: manifest()}])
  })

  it('registers a view and fires plugins:changed', () => {
    registerPlugin('a')
    const listener = vi.fn()
    window.addEventListener('plugins:changed', listener)
    registerView('a', view('hello', 'a-hello-view', {icon: 'M0 0'}))
    window.removeEventListener('plugins:changed', listener)
    expect(getViews()).toEqual([
      {
        id: 'a/hello',
        key: 'a',
        name: 'hello',
        tag: 'a-hello-view',
        title: 'T',
        icon: 'M0 0',
      },
    ])
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('rejects a view of a plugin that is not registered', () => {
    expect(() => registerView('a', view('hello', 'a-hello'))).toThrow(
      /Unknown plugin/
    )
  })

  it.each([
    [view('Hello', 'a-hello')],
    [view('hello/x', 'a-hello')],
    [view('', 'a-hello')],
    [view('hello', 'b-hello')],
    [view('hello', 'ab-hello')],
    [view('hello', 'grampsjs-hello')],
    [view('hello', 'A-Hello')],
    [view('hello', 'a-hello><script')],
    [view('hello', 'a-hello', {title: ''})],
    [view('hello', 'a-hello', {title: undefined})],
    [view('hello', 'a-hello', {icon: 5})],
    [{name: 'hello', title: 'T'}],
    [undefined],
  ])('rejects the invalid view %j', v => {
    registerPlugin('a')
    expect(() => registerView('a', v)).toThrow()
    expect(getViews()).toEqual([])
  })

  it('lets two plugins use the same view name', () => {
    registerPlugin('a')
    registerPlugin('b')
    registerView('a', view('hello', 'a-hello'))
    registerView('b', view('hello', 'b-hello'))
    expect(getViews().map(v => v.id)).toEqual(['a/hello', 'b/hello'])
  })

  it('rejects a view name the plugin already uses', () => {
    registerPlugin('a')
    registerView('a', view('hello', 'a-hello'))
    expect(() => registerView('a', view('hello', 'a-other'))).toThrow(
      /already registered/
    )
  })

  it('registers cards with the same rules as views', () => {
    registerPlugin('a')
    registerCard('a', {name: 'stats', tag: 'a-stats'})
    expect(getCards()).toEqual([
      {id: 'a/stats', key: 'a', name: 'stats', tag: 'a-stats'},
    ])
    expect(() => registerCard('a', {name: 'other', tag: 'b-other'})).toThrow()
    expect(() => registerCard('a', {name: 'stats', tag: 'a-x'})).toThrow(
      /already registered/
    )
    expect(() => registerCard('b', {name: 'x', tag: 'b-x'})).toThrow(
      /Unknown plugin/
    )
  })

  it('unregisters only the given plugin', () => {
    registerPlugin('a')
    registerPlugin('b')
    registerView('a', view('one', 'a-one'))
    registerView('b', view('two', 'b-two'))
    registerCard('a', {name: 'three', tag: 'a-three'})
    registerCard('b', {name: 'four', tag: 'b-four'})
    unregisterPlugin('a')
    expect(getViews().map(v => v.name)).toEqual(['two'])
    expect(getCards().map(c => c.name)).toEqual(['four'])
    expect(getPlugins().map(p => p.key)).toEqual(['b'])
    expect(() => registerPlugin('a')).not.toThrow()
  })
})

describe('plugin translations', () => {
  it("prefers the plugin's strings, then the app's, then the key", () => {
    registerPlugin('a')
    setTranslations('a', {de: {Hello: 'Hallo'}})
    const i18n = {lang: 'de', strings: {Hello: 'App', People: 'Personen'}}
    expect(translate('a', 'Hello', i18n)).toBe('Hallo')
    expect(translate('a', 'People', i18n)).toBe('Personen')
    expect(translate('a', 'Other', i18n)).toBe('Other')
    expect(translate('a', 'Hello', {lang: 'fr', strings: {}})).toBe('Hello')
  })

  it('works before translations are registered or i18n is set', () => {
    registerPlugin('a')
    expect(translate('a', 'Hello')).toBe('Hello')
    expect(translate('unknown', '_Hello', {})).toBe('Hello')
  })
})

describe('plugin host', () => {
  it('registers under its plugin key', () => {
    registerPlugin('a')
    const host = createHost('a')
    host.registerView(view('hello', 'a-hello'))
    host.registerCard({name: 'card', tag: 'a-card'})
    host.registerTranslations({de: {T: 'Titel'}})
    expect(getViews()[0].key).toBe('a')
    expect(getCards()[0].key).toBe('a')
    expect(translate('a', 'T', {lang: 'de'})).toBe('Titel')
    expect(host.apiVersion).toBe(PLUGIN_API_VERSION)
  })

  it('cannot be modified by the plugin', () => {
    const host = createHost('a')
    expect(() => {
      host.registerView = () => {}
    }).toThrow()
  })

  it('gives thumbnail URLs with the access token', () => {
    localStorage.setItem('access_token', 'token')
    const parse = options => {
      const url = createHost('a').getThumbnailUrl(options)
      const {pathname, searchParams} = new URL(url, 'http://localhost')
      return [pathname, Object.fromEntries(searchParams)]
    }
    expect(parse({handle: 'h1', size: 100})).toEqual([
      '/api/media/h1/thumbnail/100',
      {jwt: 'token', square: 'false'},
    ])
    // the rect of a media reference without a region
    expect(parse({handle: 'h1', size: 100, rect: []})[0]).toBe(
      '/api/media/h1/thumbnail/100'
    )
    expect(
      parse({
        handle: 'h1',
        size: 100,
        rect: [10, 20, 30, 40],
        square: true,
        checksum: 'c1',
      })
    ).toEqual([
      '/api/media/h1/cropped/10/20/30/40/thumbnail/100',
      {jwt: 'token', square: 'true', checksum: 'c1'},
    ])
    localStorage.removeItem('access_token')
  })

  it('resolves ready() once the host elements are defined', async () => {
    await expect(createHost('a').ready()).resolves.toBeUndefined()
  })
})

describe('plugin API versions', () => {
  it.each([
    ['1.0', '1.0', true],
    ['1.0', '1.3', true],
    ['1.2', '1.3', true],
    ['1.3', '1.3', true],
    ['1.10', '1.9', false],
    ['1.9', '1.10', true],
    ['1.4', '1.3', false],
    ['2.0', '1.3', false],
    ['1.0', '2.0', false],
    ['1', '1.0', false],
    [1, '1.0', false],
    ['1.0.0', '1.0', false],
    [undefined, '1.0', false],
  ])('a plugin for %j loads with %s: %s', (version, app, expected) => {
    expect(isCompatibleApi(version, app)).toBe(expected)
  })

  it("checks against this app's version by default", () => {
    expect(isCompatibleApi(PLUGIN_API_VERSION)).toBe(true)
  })
})

describe('plugin manifest', () => {
  it('accepts a complete manifest', () => {
    expect(() => validateManifest(manifest())).not.toThrow()
  })

  it.each([
    ['key', {key: 'Bad Key'}],
    ['key', {key: undefined}],
    ['name', {name: ''}],
    ['description', {description: undefined}],
    ['version', {version: 1}],
    ['plugin API', {pluginApi: '2.0'}],
    ['plugin API', {pluginApi: '1.99'}],
    ['plugin API', {pluginApi: 1}],
    ['plugin API', {pluginApi: undefined}],
  ])('rejects a bad %s', (_, overrides) => {
    expect(() => validateManifest(manifest(overrides))).toThrow()
  })

  it('rejects a missing manifest', () => {
    expect(() => validateManifest(null)).toThrow()
  })
})

describe('loading from a mirror', () => {
  it('computes the sha256 of the code', async () => {
    expect(await sha256Hex(CODE)).toBe(CODE_SHA256)
  })

  it('accepts repo names with dots', async () => {
    const d = deps({module: {register: () => {}}})
    const result = await loadMirrorPlugin(entry({id: 'owner/.github'}), d)
    expect(result).toEqual({key: 'a', error: null})
  })

  it('loads <mirror>/<id>/<sha>/ and calls register()', async () => {
    const register = vi.fn(host => host.registerView(view('hello', 'a-hello')))
    const d = deps({module: {register}})
    const result = await loadMirrorPlugin(entry({mirror: `${MIRROR}/`}), d)
    expect(result).toEqual({key: 'a', error: null})
    const base = `${MIRROR}/owner/repo/${SHA}/`
    expect(d.fetchManifest).toHaveBeenCalledWith(`${base}manifest.json`)
    expect(d.fetchBytes).toHaveBeenCalledWith(`${base}plugin.js`)
    expect(new Uint8Array(d.importBytes.mock.calls[0][0])).toEqual(CODE)
    expect(register).toHaveBeenCalledTimes(1)
    expect(getViews().map(v => v.id)).toEqual(['a/hello'])
    expect(getPlugins()[0].manifest).toEqual(manifest())
  })

  it('refuses code that does not match the hash', async () => {
    const d = deps({code: new TextEncoder().encode('alert(1)')})
    const result = await loadMirrorPlugin(entry(), d)
    expect(result.error.message).toMatch(/does not match its hash/)
    expect(d.importBytes).not.toHaveBeenCalled()
    expect(getPlugins()).toEqual([])
  })

  it.each([
    [{id: 'no-slash'}],
    [{id: 'owner/repo/../x'}],
    [{id: '../repo'}],
    [{id: 'owner/..'}],
    [{id: 'owner/.'}],
    [{sha: 'main'}],
    [{sha: 'A'.repeat(40)}],
    [{sha256: 'abc'}],
    [{sha256: undefined}],
  ])('refuses the invalid entry %j', async overrides => {
    const d = deps()
    const result = await loadMirrorPlugin(entry(overrides), d)
    expect(result.error.message).toMatch(/Invalid plugin entry/)
    expect(d.fetchManifest).not.toHaveBeenCalled()
  })

  it('refuses a manifest whose key differs from the installed one', async () => {
    const d = deps()
    const result = await loadMirrorPlugin(entry({key: 'b'}), d)
    expect(result.error.message).toMatch(/installed as "b"/)
    expect(d.fetchBytes).not.toHaveBeenCalled()
    expect(getPlugins()).toEqual([])
  })

  it('does not fetch the code when the manifest is invalid', async () => {
    const d = deps({manifestData: manifest({pluginApi: 99})})
    const result = await loadMirrorPlugin(entry(), d)
    expect(result.error.message).toMatch(/plugin API/)
    expect(d.fetchBytes).not.toHaveBeenCalled()
  })

  it('does not fetch a second plugin with a loaded key', async () => {
    registerPlugin('a')
    const d = deps()
    const result = await loadMirrorPlugin(entry(), d)
    expect(result.error.message).toMatch(/already loaded/)
    expect(d.fetchBytes).not.toHaveBeenCalled()
    // the plugin that was loaded first keeps its key
    expect(() => registerPlugin('a')).toThrow()
  })

  it('returns the error when the code fails to load', async () => {
    const d = deps()
    d.fetchBytes.mockRejectedValue(new Error('404'))
    const result = await loadMirrorPlugin(entry(), d)
    expect(result).toMatchObject({key: 'a', error: {message: '404'}})
    expect(getPlugins()).toEqual([])
  })

  it('returns an error when there is no register()', async () => {
    const result = await loadMirrorPlugin(entry(), deps())
    expect(result.error.message).toMatch(/register\(\)/)
  })

  it('leaves nothing registered when register() throws', async () => {
    registerPlugin('b')
    registerView('b', view('other', 'b-other'))
    const result = await loadMirrorPlugin(
      entry(),
      deps({
        module: {
          register: async host => {
            host.registerView(view('first', 'a-first'))
            host.registerCard({name: 'card', tag: 'a-card'})
            throw new Error('boom')
          },
        },
      })
    )
    expect(result).toMatchObject({key: 'a', error: {message: 'boom'}})
    expect(getViews().map(v => v.id)).toEqual(['b/other'])
    expect(getCards()).toEqual([])
  })
})

describe('kept copies of published files', () => {
  const url = `${MIRROR}/owner/repo/${SHA}/plugin.js`

  it('fetches a file once and then uses the kept copy', async () => {
    const cacheStorage = fakeCacheStorage()
    const fetchFn = vi.fn(async () => new Response('code'))
    const first = await fetchPublished(url, {cacheStorage, fetchFn})
    const second = await fetchPublished(url, {cacheStorage, fetchFn})
    expect(await first.text()).toBe('code')
    expect(await second.text()).toBe('code')
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })

  it('does not keep a failed response', async () => {
    const cacheStorage = fakeCacheStorage()
    const fetchFn = vi.fn(async () => new Response('', {status: 404}))
    await expect(fetchPublished(url, {cacheStorage, fetchFn})).rejects.toThrow(
      /404/
    )
    expect(cacheStorage.entries.size).toBe(0)
  })

  it('fetches every time without the Cache API', async () => {
    const fetchFn = vi.fn(async () => new Response('code'))
    await fetchPublished(url, {cacheStorage: undefined, fetchFn})
    await fetchPublished(url, {cacheStorage: undefined, fetchFn})
    expect(fetchFn).toHaveBeenCalledTimes(2)
    await expect(
      evictPublished([url], {cacheStorage: undefined})
    ).resolves.toBeUndefined()
  })

  it('still loads when the cache cannot be opened or written', async () => {
    const fetchFn = vi.fn(async () => new Response('code'))
    const broken = {open: vi.fn(async () => Promise.reject(new Error('no')))}
    const response = await fetchPublished(url, {cacheStorage: broken, fetchFn})
    expect(await response.text()).toBe('code')
    const full = fakeCacheStorage()
    full.cache.put.mockRejectedValue(new Error('quota'))
    const again = await fetchPublished(url, {cacheStorage: full, fetchFn})
    expect(await again.text()).toBe('code')
  })

  it('drops kept copies', async () => {
    const cacheStorage = fakeCacheStorage()
    const fetchFn = vi.fn(async () => new Response('code'))
    await fetchPublished(url, {cacheStorage, fetchFn})
    await evictPublished([url], {cacheStorage})
    await fetchPublished(url, {cacheStorage, fetchFn})
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })

  it('drops the copies of a plugin that failed to load', async () => {
    const d = deps({code: new TextEncoder().encode('alert(1)')})
    await loadMirrorPlugin(entry(), d)
    const base = `${MIRROR}/owner/repo/${SHA}/`
    expect(d.evict).toHaveBeenCalledWith([
      `${base}manifest.json`,
      `${base}plugin.js`,
    ])
  })

  it('keeps the copies of a plugin that loaded', async () => {
    const d = deps({module: {register: () => {}}})
    await loadMirrorPlugin(entry(), d)
    expect(d.evict).not.toHaveBeenCalled()
  })
})

describe('loading the tree plugins', () => {
  const config = {pluginsEnabled: true, pluginMirrors: [{url: MIRROR}]}
  const treeConfig = {[TREE_CONFIG_PLUGINS]: [entry()]}
  const permissions = {canViewOtherTree: false}
  const consent = {'owner/repo': CODE_SHA256, 'other/repo': CODE_SHA256}

  it.each([
    [MIRROR, true],
    [`${MIRROR}/`, true],
    ['https://other.example.org', false],
    [`${MIRROR}.evil.example`, false],
    [undefined, false],
  ])('isTrustedMirror(%s) is %s', (url, expected) => {
    expect(isTrustedMirror(url, [{url: `${MIRROR}/`}])).toBe(expected)
  })

  it('loads the plugins the tree config lists', async () => {
    const d = deps({module: {register: () => {}}})
    const results = await loadTreePlugins(
      {treeConfig, permissions, consent, config},
      d
    )
    expect(results).toEqual([{key: 'a', error: null}])
  })

  it('loads plugins unless the config turns them off', async () => {
    const d = deps()
    const results = await loadTreePlugins(
      {
        treeConfig,
        permissions,
        consent,
        config: {...config, pluginsEnabled: false},
      },
      d
    )
    expect(results).toEqual([])
    expect(d.fetchManifest).not.toHaveBeenCalled()
    expect(canLoadPlugins(permissions, {})).toBe(true)
    expect(canLoadPlugins(permissions, {pluginsEnabled: false})).toBe(false)
  })

  it('loads nothing for roles above owner', async () => {
    const d = deps()
    const results = await loadTreePlugins(
      {treeConfig, permissions: {canViewOtherTree: true}, consent, config},
      d
    )
    expect(results).toEqual([])
    expect(d.fetchManifest).not.toHaveBeenCalled()
  })

  it('refuses entries from mirrors that are not trusted', async () => {
    const d = deps()
    const results = await loadTreePlugins(
      {
        treeConfig: {
          [TREE_CONFIG_PLUGINS]: [entry({mirror: 'https://evil.example'})],
        },
        permissions,
        consent,
        config,
      },
      d
    )
    expect(results[0].error.message).toMatch(/not from a trusted mirror/)
    expect(d.fetchManifest).not.toHaveBeenCalled()
  })

  it('trusts the official mirror when none are configured', async () => {
    const d = deps({module: {register: () => {}}})
    const results = await loadTreePlugins(
      {
        treeConfig: {
          [TREE_CONFIG_PLUGINS]: [
            entry({mirror: 'https://plugins.grampsweb.org'}),
          ],
        },
        permissions,
        consent,
        config: {},
      },
      d
    )
    expect(results).toEqual([{key: 'a', error: null}])
  })

  it('rejects the later of two plugins with the same key', async () => {
    const d = deps({module: {register: () => {}}})
    const results = await loadTreePlugins(
      {
        treeConfig: {
          [TREE_CONFIG_PLUGINS]: [entry(), entry({id: 'other/repo'})],
        },
        permissions,
        consent,
        config,
      },
      d
    )
    expect(results[0]).toEqual({key: 'a', error: null})
    expect(results[1].error.message).toMatch(/already loaded/)
  })

  it('loads only the plugins the user consented to', async () => {
    const d = deps({module: {register: () => {}}})
    const results = await loadTreePlugins(
      {
        treeConfig: {
          [TREE_CONFIG_PLUGINS]: [
            entry(),
            entry({id: 'other/repo', sha256: 'b'.repeat(64)}),
            entry({id: 'third/repo'}),
          ],
        },
        permissions,
        consent,
        config,
      },
      d
    )
    // other/repo has consent for another file, third/repo none
    expect(results).toEqual([{key: 'a', error: null}])
    expect(d.fetchManifest).toHaveBeenCalledTimes(1)
  })

  it('refuses to load a single plugin from an untrusted mirror', async () => {
    const d = deps()
    const result = await loadInstalledPlugin(
      entry({mirror: 'https://evil.example'}),
      config,
      d
    )
    expect(result.error.message).toMatch(/not from a trusted mirror/)
    expect(d.fetchManifest).not.toHaveBeenCalled()
    const ok = await loadInstalledPlugin(
      entry(),
      config,
      deps({module: {register: () => {}}})
    )
    expect(ok).toEqual({key: 'a', error: null})
  })

  it('refuses a version its mirror withdrew, before fetching it', async () => {
    const d = {
      ...deps(),
      getWithdrawn: vi.fn(async () => [
        {
          id: 'owner/repo',
          version: '1.0.0',
          reason: 'Deletes notes',
          sha256: [CODE_SHA256],
        },
      ]),
    }
    const result = await loadInstalledPlugin(entry({name: 'Demo'}), config, d)
    expect(d.getWithdrawn).toHaveBeenCalledWith(MIRROR)
    expect(result.error.message).toMatch(/withdrawn: Deletes notes/)
    expect(d.fetchManifest).not.toHaveBeenCalled()
    expect(d.fetchBytes).not.toHaveBeenCalled()
  })

  it('loads a version its mirror did not withdraw', async () => {
    const d = {
      ...deps({module: {register: () => {}}}),
      getWithdrawn: vi.fn(async () => [
        {
          id: 'owner/repo',
          reason: 'Old',
          version: '0.9.0',
          sha256: ['e'.repeat(64)],
        },
      ]),
    }
    expect(await loadInstalledPlugin(entry(), config, d)).toEqual({
      key: 'a',
      error: null,
    })
  })

  it('loads nothing without consent', async () => {
    const d = deps()
    expect(await loadTreePlugins({treeConfig, permissions, config}, d)).toEqual(
      []
    )
    expect(d.fetchManifest).not.toHaveBeenCalled()
  })

  it.each([[{}], [{[TREE_CONFIG_PLUGINS]: 'x'}], [undefined]])(
    'loads nothing for the tree config %j',
    async tc => {
      expect(
        await loadTreePlugins(
          {treeConfig: tc, permissions, consent, config},
          deps()
        )
      ).toEqual([])
    }
  )
})

describe('developer mode', () => {
  it.each([
    ['http://localhost:8002/plugin.js', true],
    ['https://localhost/plugin.js', true],
    ['http://127.0.0.1:8002/plugin.js', true],
    ['http://[::1]:8002/plugin.js', true],
    ['http://localhost.example.com/plugin.js', false],
    ['https://plugins.example.org/plugin.js', false],
    ['file:///home/me/plugin.js', false],
    ['not a url', false],
  ])('isLocalUrl(%s) is %s', (url, expected) => {
    expect(isLocalUrl(url)).toBe(expected)
  })

  it('does nothing without pluginDevUrl', async () => {
    const d = deps()
    expect(await loadDevPlugin({}, d)).toBeNull()
    expect(await loadDevPlugin(undefined, d)).toBeNull()
    expect(d.fetchManifest).not.toHaveBeenCalled()
  })

  it('refuses a URL that is not local', async () => {
    const d = deps()
    const result = await loadDevPlugin(
      {pluginDevUrl: 'https://plugins.example.org/plugin.js'},
      d
    )
    expect(result.error.message).toMatch(/Not a local plugin URL/)
    expect(d.fetchManifest).not.toHaveBeenCalled()
  })

  it('imports the URL directly, with the manifest next to it', async () => {
    const d = deps({
      manifestData: manifest({key: 'dev'}),
      module: {register: host => host.registerView(view('hello', 'dev-hello'))},
    })
    const result = await loadDevPlugin(
      {pluginDevUrl: 'http://localhost:8002/dist/plugin.js'},
      d
    )
    expect(result).toEqual({key: 'dev', error: null})
    expect(d.fetchManifest).toHaveBeenCalledWith(
      'http://localhost:8002/dist/manifest.json'
    )
    expect(d.importModule).toHaveBeenCalledWith(
      'http://localhost:8002/dist/plugin.js'
    )
    expect(d.fetchBytes).not.toHaveBeenCalled()
  })
})

describe('plugin SDK mixin', () => {
  class TestElement extends GrampsjsPluginMixin(LitElement) {
    static get translations() {
      return {de: {Hello: 'Hallo', 'Hi %s': 'Hallo %s'}}
    }
  }
  window.customElements.define('test-plugin-sdk-element', TestElement)

  const create = i18n => {
    const el = new TestElement()
    el.appState = {i18n}
    return el
  }

  it("prefers the plugin's own translation", () => {
    const el = create({lang: 'de', strings: {Hello: 'App-Hallo'}})
    expect(el._('Hello')).toBe('Hallo')
    expect(el._('Hi %s', 'Ada')).toBe('Hallo Ada')
  })

  it("falls back to the app's strings, then to the key", () => {
    const el = create({lang: 'fr', strings: {People: 'Personnes'}})
    expect(el._('People')).toBe('Personnes')
    expect(el._('Hello')).toBe('Hello')
  })

  it('strips the mnemonic underscore', () => {
    const el = create({lang: 'en', strings: {_People: '_People'}})
    expect(el._('_People')).toBe('People')
  })

  it('translates with a context, falling back to the plain string', () => {
    const el = create({
      lang: 'de',
      strings: {'person\u0004Name': 'Personenname', Place: 'Ort'},
    })
    expect(el._p('person', 'Name')).toBe('Personenname')
    expect(el._p('place', 'Place')).toBe('Ort')
  })

  it('returns the key before appState is set', () => {
    const el = new TestElement()
    expect(el._('Hello')).toBe('Hello')
    expect(el._(undefined)).toBe('')
  })
})
