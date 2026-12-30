import {describe, it, expect, afterEach, beforeEach, vi} from 'vitest'
import {LitElement, html, render} from 'lit'
import '../../src/components/GrampsjsMainMenu.js'
import '../../src/components/GrampsjsTabBar.js'
import '../../src/components/GrampsjsAppBar.js'
import '../../src/views/GrampsjsViewDashboard.js'
import '../../src/views/GrampsjsViewSettingsPlugins.js'
import {getInitialAppState} from '../../src/appState.js'
import {
  TREE_CONFIG_PLUGINS,
  TREE_CONFIG_PLUGIN_MENU,
  getTreeId,
} from '../../src/api.js'
import {pageTitleParts} from '../../src/routing.js'
import {getConsent, setConsent} from '../../src/plugins/install.js'
import {
  getPlugins,
  registerCard,
  registerPlugin,
  registerView,
  setTranslations,
  unregisterPlugin,
} from '../../src/plugins/registry.js'

class PluginUiTestCard extends LitElement {
  static get properties() {
    return {appState: {type: Object}}
  }

  render() {
    return html`card`
  }
}
window.customElements.define('demo-card', PluginUiTestCard)

const manifest = {
  key: 'demo',
  name: 'Demo plugin',
  description: 'Shows a demo.',
  version: '1.2.3',
  pluginApi: '1.0',
}

function registerDemo() {
  registerPlugin('demo', manifest)
  setTranslations('demo', {de: {Demo: 'Vorführung'}})
  registerView('demo', {
    name: 'main',
    tag: 'demo-main',
    title: 'Demo',
    icon: 'M1 1',
  })
  registerView('demo', {name: 'other', tag: 'demo-other', title: 'Other'})
}

function appState({
  path = {},
  treeConfig = {},
  permissions = {},
  lang,
  frontendConfig = {},
} = {}) {
  const initial = getInitialAppState()
  return {
    ...initial,
    path: {page: '', pageId: '', pageId2: '', ...path},
    treeConfig,
    permissions: {...initial.permissions, ...permissions},
    i18n: {strings: {}, lang: lang ?? 'en'},
    frontendConfig,
    auth: {claims: {sub: 'user1'}},
    apiGet: async () => ({data: []}),
  }
}

async function mount(tag, props) {
  const el = document.createElement(tag)
  Object.assign(el, props)
  document.body.appendChild(el)
  await el.updateComplete
  return el
}

afterEach(() => {
  unregisterPlugin('demo')
  document.body.innerHTML = ''
})

describe('plugin views in the main menu', () => {
  const menuLinks = menu =>
    [...menu.shadowRoot.querySelectorAll('a')].filter(a =>
      a.id.startsWith('nav-plugin-')
    )

  it('shows the views the tree config lists, translated', async () => {
    registerDemo()
    const menu = await mount('grampsjs-main-menu', {
      appState: appState({
        lang: 'de',
        treeConfig: {[TREE_CONFIG_PLUGIN_MENU]: ['demo/main']},
      }),
    })
    const links = menuLinks(menu)
    expect(links.map(a => a.getAttribute('href'))).toEqual([
      '/plugin/demo/main',
    ])
    expect(links[0].textContent.trim()).toBe('Vorführung')
    expect(links[0].querySelector('grampsjs-icon').getAttribute('path')).toBe(
      'M1 1'
    )
  })

  it('selects the entry on its route only', async () => {
    registerDemo()
    const treeConfig = {[TREE_CONFIG_PLUGIN_MENU]: ['demo/main', 'demo/other']}
    const menu = await mount('grampsjs-main-menu', {
      appState: appState({
        treeConfig,
        path: {page: 'plugin', pageId: 'demo', pageId2: 'other'},
      }),
    })
    expect(
      menuLinks(menu).map(a => [a.id, a.getAttribute('aria-current')])
    ).toEqual([
      ['nav-plugin-demo-main', 'false'],
      ['nav-plugin-demo-other', 'page'],
    ])
  })

  it('shows no plugin entries without a menu list', async () => {
    registerDemo()
    const menu = await mount('grampsjs-main-menu', {appState: appState()})
    expect(menuLinks(menu)).toEqual([])
  })

  it('adds an entry once its plugin has loaded', async () => {
    const menu = await mount('grampsjs-main-menu', {
      appState: appState({
        treeConfig: {[TREE_CONFIG_PLUGIN_MENU]: ['demo/main']},
      }),
    })
    const groups = menu.shadowRoot.querySelectorAll('.group').length
    registerDemo()
    await menu.updateComplete
    expect(menuLinks(menu)).toHaveLength(1)
    expect(menu.shadowRoot.querySelectorAll('.group')).toHaveLength(groups + 1)
  })
})

const SHA = 'a'.repeat(40)
const NEW_SHA = 'c'.repeat(40)
const HASH = 'b'.repeat(64)
const NEW_HASH = 'f'.repeat(64)
const MIRROR = 'https://mirror.example.org'
const enabled = {
  pluginsEnabled: true,
  pluginMirrors: [{name: 'Test', url: MIRROR}],
}

const entry = (overrides = {}) => ({
  mirror: MIRROR,
  id: 'owner/demo',
  sha: SHA,
  sha256: HASH,
  key: 'demo',
  name: 'Demo plugin',
  description: 'Shows a demo.',
  version: '1.2.3',
  ...overrides,
})

const consent = () => getConsent(getTreeId(), 'user1')

describe('the Plugins settings tab', () => {
  const tabLabels = bar =>
    [...bar.shadowRoot.querySelectorAll('md-primary-tab')].map(tab =>
      tab.textContent.trim()
    )

  const labelsFor = async options => {
    const bar = await mount('grampsjs-tab-bar', {
      appState: appState({
        path: {page: 'settings', pageId: 'user'},
        ...options,
      }),
    })
    return tabLabels(bar)
  }

  it('appears once a plugin has loaded', async () => {
    const bar = await mount('grampsjs-tab-bar', {
      appState: appState({path: {page: 'settings', pageId: 'user'}}),
    })
    expect(tabLabels(bar)).not.toContain('Plugins')
    registerDemo()
    await bar.updateComplete
    expect(tabLabels(bar)).toContain('Plugins')
  })

  it('appears for owners and for trees with plugins when enabled', async () => {
    expect(
      await labelsFor({
        frontendConfig: enabled,
        permissions: {canEditTree: true},
      })
    ).toContain('Plugins')
    expect(
      await labelsFor({
        frontendConfig: enabled,
        treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
      })
    ).toContain('Plugins')
    expect(await labelsFor({frontendConfig: enabled})).not.toContain('Plugins')
    expect(
      await labelsFor({
        frontendConfig: {pluginsEnabled: false},
        permissions: {canEditTree: true},
        treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
      })
    ).not.toContain('Plugins')
  })

  it('appears for owners without any config', async () => {
    expect(await labelsFor({permissions: {canEditTree: true}})).toContain(
      'Plugins'
    )
  })

  it('selects its tab when permissions arrive after the first render', async () => {
    const path = {page: 'settings', pageId: 'plugins'}
    const bar = await mount('grampsjs-tab-bar', {
      appState: appState({path, frontendConfig: enabled}),
    })
    bar.appState = appState({
      path,
      frontendConfig: enabled,
      permissions: {canEditTree: true, canManageUsers: true},
    })
    await bar.updateComplete
    // the tab is selected once the new tabs have rendered
    await new Promise(resolve => setTimeout(resolve))
    const tabsElement = bar.shadowRoot.querySelector('md-tabs')
    expect(tabLabels(bar)[tabsElement.activeTabIndex]).toBe('Plugins')
  })

  it('has a page title', () => {
    expect(pageTitleParts({page: 'settings', pageId: 'plugins'})).toEqual([
      {title: 'Settings', href: '/settings/user'},
      {title: 'Plugins'},
    ])
  })
})

describe('the Plugins settings view', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  // `available` is what the mirrors offer; loading and reloading are stubbed
  const mountView = async ({
    permissions,
    treeConfig,
    frontendConfig = enabled,
    available = [],
    loadResult = {error: null},
    withdrawn = [],
    lang,
  } = {}) => {
    const state = appState({
      path: {page: 'settings', pageId: 'plugins'},
      permissions,
      treeConfig,
      frontendConfig,
      lang,
    })
    state.updateTreeConfig = vi.fn(async patch => {
      view.appState = {
        ...view.appState,
        treeConfig: {...view.appState.treeConfig, ...patch},
      }
      return {}
    })
    const el = document.createElement('grampsjs-view-settings-plugins')
    const view = el
    el._fetchIndex = vi.fn(async () => available)
    el._loadPlugin = vi.fn(async () => loadResult)
    el._getWithdrawn = vi.fn(async () => withdrawn)
    el._reload = vi.fn()
    el.appState = state
    el.active = true
    document.body.appendChild(el)
    await el.updateComplete
    // the mirrors' index arrives after the first render
    await new Promise(resolve => setTimeout(resolve))
    await el.updateComplete
    return el
  }

  const text = view => view.shadowRoot.textContent.replace(/\s+/g, ' ')
  const button = (view, label) =>
    [
      ...view.shadowRoot.querySelectorAll(
        'md-filled-tonal-button, md-text-button'
      ),
    ].find(b => b.textContent.trim().startsWith(label))
  const dialogButton = (view, label) =>
    [...view.shadowRoot.querySelectorAll('md-dialog md-text-button')].find(
      b => b.textContent.trim() === label
    )
  const loadSwitch = view =>
    [...view.shadowRoot.querySelectorAll('.plugin-header md-switch')][0]

  it('lists installed plugins with their details for every user', async () => {
    const view = await mountView({
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
    })
    expect(text(view)).toContain('Demo plugin')
    expect(text(view)).toContain('Shows a demo.')
    expect(text(view)).toContain('Version 1.2.3 · Author: owner · Test')
    expect(view.shadowRoot.querySelector('.meta a').getAttribute('href')).toBe(
      'https://github.com/owner/demo'
    )
    expect(view.shadowRoot.querySelector('.warning')).not.toBeNull()
    expect(loadSwitch(view).selected).toBe(false)
    expect(button(view, 'Remove')).toBeUndefined()
    expect(view._fetchIndex).not.toHaveBeenCalled()
  })

  it('shows names and descriptions in the language of the user', async () => {
    const translated = name => ({
      translations: {de: {name, description: `${name}: Beschreibung`}},
    })
    registerPlugin('demo', {...manifest, ...translated('Entwickelt')})
    const view = await mountView({
      lang: 'de',
      permissions: {canEditTree: true},
      treeConfig: {
        [TREE_CONFIG_PLUGINS]: [
          entry({
            id: 'owner/installed',
            key: 'installed',
            ...translated('Installiert'),
          }),
        ],
      },
      available: [
        entry({
          id: 'owner/offered',
          key: 'offered',
          releases: [],
          ...translated('Angeboten'),
        }),
      ],
    })
    ;['Entwickelt', 'Installiert', 'Angeboten'].forEach(name => {
      expect(text(view)).toContain(`${name}: Beschreibung`)
    })
    expect(text(view)).not.toContain('Demo plugin')
    expect(text(view)).not.toContain('Shows a demo.')
  })

  it('shows the switch as on with consent for this version', async () => {
    setConsent(getTreeId(), 'user1', 'owner/demo', HASH)
    const view = await mountView({
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
    })
    expect(loadSwitch(view).selected).toBe(true)
  })

  it('has no load switch for roles above owner', async () => {
    const view = await mountView({
      permissions: {canViewOtherTree: true},
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
    })
    expect(loadSwitch(view)).toBeUndefined()
    expect(view.shadowRoot.querySelector('.warning')).toBeNull()
  })

  it('loads a plugin when the user switches it on', async () => {
    const view = await mountView({
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
    })
    const toggle = loadSwitch(view)
    toggle.selected = true
    await view._setLoad(entry(), toggle)
    expect(consent()).toEqual({'owner/demo': HASH})
    expect(view._loadPlugin).toHaveBeenCalledWith(entry())
  })

  it('withdraws consent when the plugin fails to load', async () => {
    const view = await mountView({
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
      loadResult: {error: new Error('hash')},
    })
    const listener = vi.fn()
    view.addEventListener('grampsjs:error', listener)
    const toggle = loadSwitch(view)
    toggle.selected = true
    await view._setLoad(entry(), toggle)
    expect(consent()).toEqual({})
    expect(toggle.selected).toBe(false)
    expect(listener.mock.calls[0][0].detail.message).toBe('hash')
  })

  it('reloads when the user switches off a loaded plugin', async () => {
    setConsent(getTreeId(), 'user1', 'owner/demo', HASH)
    registerDemo()
    const view = await mountView({
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
    })
    const toggle = loadSwitch(view)
    toggle.selected = false
    await view._setLoad(entry(), toggle)
    expect(consent()).toEqual({})
    expect(view._reload).toHaveBeenCalled()
  })

  it('does not reload for a plugin that is not loaded', async () => {
    setConsent(getTreeId(), 'user1', 'owner/demo', HASH)
    const view = await mountView({
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
    })
    const toggle = loadSwitch(view)
    toggle.selected = false
    await view._setLoad(entry(), toggle)
    expect(view._reload).not.toHaveBeenCalled()
  })

  it('fetches what the mirrors offer once the user may install', async () => {
    const view = await mountView({available: [entry()]})
    expect(view._fetchIndex).not.toHaveBeenCalled()
    view.appState = {
      ...view.appState,
      permissions: {...view.appState.permissions, canEditTree: true},
    }
    await view.updateComplete
    await new Promise(resolve => setTimeout(resolve))
    await view.updateComplete
    expect(view._fetchIndex).toHaveBeenCalledTimes(1)
    expect(text(view)).toContain('Not installed')
    // a further update while shown does not fetch again
    view.appState = {...view.appState}
    await view.updateComplete
    expect(view._fetchIndex).toHaveBeenCalledTimes(1)
  })

  it("offers owners the mirrors' plugins that are not installed", async () => {
    const other = entry({id: 'owner/other', key: 'other', name: 'Other'})
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
      available: [entry(), other],
    })
    expect(view._fetchIndex).toHaveBeenCalledWith(MIRROR)
    const notInstalled = view.shadowRoot.querySelectorAll('.plugins')[1]
    expect(notInstalled.textContent).toContain('Other')
    expect(notInstalled.textContent).not.toContain('Demo plugin')
  })

  it('shows the licence of a plugin, linked to its SPDX page', async () => {
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry({license: 'MIT'})]},
      available: [
        entry({id: 'other/x', key: 'x', name: 'X', license: 'GPL-3.0'}),
      ],
    })
    expect(text(view)).toContain('Author: owner · MIT · Test')
    const links = [...view.shadowRoot.querySelectorAll('.meta a')].map(a =>
      a.getAttribute('href')
    )
    expect(links).toContain('https://spdx.org/licenses/MIT.html')
    expect(links).toContain('https://spdx.org/licenses/GPL-3.0.html')
  })

  it('installs a plugin and loads it for the owner', async () => {
    const view = await mountView({
      permissions: {canEditTree: true},
      available: [entry()],
    })
    button(view, 'Install').click()
    await vi.waitFor(() => expect(view._loadPlugin).toHaveBeenCalled())
    expect(view.appState.updateTreeConfig).toHaveBeenCalledWith({
      [TREE_CONFIG_PLUGINS]: [entry()],
    })
    expect(consent()).toEqual({'owner/demo': HASH})
  })

  it('refuses to install a plugin whose key is taken', async () => {
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
      available: [entry({id: 'fork/demo'})],
    })
    const listener = vi.fn()
    view.addEventListener('grampsjs:error', listener)
    await view._install(entry({id: 'fork/demo'}))
    expect(listener.mock.calls[0][0].detail.message).toMatch(/already used/)
    expect(view.appState.updateTreeConfig).not.toHaveBeenCalled()
  })

  it('shows owners the notes of the releases since the installed one', async () => {
    const update = {
      ...entry({sha: NEW_SHA, version: '3.0.0'}),
      releases: [
        {
          version: '3.0.0',
          sha: NEW_SHA,
          date: '',
          notes: '**Faster**',
        },
        {version: '2.0.0', sha: 'd'.repeat(40), date: '', notes: ''},
        {version: '1.2.0', sha: 'e'.repeat(40), date: '', notes: '- Fixed it'},
        {version: '1.2.3', sha: SHA, date: '', notes: 'Installed'},
      ],
    }
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
      available: [update],
    })
    const notes = view.shadowRoot.querySelector('.release-notes')
    // releases without notes are left out
    expect([...notes.querySelectorAll('h5')].map(h => h.textContent)).toEqual([
      'Version 3.0.0',
      'Version 1.2.0',
    ])
    expect(notes.querySelector('strong').textContent).toBe('Faster')
    expect(notes.querySelector('li').textContent).toBe('Fixed it')
    // Sanitising is DOMPurify's, with the chat's configuration; it cannot
    // be tested here, since DOMPurify misreads happy-dom's DOM
    expect(notes.textContent).not.toContain('Installed')
  })

  it('shows no release notes without EditTree', async () => {
    const view = await mountView({
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
      available: [
        {
          ...entry({sha: NEW_SHA}),
          releases: [{version: '2.0.0', sha: NEW_SHA, date: '', notes: 'x'}],
        },
      ],
    })
    expect(view.shadowRoot.querySelector('.release-notes')).toBeNull()
  })

  it('updates a loaded plugin and reloads', async () => {
    setConsent(getTreeId(), 'user1', 'owner/demo', HASH)
    registerDemo()
    const update = entry({sha: NEW_SHA, sha256: NEW_HASH, version: '2.0.0'})
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
      available: [update],
    })
    expect(button(view, 'Update').textContent).toContain('2.0.0')
    await view._update(update)
    expect(view.appState.updateTreeConfig).toHaveBeenCalledWith({
      [TREE_CONFIG_PLUGINS]: [update],
    })
    expect(consent()).toEqual({'owner/demo': NEW_HASH})
    expect(view._reload).toHaveBeenCalled()
  })

  it('loads an update the owner loaded before but that is not loaded', async () => {
    setConsent(getTreeId(), 'user1', 'owner/demo', HASH)
    const update = entry({sha: NEW_SHA, sha256: NEW_HASH, version: '2.0.0'})
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
      available: [update],
    })
    await view._update(update)
    expect(view._loadPlugin).toHaveBeenCalledWith(update)
    expect(consent()).toEqual({'owner/demo': NEW_HASH})
    expect(view._reload).not.toHaveBeenCalled()
  })

  it('does not load an update of a plugin the owner switched off', async () => {
    const update = entry({sha: NEW_SHA, sha256: NEW_HASH, version: '2.0.0'})
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
      available: [update],
    })
    await view._update(update)
    expect(view.appState.updateTreeConfig).toHaveBeenCalledWith({
      [TREE_CONFIG_PLUGINS]: [update],
    })
    expect(view._loadPlugin).not.toHaveBeenCalled()
    expect(view._reload).not.toHaveBeenCalled()
    expect(consent()).toEqual({})
  })

  it('shows why a mirror withdrew an installed plugin', async () => {
    setConsent(getTreeId(), 'user1', 'owner/demo', HASH)
    const view = await mountView({
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
      withdrawn: [
        {
          id: 'owner/demo',
          version: '1.2.3',
          reason: 'Deletes notes',
          sha256: [HASH],
        },
      ],
    })
    expect(view._getWithdrawn).toHaveBeenCalledWith(MIRROR)
    expect(text(view)).toContain('Withdrawn: Deletes notes')
    const toggle = view.shadowRoot.querySelector('md-switch')
    expect(toggle.disabled).toBe(true)
    expect(toggle.selected).toBe(false)
  })

  it('shows no withdrawal for another build of the plugin', async () => {
    const view = await mountView({
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
      withdrawn: [
        {id: 'owner/demo', version: '1.0.0', reason: 'Old', sha256: [NEW_HASH]},
      ],
    })
    expect(text(view)).not.toContain('Withdrawn')
    expect(view.shadowRoot.querySelector('md-switch').disabled).toBe(false)
  })

  it('asks only trusted mirrors about withdrawals', async () => {
    const view = await mountView({
      treeConfig: {
        [TREE_CONFIG_PLUGINS]: [entry({mirror: 'https://evil.example'})],
      },
    })
    expect(view._getWithdrawn).not.toHaveBeenCalled()
  })

  it('removes a plugin and reloads if it was loaded', async () => {
    setConsent(getTreeId(), 'user1', 'owner/demo', HASH)
    registerDemo()
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {
        [TREE_CONFIG_PLUGINS]: [entry()],
        [TREE_CONFIG_PLUGIN_MENU]: ['demo/main'],
      },
    })
    button(view, 'Remove').click()
    await view.updateComplete
    const dialog = view.shadowRoot.querySelector('md-dialog')
    expect(dialog.querySelector('[slot="headline"]').textContent).toBe(
      'Remove Demo plugin?'
    )
    expect(view.appState.updateTreeConfig).not.toHaveBeenCalled()
    dialogButton(view, 'Remove').click()
    await vi.waitFor(() => expect(view._reload).toHaveBeenCalled())
    expect(view.shadowRoot.querySelector('md-dialog')).toBeNull()
    expect(view.appState.updateTreeConfig).toHaveBeenCalledWith({
      [TREE_CONFIG_PLUGINS]: [],
      [TREE_CONFIG_PLUGIN_MENU]: [],
    })
    expect(consent()).toEqual({})
  })

  it('removes nothing when the removal is cancelled', async () => {
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
    })
    button(view, 'Remove').click()
    await view.updateComplete
    dialogButton(view, 'Cancel').click()
    await view.updateComplete
    expect(view.shadowRoot.querySelector('md-dialog')).toBeNull()
    expect(view.appState.updateTreeConfig).not.toHaveBeenCalled()
  })

  it('removes the plugin as it is installed when confirmed', async () => {
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
    })
    view._pendingRemoval = entry()
    // the plugin was removed elsewhere while the dialog was open
    view.appState = {...view.appState, treeConfig: {}}
    await view._confirmRemoval()
    expect(view.appState.updateTreeConfig).not.toHaveBeenCalled()
  })

  it('offers a plugin whose key is taken as not installable', async () => {
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
      available: [entry({id: 'fork/demo', name: 'Demo fork'})],
    })
    const notInstalled = view.shadowRoot.querySelectorAll('.plugins')[1]
    expect(notInstalled.querySelector('md-filled-tonal-button').disabled).toBe(
      true
    )
    expect(notInstalled.textContent).toContain('Conflicts with Demo plugin')
  })

  it("lists a loaded plugin's views before its actions", async () => {
    setConsent(getTreeId(), 'user1', 'owner/demo', HASH)
    registerDemo()
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
    })
    const plugin = view.shadowRoot.querySelector('.plugin')
    const children = [...plugin.children].map(child => child.className)
    expect(children.indexOf('views')).toBeLessThan(children.indexOf('actions'))
  })

  it('keeps consent when saving the removal fails', async () => {
    setConsent(getTreeId(), 'user1', 'owner/demo', HASH)
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGINS]: [entry()]},
    })
    view.appState.updateTreeConfig = vi.fn(async () => ({error: 'failed'}))
    await view._remove(entry())
    expect(consent()).toEqual({'owner/demo': HASH})
    expect(view._reload).not.toHaveBeenCalled()
  })

  it('lists plugins loaded in developer mode with their views', async () => {
    registerDemo()
    const view = await mountView()
    expect(text(view)).toContain('Demo plugin')
    expect(
      [...view.shadowRoot.querySelectorAll('.view a')].map(a =>
        a.getAttribute('href')
      )
    ).toEqual(['/plugin/demo/main', '/plugin/demo/other'])
    expect(getPlugins()).toHaveLength(1)
  })

  it('has no menu switches without EditTree', async () => {
    registerDemo()
    const view = await mountView({permissions: {canEditTree: false}})
    expect(view.shadowRoot.querySelector('.view md-switch')).toBeNull()
  })

  it('adds and removes a view from the menu list', async () => {
    registerDemo()
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGIN_MENU]: ['other/x', 'demo/other']},
    })
    const [mainSwitch, otherSwitch] =
      view.shadowRoot.querySelectorAll('.view md-switch')
    expect(mainSwitch.selected).toBe(false)
    expect(otherSwitch.selected).toBe(true)

    mainSwitch.selected = true
    await view._setInMenu('demo/main', mainSwitch)
    expect(view.appState.updateTreeConfig).toHaveBeenLastCalledWith({
      [TREE_CONFIG_PLUGIN_MENU]: ['other/x', 'demo/other', 'demo/main'],
    })

    otherSwitch.selected = false
    await view._setInMenu('demo/other', otherSwitch)
    expect(view.appState.updateTreeConfig).toHaveBeenLastCalledWith({
      [TREE_CONFIG_PLUGIN_MENU]: ['other/x', 'demo/main'],
    })
  })

  it('switches back when saving fails', async () => {
    registerDemo()
    const view = await mountView({permissions: {canEditTree: true}})
    view.appState.updateTreeConfig = vi.fn(async () => ({error: 'failed'}))
    const toggle = view.shadowRoot.querySelector('.view md-switch')
    toggle.selected = true
    await view._setInMenu('demo/main', toggle)
    expect(toggle.selected).toBe(false)
  })
})

describe('plugin cards on the dashboard', () => {
  it('appear at the end of the last column', async () => {
    registerDemo()
    registerCard('demo', {name: 'card', tag: 'demo-card'})
    const dashboard = await mount('grampsjs-view-dashboard', {
      appState: appState({path: {page: 'home'}}),
      active: true,
    })
    const columns = dashboard.shadowRoot.querySelectorAll('.column')
    const last = columns[columns.length - 1]
    const card = last.lastElementChild.querySelector('demo-card')
    expect(card).not.toBeNull()
    expect(card.appState).toBe(dashboard.appState)
  })
})

describe('plugin page titles in the app bar', () => {
  const titleOf = path => {
    const bar = new (customElements.get('grampsjs-app-bar'))()
    bar.appState = appState({path, lang: 'de'})
    const root = document.createElement('div')
    render(bar._renderPageTitle(), root)
    return root.textContent.trim()
  }

  it("shows the view's translated title", () => {
    registerDemo()
    expect(titleOf({page: 'plugin', pageId: 'demo', pageId2: 'main'})).toBe(
      'Vorführung'
    )
  })

  it('shows nothing for a view that has not loaded', () => {
    expect(titleOf({page: 'plugin', pageId: 'demo', pageId2: 'main'})).toBe('')
  })

  it('shows the title once the plugin loads', async () => {
    const bar = await mount('grampsjs-app-bar', {
      appState: appState({
        path: {page: 'plugin', pageId: 'demo', pageId2: 'main'},
      }),
    })
    registerDemo()
    await bar.updateComplete
    expect(bar.shadowRoot.querySelector('.current')?.textContent).toBe('Demo')
  })
})
