import {describe, it, expect, afterEach} from 'vitest'
import '../../src/components/GrampsjsChildren.js'
import '../../src/components/GrampsjsEvents.js'
import '../../src/components/GrampsjsPlaceRefs.js'
import '../../src/components/GrampsjsSourceCitations.js'

const mounted = []

async function mount(props, tag = 'grampsjs-children') {
  const el = document.createElement(tag)
  Object.assign(el, {
    appState: {i18n: {lang: 'en', strings: {}}},
    edit: true,
    ...props,
  })
  document.body.appendChild(el)
  mounted.push(el)
  await el.updateComplete
  return el
}

afterEach(() => {
  mounted.splice(0).forEach(el => el.remove())
})

const buttons = el => [...el.shadowRoot.querySelectorAll('md-icon-button')]
const tooltips = el => [...el.shadowRoot.querySelectorAll('grampsjs-tooltip')]

describe('editable list buttons', () => {
  const labels = [
    'Add existing child to family',
    'Add',
    'Edit',
    'Move Up',
    'Move Down',
    'Remove',
  ]

  it('have a label and a tooltip', async () => {
    const el = await mount()
    expect(buttons(el).map(b => b.getAttribute('aria-label'))).toEqual(labels)
    expect(tooltips(el).map(t => t.content)).toEqual(labels)
  })

  it.each([
    ['grampsjs-events', 'Share an existing event'],
    ['grampsjs-place-refs', 'Link to enclosing place'],
    ['grampsjs-source-citations', 'Select an existing citation'],
  ])('name what %s adds', async (tag, label) => {
    const el = await mount({hasShare: true}, tag)
    expect(buttons(el)[0].getAttribute('aria-label')).toBe(label)
    expect(tooltips(el)[0].content).toBe(label)
  })

  it('have the tooltip on an element that is never disabled', async () => {
    const el = await mount()
    expect(buttons(el).at(-1).disabled).toBe(true)
    expect(tooltips(el)).toHaveLength(labels.length)
    tooltips(el).forEach((tooltip, i) => {
      expect(tooltip.target.localName).toBe('span')
      expect(tooltip.target.contains(buttons(el)[i])).toBe(true)
    })
  })

  it('translate the label', async () => {
    const strings = {Remove: 'Entfernen'}
    const el = await mount({appState: {i18n: {lang: 'de', strings}}})
    expect(buttons(el).at(-1).getAttribute('aria-label')).toBe('Entfernen')
    expect(tooltips(el).at(-1).content).toBe('Entfernen')
  })

  it('are not shown outside edit mode', async () => {
    const el = await mount({edit: false})
    expect(buttons(el)).toEqual([])
  })
})
