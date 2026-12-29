import {describe, it, expect, afterEach, beforeEach, vi} from 'vitest'
import {LitElement, html, render} from 'lit'
import {GrampsjsViewTree} from '../../src/views/GrampsjsViewTree.js'
import '../../src/views/GrampsjsViewSettingsUser.js'
import {getInitialAppState} from '../../src/appState.js'
import {createHost} from '../../src/plugins/host.js'
import {
  getCharts,
  registerPlugin,
  setPluginsSettled,
  unregisterPlugin,
} from '../../src/plugins/registry.js'

class DemoChart extends LitElement {
  static get properties() {
    return {
      data: {type: Array},
      values: {type: Object},
      grampsId: {type: String},
    }
  }

  render() {
    return html`${this.grampsId}`
  }
}
window.customElements.define('demo-chart', DemoChart)

const rules = (grampsId, up) => ({
  function: 'or',
  rules: [{name: 'DegreesOfSeparation', values: [grampsId, up]}],
})

const chart = (overrides = {}) => ({
  name: 'tree',
  tag: 'demo-chart',
  title: 'Demo chart',
  icon: 'M1 1',
  connection: true,
  settings: [
    {name: 'up', label: 'Up', type: 'number', min: 1, max: 9, default: 4},
    {
      name: 'tilt',
      label: 'Tilt',
      type: 'slider',
      min: 0,
      max: 100,
      default: 50,
    },
    {
      name: 'colors',
      label: 'Colors',
      type: 'select',
      options: [
        {value: 'branches', label: 'Branches'},
        {value: 'neutral', label: 'Neutral'},
      ],
      default: 'branches',
    },
  ],
  request: ({grampsId, values}) => ({rules: rules(grampsId, values.up)}),
  ...overrides,
})

function register(overrides) {
  registerPlugin('demo', {name: 'Demo'})
  const host = createHost('demo')
  host.registerTranslations({de: {'Demo chart': 'Beispiel', Up: 'Hoch'}})
  host.registerChart(chart(overrides))
}

const person = grampsId => ({
  gramps_id: grampsId,
  handle: grampsId,
  profile: {name_given: 'Ann', name_surname: 'Lee', sex: 'F'},
})

async function mountTree({path = {}, settings = {}, lang = 'en'} = {}) {
  const initial = getInitialAppState()
  const view = new GrampsjsViewTree()
  const updateSettings = vi.fn()
  const apiGet = vi.fn(async () => ({data: [person('I1')]}))
  const allSettings = {homePerson: 'I1', ...settings}
  Object.assign(view, {
    active: true,
    settings: allSettings,
    appState: {
      ...initial,
      path: {page: 'tree', pageId: '', pageId2: '', pageId3: '', ...path},
      settings: allSettings,
      i18n: {strings: {}, lang},
      dbInfo: {gramps_webapi: {version: '3.27.0'}},
      apiGet,
      updateSettings,
    },
  })
  const navs = []
  view.addEventListener('nav', e => navs.push(e.detail))
  document.body.append(view)
  await view.updateComplete
  await new Promise(resolve => {
    setTimeout(resolve)
  })
  await view.updateComplete
  const element = () => view.renderRoot.querySelector('demo-chart')
  return {view, navs, apiGet, updateSettings, element}
}

const path = {pageId: 'demo.tree', pageId2: 'I1'}

beforeEach(() => setPluginsSettled(true))

afterEach(() => {
  document.body.innerHTML = ''
  unregisterPlugin('demo')
  setPluginsSettled(false)
})

describe('registerChart', () => {
  it('registers a chart and removes it with its plugin', () => {
    register()
    expect(getCharts().map(({id, tag}) => [id, tag])).toEqual([
      ['demo.tree', 'demo-chart'],
    ])
    unregisterPlugin('demo')
    expect(getCharts()).toEqual([])
  })

  const number = {name: 'up', label: 'Up', type: 'number', default: 1}
  it.each([
    ['a foreign element', {tag: 'other-chart'}],
    ['no title', {title: ''}],
    ['no request', {request: undefined}],
    ['an unknown setting type', {settings: [{...number, type: 'text'}]}],
    ['a default that is no number', {settings: [{...number, default: '1'}]}],
    ['a fractional number', {settings: [{...number, default: 0.5}]}],
    ['a slider without limits', {settings: [{...number, type: 'slider'}]}],
    ['two settings of one name', {settings: [number, number]}],
    [
      'a default that is no option',
      {
        settings: [
          {...number, type: 'select', options: [{value: 'a', label: 'A'}]},
        ],
      },
    ],
  ])('rejects a chart with %s', (_, overrides) => {
    expect(() => register(overrides)).toThrow()
    expect(getCharts()).toEqual([])
  })
})

describe('a plugin chart in the tree view', () => {
  it('gets the people it requested, its settings and both people', async () => {
    register()
    const {element, apiGet, navs} = await mountTree({
      path: {...path, pageId3: 'I2'},
      settings: {'plugin.demo.tree.up': 6, 'plugin.demo.tree.colors': 'gone'},
    })
    const url = decodeURIComponent(apiGet.mock.calls[0][0])
    expect(url).toContain(JSON.stringify(rules('I1', 6)))
    expect(url).not.toContain('extend')
    expect(element()).toMatchObject({
      active: true,
      grampsId: 'I1',
      connectedId: 'I2',
      bloodOnly: false,
      values: {up: 6, tilt: 50, colors: 'branches'},
    })
    expect(element().data.map(p => p.gramps_id)).toEqual(['I1'])
    expect(navs).toEqual([])
  })

  it('keeps the same values while no setting changes', async () => {
    register()
    const {view, element} = await mountTree({path})
    const {values} = element()
    view.appState = {...view.appState}
    await view.updateComplete
    expect(element().values).toBe(values)
  })

  it('is a translated tab with its settings in the dialog', async () => {
    register()
    const {view} = await mountTree({path, lang: 'de'})
    const {options} = view.renderRoot.querySelector('grampsjs-pill-toggle')
    expect(options.at(-1)).toEqual({
      value: 'demo.tree',
      label: 'Beispiel',
      icon: 'M1 1',
    })
    const dialog = view.renderRoot.querySelector('grampsjs-chart-settings')
    await dialog.updateComplete
    expect(dialog.renderRoot.querySelector('td').textContent).toBe('Hoch')
    expect(dialog.renderRoot.querySelector('md-slider').value).toBe(50)
  })

  it('has no settings button without settings', async () => {
    register({settings: undefined, connection: false})
    const {view} = await mountTree({path})
    expect(view.renderRoot.querySelector('#btn-controls')).toBe(null)
    expect(view.renderRoot.querySelector('#btn-connection')).toBe(null)
  })

  it('selects people', async () => {
    register()
    const {element, navs} = await mountTree({path: {...path, pageId3: 'I2'}})
    const select = detail =>
      element().dispatchEvent(
        new CustomEvent('chart:select-person', {bubbles: true, detail})
      )
    select({grampsId: 'I5'})
    select({grampsId: 'I2', connectedId: 'I1'})
    select({grampsId: 'I5', connectedId: ''})
    select({})
    expect(navs.map(nav => nav.path)).toEqual([
      'tree/demo.tree/I5/I2',
      'tree/demo.tree/I2/I1',
      'tree/demo.tree/I5',
    ])
  })

  it('looks up the name of a second person once, without loading people again', async () => {
    register()
    const {view, apiGet} = await mountTree({path})
    apiGet.mockClear()
    apiGet.mockResolvedValue({data: [person('I7')]})
    view.appState = {
      ...view.appState,
      path: {page: 'tree', ...path, pageId3: 'I7'},
    }
    await vi.waitFor(() => expect(view.connectedName).toContain('Ann'))
    view.requestUpdate()
    await view.updateComplete
    expect(apiGet).toHaveBeenCalledOnce()
    expect(apiGet.mock.calls[0][0]).toContain('gramps_id=I7')
  })

  it('changes only its own settings, within their limits', async () => {
    register()
    const {element, updateSettings} = await mountTree({path})
    const change = values =>
      element().dispatchEvent(
        new CustomEvent('chart:change-settings', {
          bubbles: true,
          detail: {values},
        })
      )
    change({up: 20, tilt: 'x', colors: 'neutral', homePerson: 'I9'})
    change({theme: 'dark'})
    expect(updateSettings.mock.calls).toEqual([
      [{'plugin.demo.tree.up': 9, 'plugin.demo.tree.colors': 'neutral'}, false],
    ])
  })

  it('is told when it is hidden and shown again', async () => {
    register()
    const {view, element} = await mountTree({path})
    view.active = false
    await view.updateComplete
    expect(element().active).toBe(false)
    view.active = true
    await view.updateComplete
    expect(element().active).toBe(true)
  })

  it('reports an error in its request', async () => {
    register({request: () => ({})})
    const errors = []
    const listener = e => errors.push(e.detail.message)
    window.addEventListener('grampsjs:error', listener)
    const {apiGet} = await mountTree({path})
    window.removeEventListener('grampsjs:error', listener)
    expect(errors).toEqual([
      'Plugin: The chart "demo.tree" requested no people',
    ])
    expect(apiGet).not.toHaveBeenCalled()
  })

  it('keeps blood relatives only when the chart changes', async () => {
    register()
    const {view} = await mountTree({
      path: {pageId: 'relationship', pageId2: 'I1', pageId3: 'I2'},
    })
    view.setChartState({bloodOnly: true})
    view.appState = {
      ...view.appState,
      path: {page: 'tree', ...path, pageId3: 'I2'},
    }
    await view.updateComplete
    expect(view.renderRoot.querySelector('demo-chart').bloodOnly).toBe(true)
  })
})

describe('a URL of a plugin chart', () => {
  it('waits for the plugin', async () => {
    setPluginsSettled(false)
    const {view, element, navs, apiGet} = await mountTree({path})
    expect(view.renderRoot.querySelector('md-circular-progress')).not.toBe(null)
    expect(navs).toEqual([])
    expect(apiGet).not.toHaveBeenCalled()
    register()
    await view.updateComplete
    expect(element().grampsId).toBe('I1')
    expect(apiGet).toHaveBeenCalledOnce()
    expect(navs).toEqual([])
  })

  it('becomes the preferred chart if there is no such plugin', async () => {
    setPluginsSettled(false)
    const {view, navs} = await mountTree({
      path,
      settings: {treeDefaultView: 'fan'},
    })
    setPluginsSettled()
    await view.updateComplete
    expect(navs).toEqual([{path: 'tree/fan/I1', replace: true}])
  })

  it('becomes the default chart if the preferred one is gone', async () => {
    const {navs} = await mountTree({settings: {treeDefaultView: 'demo.tree'}})
    expect(navs[0]).toEqual({path: 'tree/ancestor/I1', replace: true})
  })

  it('does not hold up built-in charts', async () => {
    setPluginsSettled(false)
    const {view} = await mountTree({path: {pageId: 'fan', pageId2: 'I1'}})
    expect(view.chart).toBe('fan')
    expect(view.renderRoot.querySelector('grampsjs-fan-chart')).not.toBe(null)
  })
})

it('offers plugin charts as the default tree view', async () => {
  register()
  const view = document.createElement('grampsjs-view-settings-user')
  const updateSettings = vi.fn()
  view.appState = {
    ...getInitialAppState(),
    i18n: {strings: {}, lang: 'de'},
    settings: {treeDefaultView: 'demo.tree'},
    updateSettings,
  }
  const container = document.createElement('div')
  render(view.renderTreePreferences(), container)
  const option = container.querySelector('[value="demo.tree"]')
  expect(option.textContent.trim()).toBe('Beispiel')
  expect(option.hasAttribute('selected')).toBe(true)
  view._handleDefaultTreeViewChange({target: {value: 'demo.tree'}})
  expect(updateSettings).toHaveBeenCalledWith({treeDefaultView: 'demo.tree'})
})
