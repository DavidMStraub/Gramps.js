import {describe, it, expect, afterEach, vi} from 'vitest'
import {connectionLabel} from '../../src/components/GrampsjsPersonRelationship.js'

const step = (handle, link, label) => ({
  handle,
  link,
  relationship_string: label,
})

// A chain through two marriages has no label; one through a marriage and a
// sibling does
const twoMarriages = {
  steps: [
    step('A', null, ''),
    step('S', 'spouse', 'wife'),
    step('B', 'spouse', null),
  ],
}
const sisterInLaw = {
  steps: [
    step('A', null, ''),
    step('S', 'spouse', 'wife'),
    step('C', 'sibling', 'sister-in-law'),
  ],
}

describe('connectionLabel', () => {
  it('returns the label of the first chain that has one', () => {
    expect(connectionLabel([twoMarriages, sisterInLaw])).toBe('sister-in-law')
  })

  it('returns an empty string without a labelled chain', () => {
    expect(connectionLabel([twoMarriages])).toBe('')
    expect(connectionLabel([])).toBe('')
    expect(connectionLabel(undefined)).toBe('')
  })
})

function deferred() {
  let settle
  const promise = new Promise(resolve => {
    settle = resolve
  })
  return {promise, resolve: settle}
}

function createElement({version = '3.26.0', relations = {}, paths = {}}) {
  const apiGet = vi.fn(url => {
    const [, person1, person2, rest] = url.match(
      /^\/api\/relations\/([^/]+)\/([^/?]+)(\/paths)?/
    )
    const key = `${person1}-${person2}`
    if (rest) {
      return paths[key] ?? Promise.resolve({data: []})
    }
    return Promise.resolve({data: {relationship_string: relations[key] ?? ''}})
  })
  const el = document.createElement('grampsjs-person-relationship')
  el.appState = {
    i18n: {lang: 'en', strings: {}},
    dbInfo: {gramps_webapi: {version}},
    apiGet,
  }
  el.person1 = 'A'
  el.person2 = 'C'
  return {el, apiGet}
}

const pathCalls = apiGet =>
  apiGet.mock.calls.filter(([url]) => url.includes('/paths'))

const relationCalls = apiGet =>
  apiGet.mock.calls.filter(([url]) => !url.includes('/paths'))

async function settled(el) {
  await vi.waitFor(() => expect(el.loading).toBe(false))
  await el.updateComplete
  return el.shadowRoot.textContent.trim()
}

describe('GrampsjsPersonRelationship', () => {
  let element

  afterEach(() => {
    element?.remove()
  })

  it('shows the relationship through a marriage without a blood relationship', async () => {
    const {el, apiGet} = createElement({
      paths: {'A-C': Promise.resolve({data: [twoMarriages, sisterInLaw]})},
    })
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('sister-in-law')
    expect(pathCalls(apiGet)[0][0]).toBe(
      '/api/relations/A/C/paths?max=5&locale=en'
    )
  })

  it('keeps a blood relationship without loading the chains', async () => {
    const {el, apiGet} = createElement({relations: {'A-C': 'fourth cousin'}})
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('fourth cousin')
    expect(pathCalls(apiGet)).toHaveLength(0)
  })

  it('shows Not Related when no chain has a label', async () => {
    const {el} = createElement({
      paths: {'A-C': Promise.resolve({data: [twoMarriages]})},
    })
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('Not Related')
  })

  it('does not load the chains from an API before 3.26', async () => {
    const {el, apiGet} = createElement({version: '3.25.3'})
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('Not Related')
    expect(pathCalls(apiGet)).toHaveLength(0)
  })

  it.each([
    ['3.26.2', 20],
    ['3.27.0', 99],
  ])('searches the depth an API %s handles quickly', async (version, depth) => {
    const {el, apiGet} = createElement({
      version,
      relations: {'A-C': 'fourth cousin'},
    })
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('fourth cousin')
    expect(relationCalls(apiGet)[0][0]).toBe(
      `/api/relations/A/C?depth=${depth}&locale=en`
    )
  })

  it('drops the chains of people no longer shown', async () => {
    const pending = deferred()
    const {el} = createElement({
      relations: {'A-D': 'brother'},
      paths: {'A-C': pending.promise},
    })
    element = el
    document.body.append(el)
    await vi.waitFor(() => expect(el.appState.apiGet).toHaveBeenCalledTimes(2))
    el.person2 = 'D'
    await el.updateComplete
    pending.resolve({data: [sisterInLaw]})
    expect(await settled(el)).toBe('brother')
    await pending.promise
    await el.updateComplete
    expect(el.shadowRoot.textContent.trim()).toBe('brother')
  })
})
