import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest'
import {createHash} from 'node:crypto'
import {GrampsJs} from '../../src/GrampsJs.js'
import {TREE_CONFIG_PLUGINS, getTreeId, setTreeConfig} from '../../src/api.js'
import {CONSENT_STORAGE_KEY, setConsent} from '../../src/plugins/install.js'
import {
  getTriedPlugins,
  isStillAllowed,
  loadInstalledPlugin,
  pluginCodeMayRun,
} from '../../src/plugins/loader.js'
import {unregisterPlugin} from '../../src/plugins/registry.js'
import {OIDC_RETURN_PATH_KEY} from '../../src/oidc.js'

const MIRROR = 'https://mirror.example.org'
const CODE = new TextEncoder().encode('export function register() {}')
const HASH = createHash('sha256').update(CODE).digest('hex')
const config = {pluginsEnabled: true, pluginMirrors: [{url: MIRROR}]}

const entry = (overrides = {}) => ({
  mirror: MIRROR,
  id: 'owner/demo',
  sha: 'a'.repeat(40),
  sha256: HASH,
  key: 'demo',
  ...overrides,
})

const deps = () => ({
  fetchManifest: vi.fn(async () => ({
    key: 'demo',
    name: 'Demo',
    description: 'A demo',
    version: '1.0.0',
    pluginApi: '1.0',
  })),
  fetchBytes: vi.fn(async () => CODE.buffer.slice(0)),
  importBytes: vi.fn(async () => ({register: () => {}})),
  evict: vi.fn(async () => {}),
})

function makeApp() {
  const app = Object.create(GrampsJs.prototype)
  app.appState = {
    auth: {claims: {sub: 'user1'}, unpinTree: vi.fn()},
    apiGet: vi.fn(),
    cacheTreeConfig: vi.fn(),
  }
  app._historyPoller = {stop: vi.fn()}
  app._loadPage = vi.fn()
  app._handleTreeConfig = vi.fn()
  app._handleSettings = vi.fn()
  return app
}

let navigatedTo
let reload

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  navigatedTo = null
  reload = vi.fn()
  vi.spyOn(window.history, 'replaceState').mockImplementation(() => {})
  vi.stubGlobal('location', {
    pathname: '/person/I0001',
    get href() {
      return 'https://gramps.example.com/'
    },
    set href(url) {
      navigatedTo = url
    },
    reload,
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  unregisterPlugin('demo')
})

describe('loading the tree config', () => {
  it('loads the plugins with the config from the server', async () => {
    const app = makeApp()
    app._loadPlugins = vi.fn()
    app.appState.apiGet.mockResolvedValue({data: {}})
    app._loadTreeConfig()
    await vi.waitFor(() => expect(app._loadPlugins).toHaveBeenCalled())
  })

  it('loads no plugins when the request fails', async () => {
    const app = makeApp()
    app._loadPlugins = vi.fn()
    app.appState.apiGet.mockResolvedValue({error: 'offline'})
    app._loadTreeConfig()
    await vi.waitFor(() => expect(app.appState.apiGet).toHaveBeenCalled())
    await Promise.resolve()
    expect(app._loadPlugins).not.toHaveBeenCalled()
  })
})

// The loader's record of tried plugins lasts as long as the page, so these
// tests run in order: first without any plugin, then with one.
describe('signing out', () => {
  it('loads no fresh page when no plugin was loaded', () => {
    expect(pluginCodeMayRun()).toBe(false)
    const app = makeApp()
    app._pluginsLoading = true
    app._pluginsSettled = true
    app._handleLogout()
    expect(navigatedTo).toBeNull()
  })

  it('loads a fresh page while plugins are still loading', () => {
    const app = makeApp()
    app._pluginsLoading = true
    app._handleLogout()
    expect(navigatedTo).toBe('/')
  })

  it('loads a fresh page once a plugin was loaded', async () => {
    await loadInstalledPlugin(entry(), config, deps())
    expect(pluginCodeMayRun()).toBe(true)
    const app = makeApp()
    app._pluginsLoading = true
    app._pluginsSettled = true
    app._handleLogout()
    expect(navigatedTo).toBe('/')
  })

  it('loads the login page after a session that ended, to return to the page', () => {
    const app = makeApp()
    app._pluginsLoading = true
    app._pluginsSettled = true
    app._handleLogout({detail: {expired: true}})
    expect(navigatedTo).toBe('/login')
    expect(sessionStorage.getItem(OIDC_RETURN_PATH_KEY)).toBe('/person/I0001')
  })

  it('leaves the navigation to the identity provider', () => {
    const app = makeApp()
    app._pluginsLoading = true
    app._pluginsSettled = true
    app._handleLogout({detail: {redirecting: true}})
    expect(navigatedTo).toBeNull()
  })
})

describe('changes from other tabs', () => {
  const allowEntry = () => {
    setTreeConfig({[TREE_CONFIG_PLUGINS]: [entry()]})
    setConsent(getTreeId(), 'user1', 'owner/demo', HASH)
  }

  beforeEach(() => {
    // the plugin was tried in the test above
    expect(getTriedPlugins()).toContainEqual(entry())
    allowEntry()
  })

  it.each([
    ['removes the plugin', () => setTreeConfig({[TREE_CONFIG_PLUGINS]: []})],
    [
      'updates the plugin',
      () =>
        setTreeConfig({
          [TREE_CONFIG_PLUGINS]: [entry({sha256: 'b'.repeat(64)})],
        }),
    ],
  ])('reload the page when another tab %s', (_, change) => {
    change()
    makeApp()._handleStorage({key: 'grampsjs_tree_config'})
    expect(reload).toHaveBeenCalled()
  })

  it('reload the page when another tab withdraws consent', () => {
    setConsent(getTreeId(), 'user1', 'owner/demo', null)
    makeApp()._handleStorage({key: CONSENT_STORAGE_KEY})
    expect(reload).toHaveBeenCalled()
  })

  it('do not reload the page for a change that leaves the plugin', () => {
    setTreeConfig({
      [TREE_CONFIG_PLUGINS]: [entry(), entry({id: 'other/x', key: 'x'})],
    })
    const app = makeApp()
    app._handleStorage({key: 'grampsjs_tree_config'})
    expect(reload).not.toHaveBeenCalled()
    expect(app._handleTreeConfig).toHaveBeenCalled()
  })
})

describe('isStillAllowed', () => {
  const treeConfig = {[TREE_CONFIG_PLUGINS]: [entry()]}
  const consent = {'owner/demo': HASH}

  it('holds while the same file is installed and consented to', () => {
    expect(isStillAllowed(entry(), treeConfig, consent)).toBe(true)
  })

  it.each([
    ['removed', {}, consent],
    [
      'built differently',
      {[TREE_CONFIG_PLUGINS]: [entry({sha256: 'b'.repeat(64)})]},
      consent,
    ],
    ['without consent', treeConfig, {}],
  ])('fails once %s', (_, tc, c) => {
    expect(isStillAllowed(entry(), tc, c)).toBe(false)
  })
})
