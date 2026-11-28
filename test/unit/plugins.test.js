import {describe, it, expect, afterEach, vi} from 'vitest'
import {LitElement} from 'lit'
import {
  getViews,
  registerView,
  unregisterPlugin,
} from '../../src/plugins/registry.js'
import {createHost, PLUGIN_API_VERSION} from '../../src/plugins/host.js'
import {
  DEV_PLUGIN_ID,
  isLocalUrl,
  loadDevPlugin,
  loadPlugin,
} from '../../src/plugins/loader.js'
import {GrampsjsPluginMixin} from '../../plugins/sdk/index.js'

const PLUGIN_IDS = ['a', 'b', 'broken', DEV_PLUGIN_ID]

afterEach(() => {
  PLUGIN_IDS.forEach(id => unregisterPlugin(id))
})

describe('plugin registry', () => {
  it('registers a view and fires plugins:changed', () => {
    const listener = vi.fn()
    window.addEventListener('plugins:changed', listener)
    registerView('a', {name: 'hello', tag: 'a-hello-view'})
    window.removeEventListener('plugins:changed', listener)
    expect(getViews()).toEqual([
      {pluginId: 'a', name: 'hello', tag: 'a-hello-view'},
    ])
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it.each([
    [{name: 'Hello', tag: 'a-hello'}],
    [{name: 'hello/x', tag: 'a-hello'}],
    [{name: '', tag: 'a-hello'}],
    [{name: 'hello', tag: 'nohyphen'}],
    [{name: 'hello', tag: 'A-Hello'}],
    [{name: 'hello', tag: 'a-hello><script'}],
    [{name: 'hello'}],
    [undefined],
  ])('rejects the invalid view %j', view => {
    expect(() => registerView('a', view)).toThrow()
    expect(getViews()).toEqual([])
  })

  it('rejects a view name that is already taken', () => {
    registerView('a', {name: 'hello', tag: 'a-hello'})
    expect(() => registerView('b', {name: 'hello', tag: 'b-hello'})).toThrow(
      /already registered/
    )
    expect(getViews().map(v => v.pluginId)).toEqual(['a'])
  })

  it('unregisters only the given plugin', () => {
    registerView('a', {name: 'one', tag: 'a-one'})
    registerView('b', {name: 'two', tag: 'b-two'})
    registerView('a', {name: 'three', tag: 'a-three'})
    unregisterPlugin('a')
    expect(getViews().map(v => v.name)).toEqual(['two'])
  })
})

describe('plugin host', () => {
  it('registers views under its plugin ID', () => {
    const host = createHost('a')
    host.registerView({name: 'hello', tag: 'a-hello'})
    expect(getViews()[0].pluginId).toBe('a')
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

describe('plugin loader', () => {
  it('calls register() with a host', async () => {
    const register = vi.fn(host => {
      host.registerView({name: 'hello', tag: 'a-hello'})
    })
    const result = await loadPlugin('a', 'url', async () => ({register}))
    expect(result).toEqual({error: null})
    expect(register).toHaveBeenCalledTimes(1)
    expect(getViews().map(v => v.name)).toEqual(['hello'])
  })

  it('returns the error when the module fails to import', async () => {
    const result = await loadPlugin('a', 'url', async () => {
      throw new Error('404')
    })
    expect(result.error.message).toBe('404')
  })

  it('returns an error when there is no register()', async () => {
    const result = await loadPlugin('a', 'url', async () => ({}))
    expect(result.error.message).toMatch(/register\(\)/)
  })

  it('leaves nothing registered when register() throws', async () => {
    registerView('b', {name: 'other', tag: 'b-other'})
    const result = await loadPlugin('broken', 'url', async () => ({
      register: async host => {
        host.registerView({name: 'first', tag: 'broken-first'})
        throw new Error('boom')
      },
    }))
    expect(result.error.message).toBe('boom')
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
    const importModule = vi.fn()
    expect(await loadDevPlugin({}, importModule)).toBeNull()
    expect(await loadDevPlugin(undefined, importModule)).toBeNull()
    expect(importModule).not.toHaveBeenCalled()
  })

  it('refuses a URL that is not local', async () => {
    const importModule = vi.fn()
    const result = await loadDevPlugin(
      {pluginDevUrl: 'https://plugins.example.org/plugin.js'},
      importModule
    )
    expect(result.error.message).toMatch(/Not a local plugin URL/)
    expect(importModule).not.toHaveBeenCalled()
  })

  it('loads a local URL as the dev plugin', async () => {
    const url = 'http://localhost:8002/plugin.js'
    const importModule = vi.fn(async () => ({
      register: host => host.registerView({name: 'hello', tag: 'dev-hello'}),
    }))
    const result = await loadDevPlugin({pluginDevUrl: url}, importModule)
    expect(result).toEqual({error: null})
    expect(importModule).toHaveBeenCalledWith(url)
    expect(getViews()[0].pluginId).toBe(DEV_PLUGIN_ID)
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
