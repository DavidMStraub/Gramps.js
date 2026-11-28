import {describe, it, expect, afterEach, vi} from 'vitest'
import {LitElement} from 'lit'
import {
  getViews,
  isValidKey,
  registerPlugin,
  registerView,
  unregisterPlugin,
} from '../../src/plugins/registry.js'
import {createHost, PLUGIN_API_VERSION} from '../../src/plugins/host.js'
import {
  isLocalUrl,
  loadDevPlugin,
  loadPlugin,
  validateManifest,
} from '../../src/plugins/loader.js'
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

const deps = ({manifestData = manifest(), module = {}} = {}) => ({
  fetchManifest: vi.fn(async () => manifestData),
  importModule: vi.fn(async () => module),
})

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
  it('registers a view and fires plugins:changed', () => {
    registerPlugin('a')
    const listener = vi.fn()
    window.addEventListener('plugins:changed', listener)
    registerView('a', {name: 'hello', tag: 'a-hello-view'})
    window.removeEventListener('plugins:changed', listener)
    expect(getViews()).toEqual([{key: 'a', name: 'hello', tag: 'a-hello-view'}])
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('rejects a view of a plugin that is not registered', () => {
    expect(() => registerView('a', {name: 'hello', tag: 'a-hello'})).toThrow(
      /Unknown plugin/
    )
  })

  it.each([
    [{name: 'Hello', tag: 'a-hello'}],
    [{name: 'hello/x', tag: 'a-hello'}],
    [{name: '', tag: 'a-hello'}],
    [{name: 'hello', tag: 'b-hello'}],
    [{name: 'hello', tag: 'ab-hello'}],
    [{name: 'hello', tag: 'grampsjs-hello'}],
    [{name: 'hello', tag: 'A-Hello'}],
    [{name: 'hello', tag: 'a-hello><script'}],
    [{name: 'hello'}],
    [undefined],
  ])('rejects the invalid view %j', view => {
    registerPlugin('a')
    expect(() => registerView('a', view)).toThrow()
    expect(getViews()).toEqual([])
  })

  it('lets two plugins use the same view name', () => {
    registerPlugin('a')
    registerPlugin('b')
    registerView('a', {name: 'hello', tag: 'a-hello'})
    registerView('b', {name: 'hello', tag: 'b-hello'})
    expect(getViews().map(v => v.tag)).toEqual(['a-hello', 'b-hello'])
  })

  it('rejects a view name the plugin already uses', () => {
    registerPlugin('a')
    registerView('a', {name: 'hello', tag: 'a-hello'})
    expect(() => registerView('a', {name: 'hello', tag: 'a-other'})).toThrow(
      /already registered/
    )
  })

  it('unregisters only the given plugin', () => {
    registerPlugin('a')
    registerPlugin('b')
    registerView('a', {name: 'one', tag: 'a-one'})
    registerView('b', {name: 'two', tag: 'b-two'})
    registerView('a', {name: 'three', tag: 'a-three'})
    unregisterPlugin('a')
    expect(getViews().map(v => v.name)).toEqual(['two'])
    expect(() => registerPlugin('a')).not.toThrow()
  })
})

describe('plugin host', () => {
  it('registers views under its plugin key', () => {
    registerPlugin('a')
    const host = createHost('a')
    host.registerView({name: 'hello', tag: 'a-hello'})
    expect(getViews()[0].key).toBe('a')
    expect(host.apiVersion).toBe(PLUGIN_API_VERSION)
  })

  it('cannot be modified by the plugin', () => {
    const host = createHost('a')
    expect(() => {
      host.registerView = () => {}
    }).toThrow()
  })

  it('resolves ready() once the host elements are defined', async () => {
    await expect(createHost('a').ready()).resolves.toBeUndefined()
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
    ['plugin API', {pluginApi: PLUGIN_API_VERSION + 1}],
    ['plugin API', {pluginApi: undefined}],
  ])('rejects a bad %s', (_, overrides) => {
    expect(() => validateManifest(manifest(overrides))).toThrow()
  })

  it('rejects a missing manifest', () => {
    expect(() => validateManifest(null)).toThrow()
  })
})

describe('plugin loader', () => {
  const urls = {url: 'plugin.js', manifestUrl: 'manifest.json'}

  it('registers the plugin under its key and calls register()', async () => {
    const register = vi.fn(host => {
      host.registerView({name: 'hello', tag: 'a-hello'})
    })
    const d = deps({module: {register}})
    const result = await loadPlugin(urls, d)
    expect(result).toEqual({key: 'a', error: null})
    expect(d.fetchManifest).toHaveBeenCalledWith('manifest.json')
    expect(d.importModule).toHaveBeenCalledWith('plugin.js')
    expect(register).toHaveBeenCalledTimes(1)
    expect(getViews()).toEqual([{key: 'a', name: 'hello', tag: 'a-hello'}])
  })

  it('does not import the module when the manifest is invalid', async () => {
    const d = deps({manifestData: manifest({pluginApi: 99})})
    const result = await loadPlugin(urls, d)
    expect(result.error.message).toMatch(/plugin API/)
    expect(d.importModule).not.toHaveBeenCalled()
  })

  it('does not import a second plugin with a loaded key', async () => {
    registerPlugin('a')
    const d = deps()
    const result = await loadPlugin(urls, d)
    expect(result.error.message).toMatch(/already loaded/)
    expect(d.importModule).not.toHaveBeenCalled()
    // the plugin that was loaded first keeps its key
    expect(() => registerPlugin('a')).toThrow()
  })

  it('returns the error when the module fails to import', async () => {
    const d = deps()
    d.importModule.mockRejectedValue(new Error('404'))
    const result = await loadPlugin(urls, d)
    expect(result.error.message).toBe('404')
    expect(() => registerPlugin('a')).not.toThrow()
  })

  it('returns an error when there is no register()', async () => {
    const result = await loadPlugin(urls, deps())
    expect(result.error.message).toMatch(/register\(\)/)
  })

  it('leaves nothing registered when register() throws', async () => {
    registerPlugin('b')
    registerView('b', {name: 'other', tag: 'b-other'})
    const result = await loadPlugin(
      urls,
      deps({
        manifestData: manifest({key: 'broken'}),
        module: {
          register: async host => {
            host.registerView({name: 'first', tag: 'broken-first'})
            throw new Error('boom')
          },
        },
      })
    )
    expect(result).toMatchObject({key: 'broken', error: {message: 'boom'}})
    expect(getViews().map(v => v.name)).toEqual(['other'])
  })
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

  it('loads the manifest next to the plugin URL', async () => {
    const d = deps({
      manifestData: manifest({key: 'dev'}),
      module: {
        register: host => host.registerView({name: 'hello', tag: 'dev-hello'}),
      },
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
