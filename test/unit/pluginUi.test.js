import {describe, it, expect, afterEach, vi} from 'vitest'
import {LitElement, html, render} from 'lit'
import '../../src/components/GrampsjsMainMenu.js'
import '../../src/components/GrampsjsTabBar.js'
import '../../src/components/GrampsjsAppBar.js'
import '../../src/views/GrampsjsViewDashboard.js'
import '../../src/views/GrampsjsViewSettingsPlugins.js'
import {getInitialAppState} from '../../src/appState.js'
import {TREE_CONFIG_PLUGIN_MENU} from '../../src/api.js'
import {pageTitleParts} from '../../src/routing.js'
import {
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
  pluginApi: 1,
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

function appState({path = {}, treeConfig = {}, permissions = {}, lang} = {}) {
  const initial = getInitialAppState()
  return {
    ...initial,
    path: {page: '', pageId: '', pageId2: '', ...path},
    treeConfig,
    permissions: {...initial.permissions, ...permissions},
    i18n: {strings: {}, lang: lang ?? 'en'},
    frontendConfig: {},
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

describe('the Addons settings tab', () => {
  const tabLabels = bar =>
    [...bar.shadowRoot.querySelectorAll('md-primary-tab')].map(tab =>
      tab.textContent.trim()
    )

  it('appears once a plugin has loaded', async () => {
    const bar = await mount('grampsjs-tab-bar', {
      appState: appState({path: {page: 'settings', pageId: 'user'}}),
    })
    expect(tabLabels(bar)).not.toContain('Addons')
    registerDemo()
    await bar.updateComplete
    expect(tabLabels(bar)).toContain('Addons')
  })

  it('has a page title', () => {
    expect(pageTitleParts({page: 'settings', pageId: 'plugins'})).toEqual([
      {title: 'Settings', href: '/settings/user'},
      {title: 'Addons'},
    ])
  })
})

describe('the Addons settings view', () => {
  const mountView = async ({permissions, treeConfig} = {}) => {
    const state = appState({
      path: {page: 'settings', pageId: 'plugins'},
      permissions,
      treeConfig,
    })
    state.updateTreeConfig = vi.fn(async () => ({}))
    return mount('grampsjs-view-settings-plugins', {
      appState: state,
      active: true,
    })
  }

  it('lists each plugin with its views', async () => {
    registerDemo()
    const view = await mountView()
    const text = view.shadowRoot.textContent
    expect(text).toContain('Demo plugin')
    expect(text).toContain('Shows a demo.')
    expect(text).toContain('1.2.3')
    expect(
      [...view.shadowRoot.querySelectorAll('.view a')].map(a =>
        a.getAttribute('href')
      )
    ).toEqual(['/plugin/demo/main', '/plugin/demo/other'])
  })

  it('has no menu switches without EditTree', async () => {
    registerDemo()
    const view = await mountView({permissions: {canEditTree: false}})
    expect(view.shadowRoot.querySelector('md-switch')).toBeNull()
  })

  it('adds and removes a view from the menu list', async () => {
    registerDemo()
    const view = await mountView({
      permissions: {canEditTree: true},
      treeConfig: {[TREE_CONFIG_PLUGIN_MENU]: ['other/x', 'demo/other']},
    })
    const [mainSwitch, otherSwitch] =
      view.shadowRoot.querySelectorAll('md-switch')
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
      [TREE_CONFIG_PLUGIN_MENU]: ['other/x'],
    })
  })

  it('switches back when saving fails', async () => {
    registerDemo()
    const view = await mountView({permissions: {canEditTree: true}})
    view.appState.updateTreeConfig = vi.fn(async () => ({error: 'failed'}))
    const toggle = view.shadowRoot.querySelector('md-switch')
    toggle.selected = true
    await view._setInMenu('demo/main', toggle)
    expect(toggle.selected).toBe(false)
  })
})

describe('plugin cards on the dashboard', () => {
  it('appear at the end of the second column', async () => {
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
})
