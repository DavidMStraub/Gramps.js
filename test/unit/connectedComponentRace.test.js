import {describe, it, expect, afterEach, vi} from 'vitest'
import {html} from 'lit'
import {GrampsjsConnectedComponent} from '../../src/components/GrampsjsConnectedComponent.js'

// A connected component that loads its url and shows the response
class TestConnected extends GrampsjsConnectedComponent {
  static get properties() {
    return {url: {type: String}}
  }

  getUrl() {
    return this.url ?? ''
  }

  renderContent() {
    return html`${this._data?.data ?? ''}`
  }
}
window.customElements.define('test-connected-race', TestConnected)

// The responses wait until the test resolves them, so that they can arrive
// in any order
function createElement(method = 'GET') {
  const pending = {}
  const respond = vi.fn(
    url =>
      new Promise(resolve => {
        pending[url] = resolve
      })
  )
  const el = document.createElement('test-connected-race')
  el.method = method
  el.appState = {i18n: {lang: 'en', strings: {}}, apiGet: respond}
  el.appState.apiPost = (url, postData) => respond(`${url}:${postData.id}`)
  return {el, pending}
}

const mounted = []

afterEach(() => {
  mounted.splice(0).forEach(el => el.remove())
})

async function mount(el) {
  document.body.append(el)
  mounted.push(el)
  await el.updateComplete
}

const shown = async el => {
  await el.updateComplete
  return el.shadowRoot.textContent.trim()
}

describe('connected component with requests that overlap', () => {
  it('keeps the latest data when an earlier response arrives last', async () => {
    const {el, pending} = createElement()
    el.url = '/api/first'
    await mount(el)
    el.url = '/api/second'
    await el.updateComplete
    pending['/api/second']({data: 'second'})
    await vi.waitFor(() => expect(el.loading).toBe(false))
    pending['/api/first']({data: 'first'})
    await new Promise(resolve => setTimeout(resolve))
    expect(await shown(el)).toBe('second')
  })

  it('keeps loading while the latest request is unanswered', async () => {
    const {el, pending} = createElement()
    el.url = '/api/first'
    await mount(el)
    el.url = '/api/second'
    await el.updateComplete
    pending['/api/first']({data: 'first'})
    await new Promise(resolve => setTimeout(resolve))
    expect(el.loading).toBe(true)
    pending['/api/second']({data: 'second'})
    await vi.waitFor(() => expect(el.loading).toBe(false))
    expect(await shown(el)).toBe('second')
  })

  it('ignores an earlier error', async () => {
    const {el, pending} = createElement()
    el.url = '/api/first'
    await mount(el)
    el.url = '/api/second'
    await el.updateComplete
    pending['/api/second']({data: 'second'})
    await vi.waitFor(() => expect(el.loading).toBe(false))
    pending['/api/first']({error: 'gone'})
    await new Promise(resolve => setTimeout(resolve))
    expect(el.error).toBe(false)
    expect(await shown(el)).toBe('second')
  })

  it('keeps the data of the latest request body', async () => {
    const {el, pending} = createElement('POST')
    el.url = '/api/search'
    el.postData = {id: 'first'}
    await mount(el)
    el.postData = {id: 'second'}
    await el.updateComplete
    pending['/api/search:second']({data: 'second'})
    await vi.waitFor(() => expect(el.loading).toBe(false))
    pending['/api/search:first']({data: 'first'})
    await new Promise(resolve => setTimeout(resolve))
    expect(await shown(el)).toBe('second')
  })
})
