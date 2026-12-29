import {describe, it, expect, afterEach, vi} from 'vitest'
import {LitElement, html} from 'lit'
import '../../src/components/GrampsjsPlace.js'
import {GrampsjsViewPlace} from '../../src/views/GrampsjsViewPlace.js'
import {getInitialAppState} from '../../src/appState.js'
import {createHost} from '../../src/plugins/host.js'
import {
  getObjectSections,
  registerPlugin,
  unregisterPlugin,
} from '../../src/plugins/registry.js'
import {fireEvent} from '../../src/util.js'

class DemoSection extends LitElement {
  render() {
    return html`section`
  }
}
window.customElements.define('demo-section', DemoSection)

const section = (overrides = {}) => ({
  name: 'history',
  tag: 'demo-section',
  title: 'History',
  objectTypes: ['place'],
  ...overrides,
})

function register(overrides) {
  registerPlugin('demo', {name: 'Demo'})
  const host = createHost('demo')
  host.registerTranslations({de: {History: 'Geschichte'}})
  host.registerObjectSection(section(overrides))
}

const place = (handle, overrides = {}) => ({
  handle,
  gramps_id: handle,
  title: 'Somewhere',
  name: {value: 'Somewhere'},
  alt_names: [],
  placeref_list: [],
  media_list: [],
  note_list: [],
  citation_list: [],
  urls: [{path: 'https://example.org', type: 'Web Home', desc: ''}],
  tag_list: [],
  backlinks: {},
  profile: {name: 'Somewhere', parent_places: [], references: {}},
  extended: {backlinks: {}, tags: [], media: []},
  ...overrides,
})

const appState = () => {
  const initial = getInitialAppState()
  return {
    ...initial,
    i18n: {strings: {}, lang: 'de'},
    permissions: {...initial.permissions, canViewPrivate: true, canEdit: true},
    apiGet: vi.fn(async () => ({data: []})),
  }
}

async function mount(props = {}) {
  const element = document.createElement('grampsjs-place')
  Object.assign(element, {appState: appState(), data: place('p1'), ...props})
  document.body.append(element)
  await element.updateComplete
  const root = element.renderRoot
  const row = () => root.getElementById('section-demo.history')?.parentElement
  const plugin = () => root.querySelector('demo-section')
  const keys = () =>
    [...root.querySelectorAll('.section')].map(({id}) =>
      id.replace('section-', '')
    )
  return {element, row, plugin, keys}
}

const toggle = async ({element, plugin}, visible) => {
  fireEvent(plugin(), 'section:toggle', {visible})
  await element.updateComplete
}

afterEach(() => {
  document.body.innerHTML = ''
  unregisterPlugin('demo')
  vi.restoreAllMocks()
})

describe('registerObjectSection', () => {
  it('registers a section for its object types until the plugin is removed', () => {
    register()
    expect(getObjectSections('place').map(({id}) => id)).toEqual([
      'demo.history',
    ])
    expect(getObjectSections('person')).toEqual([])
    unregisterPlugin('demo')
    expect(getObjectSections('place')).toEqual([])
  })

  it('registers a section for all objects without object types', () => {
    register({objectTypes: undefined})
    expect(getObjectSections('person')).toHaveLength(1)
    expect(getObjectSections('note')).toHaveLength(1)
  })

  it.each([
    ['a foreign element', {tag: 'other-section'}],
    ['no title', {title: ''}],
    ['an unknown object type', {objectTypes: ['people']}],
    ['no object types', {objectTypes: []}],
    ['a condition that is no function', {condition: true}],
  ])('rejects a section with %s', (_, overrides) => {
    expect(() => register(overrides)).toThrow()
    expect(getObjectSections('place')).toEqual([])
  })
})

describe('a plugin section of an object page', () => {
  it('comes before the revisions, with a translated heading', async () => {
    register()
    const {keys, row, plugin, element} = await mount()
    // The page of a place has no references section
    expect(keys().slice(-3)).toEqual(['metadata', 'demo.history', 'revisions'])
    expect(row().querySelector('h3').textContent.trim()).toBe('Geschichte')
    expect(plugin()).toMatchObject({
      objectType: 'place',
      data: element.data,
      appState: element.appState,
    })
  })

  it('appears when the plugin is loaded after the page', async () => {
    const {element, plugin} = await mount()
    expect(plugin()).toBe(null)
    register()
    await element.updateComplete
    expect(plugin()).not.toBe(null)
  })

  it('is not shown on other pages, in edit mode and in previews', async () => {
    register()
    expect((await mount({edit: true})).plugin()).toBe(null)
    expect((await mount({preview: true})).plugin()).toBe(null)
    unregisterPlugin('demo')
    register({objectTypes: ['person']})
    expect((await mount()).plugin()).toBe(null)
  })

  it('is left out if its condition is not met or fails', async () => {
    register({condition: data => data.handle === 'p2'})
    expect((await mount()).plugin()).toBe(null)
    expect((await mount({data: place('p2')})).plugin()).not.toBe(null)
    unregisterPlugin('demo')
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    register({condition: data => data.missing.length > 0})
    const {plugin, keys} = await mount()
    expect(plugin()).toBe(null)
    expect(keys()).toContain('metadata')
    expect(error).toHaveBeenCalledOnce()
  })

  it('hides and shows itself, also in the table of contents', async () => {
    register()
    const page = await mount()
    const inToc = () => page.element._getVisibleTabs().includes('demo.history')
    expect(page.row().hidden).toBe(false)
    expect(inToc()).toBe(true)
    await toggle(page, false)
    expect(page.row().hidden).toBe(true)
    expect(inToc()).toBe(false)
    await toggle(page, true)
    expect(page.row().hidden).toBe(false)
  })

  it('starts hidden if asked to, again for each object', async () => {
    register({initiallyHidden: true})
    const page = await mount()
    expect(page.row().hidden).toBe(true)
    await toggle(page, true)
    expect(page.row().hidden).toBe(false)
    const first = page.plugin()
    // The same object after an edit
    page.element.data = place('p1', {title: 'New'})
    await page.element.updateComplete
    expect(page.plugin()).toBe(first)
    expect(page.row().hidden).toBe(false)
    page.element.data = place('p2')
    await page.element.updateComplete
    expect(page.plugin()).not.toBe(first)
    expect(page.row().hidden).toBe(true)
  })

  it('keeps its element when a section before it appears', async () => {
    register()
    const page = await mount()
    const first = page.plugin()
    const before = page.keys().length
    page.element.data = place('p1', {
      note_list: ['n1'],
      extended: {backlinks: {}, tags: [], media: [], notes: [{handle: 'n1'}]},
    })
    await page.element.updateComplete
    expect(page.keys().length).toBe(before + 1)
    expect(page.plugin()).toBe(first)
  })

  it('can load the object again', async () => {
    register()
    const view = new GrampsjsViewPlace()
    const state = appState()
    state.apiGet.mockImplementation(async url =>
      url.startsWith('/api/places/') ? {data: [place('p1')]} : {data: []}
    )
    Object.assign(view, {appState: state, active: true, grampsId: 'p1'})
    document.body.append(view)
    const page = () => view.renderRoot.querySelector('grampsjs-place')
    const plugin = () => page()?.renderRoot?.querySelector('demo-section')
    await vi.waitFor(() => expect(plugin()).toBeTruthy())
    const loads = () =>
      state.apiGet.mock.calls.filter(([url]) =>
        url.startsWith('/api/places/?gramps_id')
      ).length
    const before = loads()
    fireEvent(plugin(), 'section:reload')
    expect(loads()).toBe(before + 1)
    await vi.waitFor(() => expect(view.loading).toBe(false))

    // After leaving the page, the object is loaded on the way back
    const element = plugin()
    Object.assign(view, {active: false, grampsId: 'I1'})
    await view.updateComplete
    fireEvent(element, 'section:reload')
    expect(loads()).toBe(before + 1)
    Object.assign(view, {active: true, grampsId: 'p1'})
    await vi.waitFor(() => expect(loads()).toBe(before + 2))
  })
})
