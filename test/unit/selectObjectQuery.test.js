import {describe, it, expect, afterEach, vi} from 'vitest'
import '../../src/components/GrampsjsFormSelectObject.js'
import '../../src/components/GrampsjsFormUser.js'

// The picker with a stand-in for its dialog, which records the searches it
// opens with
function picker(props) {
  const el = document.createElement('grampsjs-form-select-object')
  Object.assign(el, props)
  const open = vi.fn()
  el.renderRoot = {querySelector: () => ({open})}
  return {el, open}
}

const mounted = []

afterEach(() => {
  mounted.splice(0).forEach(el => el.remove())
})

describe('search of the object picker', () => {
  it('opens with the default search each time', () => {
    const {el, open} = picker({defaultQuery: 'Anna Berger'})
    el.open()
    el.open()
    expect(open.mock.calls).toEqual([['Anna Berger'], ['Anna Berger']])
  })

  it('opens once with the initial search before the default one', () => {
    const {el, open} = picker({
      initialQuery: 'selected text',
      defaultQuery: 'Anna Berger',
    })
    el.open()
    el.open()
    expect(open.mock.calls).toEqual([['selected text'], ['Anna Berger']])
  })

  it('opens with an empty search without either', () => {
    const {el, open} = picker({})
    el.open()
    expect(open.mock.calls).toEqual([['']])
  })
})

describe('person of a user', () => {
  it('searches for the full name of the user', async () => {
    const el = document.createElement('grampsjs-form-user')
    Object.assign(el, {
      appState: {i18n: {lang: 'en', strings: {}}},
      personLink: true,
      data: {name: 'anna', full_name: 'Anna Berger', role: 1},
    })
    document.body.appendChild(el)
    mounted.push(el)
    await el.updateComplete
    const list = el.shadowRoot.querySelector('grampsjs-form-select-object-list')
    expect(list.defaultQuery).toBe('Anna Berger')
  })
})
