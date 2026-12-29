import {afterEach, beforeEach, describe, it, expect, vi} from 'vitest'
import '../../src/components/GrampsjsChartSettings.js'
import {chartDefinitions} from '../../src/views/treeChartDefinitions.js'
import {chartSettingValues} from '../../src/views/chartSettings.js'

async function mount(chart) {
  const element = document.createElement('grampsjs-chart-settings')
  element.appState = {i18n: {strings: {}, lang: 'en'}}
  const show = async id => {
    const definition = chartDefinitions[id]
    element.settings = definition.settings
    element.values = chartSettingValues(definition)
    await element.updateComplete
  }
  const changes = []
  element.addEventListener('chart-settings:changed', e =>
    changes.push(e.detail.changes)
  )
  document.body.append(element)
  await show(chart)
  const input = name => element.renderRoot.querySelector(`#setting-${name}`)
  const change = (name, value) => {
    input(name).value = String(value)
    input(name).dispatchEvent(new Event('change'))
  }
  return {element, show, changes, input, change}
}

describe('GrampsjsChartSettings', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('saves only the last of quick changes', async () => {
    const {change, changes} = await mount('relationship')
    for (const value of [3, 4, 5]) {
      change('separation', value)
      vi.advanceTimersByTime(200)
    }
    expect(changes).toEqual([])
    vi.runAllTimers()
    expect(changes).toEqual([{relationshipChartAnc: 5}])
  })

  it('saves each of two settings changed together', async () => {
    const {change, changes} = await mount('hourglass')
    change('ancestors', 3)
    change('descendants', 7)
    vi.runAllTimers()
    expect(changes).toEqual([{hourglassChartAnc: 3}, {hourglassChartDesc: 7}])
  })

  it('saves a change of a chart that is no longer shown', async () => {
    const {change, changes, show} = await mount('relationship')
    change('separation', 5)
    await show('fan')
    vi.runAllTimers()
    expect(changes).toEqual([{relationshipChartAnc: 5}])
  })

  it('saves and shows a value raised to the minimum and skips an empty field', async () => {
    const {change, changes, input} = await mount('relationship')
    change('separation', -3)
    vi.runAllTimers()
    expect(input('separation').value).toBe('0')
    change('separation', 3)
    change('separation', '')
    vi.runAllTimers()
    expect(changes).toEqual([{relationshipChartAnc: 0}])
  })

  it('saves a high degree of separation unchanged', async () => {
    const {change, changes, input} = await mount('relationship')
    change('separation', 40)
    vi.runAllTimers()
    expect(input('separation').value).toBe('40')
    expect(changes).toEqual([{relationshipChartAnc: 40}])
  })

  it('drops a waiting change on reset and shows the default', async () => {
    const {element, change, changes, input} = await mount('relationship')
    change('separation', 3)
    element._resetSettings()
    vi.runAllTimers()
    expect(input('separation').value).toBe('2')
    expect(changes).toEqual([
      {
        relationshipChartAnc: 2,
        relationshipChartNameDisplayFormat:
          chartDefinitions.relationship.settings[1].default,
      },
    ])
  })

  it('shows a value changed elsewhere', async () => {
    const {element, change, input} = await mount('relationship')
    change('separation', 3)
    vi.runAllTimers()
    element.values = {...element.values, separation: 7}
    await element.updateComplete
    expect(input('separation').value).toBe('7')
  })

  it('gives each setting its own input when the chart changes', async () => {
    const {element, show} = await mount('hourglass')
    const inputs = () => [
      ...element.renderRoot.querySelectorAll('[id^="setting-"]'),
    ]
    const hourglass = inputs()
    // The descendant chart has one setting less before the orientation
    await show('descendant')
    const descendant = inputs()
    expect(descendant.map(({id}) => id)).toEqual([
      'setting-descendants',
      'setting-orientation',
      'setting-nameDisplayFormat',
    ])
    expect(hourglass).not.toContain(descendant[2])
  })
})
