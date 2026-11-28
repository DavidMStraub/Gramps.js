import {describe, it, expect, afterEach} from 'vitest'
import {LitElement, html} from 'lit'
import '../../src/components/GrampsjsPages.js'
import {getInitialAppState} from '../../src/appState.js'
import {
  registerPlugin,
  registerView,
  unregisterPlugin,
} from '../../src/plugins/registry.js'

class PluginPagesTestView extends LitElement {
  static get properties() {
    return {appState: {type: Object}, active: {type: Boolean}}
  }

  render() {
    return html`plugin view`
  }
}
window.customElements.define('plugin-pages-test-view', PluginPagesTestView)

async function renderPages(path) {
  const pages = document.createElement('grampsjs-pages')
  pages.appState = {
    ...getInitialAppState(),
    path: {page: '', pageId: '', pageId2: '', ...path},
  }
  document.body.appendChild(pages)
  await pages.updateComplete
  return pages
}

afterEach(() => {
  unregisterPlugin('plugin')
  document.body.innerHTML = ''
})

describe('plugin views in GrampsjsPages', () => {
  it('renders a registered view with appState, active on its route', async () => {
    registerPlugin('plugin')
    registerView('plugin', {
      name: 'hello',
      tag: 'plugin-pages-test-view',
      title: 'T',
    })
    const pages = await renderPages({
      page: 'plugin',
      pageId: 'plugin',
      pageId2: 'hello',
    })
    const view = pages.shadowRoot.querySelector('plugin-pages-test-view')
    expect(view).not.toBeNull()
    expect(view.active).toBe(true)
    expect(view.appState).toBe(pages.appState)
    expect(view.classList.contains('page')).toBe(true)
  })

  it('renders the view inactive on other routes', async () => {
    registerPlugin('plugin')
    registerView('plugin', {
      name: 'hello',
      tag: 'plugin-pages-test-view',
      title: 'T',
    })
    const pages = await renderPages({
      page: 'plugin',
      pageId: 'plugin',
      pageId2: 'other',
    })
    const view = pages.shadowRoot.querySelector('plugin-pages-test-view')
    expect(view.hasAttribute('active')).toBe(false)
  })

  it("renders the view inactive on another plugin's route", async () => {
    registerPlugin('plugin')
    registerView('plugin', {
      name: 'hello',
      tag: 'plugin-pages-test-view',
      title: 'T',
    })
    const pages = await renderPages({
      page: 'plugin',
      pageId: 'other',
      pageId2: 'hello',
    })
    const view = pages.shadowRoot.querySelector('plugin-pages-test-view')
    expect(view.hasAttribute('active')).toBe(false)
  })

  it('adds a view registered after the first render', async () => {
    const pages = await renderPages({
      page: 'plugin',
      pageId: 'plugin',
      pageId2: 'hello',
    })
    expect(pages.shadowRoot.querySelector('plugin-pages-test-view')).toBeNull()
    registerPlugin('plugin')
    registerView('plugin', {
      name: 'hello',
      tag: 'plugin-pages-test-view',
      title: 'T',
    })
    await pages.updateComplete
    const view = pages.shadowRoot.querySelector('plugin-pages-test-view')
    expect(view.active).toBe(true)
  })
})
