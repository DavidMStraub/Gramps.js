import {describe, it, expect, afterEach, vi} from 'vitest'
import {
  bloodDistance,
  connectionLabel,
  marriageConnection,
  orderRelationships,
} from '../../src/components/GrampsjsPersonRelationship.js'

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

// A father-in-law: through the wife to her father
const fatherInLaw = {
  steps: [
    step('A', null, ''),
    step('S', 'spouse', 'wife'),
    step('C', 'parent', 'father-in-law'),
  ],
}
// The wife's first cousin, five links away
const cousinInLaw = {
  steps: [
    step('A', null, ''),
    step('S', 'spouse', 'wife'),
    step('SP', 'parent', 'father-in-law'),
    step('SG', 'parent', 'grandfather-in-law'),
    step('SU', 'child', 'uncle-in-law'),
    step('C', 'child', 'cousin-in-law'),
  ],
}
// A blood relative found as a chain, without a marriage
const cousin = {
  steps: [
    step('A', null, ''),
    step('P', 'parent', 'father'),
    step('G', 'parent', 'grandfather'),
    step('U', 'child', 'uncle'),
    step('C', 'child', 'first cousin'),
  ],
}

describe('marriageConnection', () => {
  it('returns the first labelled chain through a marriage', () => {
    expect(marriageConnection([cousin, twoMarriages, fatherInLaw])).toEqual({
      label: 'father-in-law',
      links: 2,
    })
  })

  it('returns null without a labelled chain through a marriage', () => {
    expect(marriageConnection([cousin, twoMarriages])).toBe(null)
    expect(marriageConnection(undefined)).toBe(null)
  })
})

describe('bloodDistance', () => {
  it('adds the generations to the common ancestor', () => {
    expect(
      bloodDistance({
        relationship_string: 'first cousin',
        distance_common_origin: 2,
        distance_common_other: 2,
      })
    ).toBe(4)
  })

  it('returns null without a blood relationship', () => {
    expect(
      bloodDistance({
        relationship_string: '',
        distance_common_origin: -1,
        distance_common_other: -1,
      })
    ).toBe(null)
    expect(bloodDistance({relationship_string: 'brother'})).toBe(null)
    expect(bloodDistance(undefined)).toBe(null)
  })
})

describe('orderRelationships', () => {
  const marriage = {label: 'father-in-law', links: 2}

  it('puts a shorter chain through a marriage first', () => {
    expect(orderRelationships('15th cousin', 31, marriage)).toEqual([
      'father-in-law',
      '15th cousin',
    ])
  })

  it('keeps the blood relationship first if it is as close', () => {
    expect(orderRelationships('nephew', 2, marriage)).toEqual([
      'nephew',
      'father-in-law',
    ])
  })

  it('shows a relationship only once', () => {
    expect(orderRelationships('father-in-law', 4, marriage)).toEqual([
      'father-in-law',
    ])
    expect(orderRelationships('cousin', 4, null)).toEqual(['cousin'])
  })
})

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
    const relation = relations[key] ?? ''
    return Promise.resolve({
      data:
        typeof relation === 'string'
          ? {relationship_string: relation}
          : relation,
    })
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

const blood = (label, origin, other) => ({
  relationship_string: label,
  distance_common_origin: origin,
  distance_common_other: other,
})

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

  it('keeps a close blood relationship without loading the chains', async () => {
    const {el, apiGet} = createElement({
      relations: {'A-C': blood('grandfather', 2, 0)},
    })
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('grandfather')
    expect(pathCalls(apiGet)).toHaveLength(0)
  })

  it('shows a closer relationship through a marriage first', async () => {
    const {el} = createElement({
      relations: {'A-C': blood('fifteenth cousin', 16, 15)},
      paths: {'A-C': Promise.resolve({data: [fatherInLaw]})},
    })
    element = el
    document.body.append(el)
    await settled(el)
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('.other')).toBeTruthy()
    )
    expect(el.shadowRoot.textContent.trim()).toMatch(
      /^father-in-law\s+fifteenth cousin$/
    )
    expect(el.shadowRoot.querySelector('.other').textContent).toBe(
      'fifteenth cousin'
    )
  })

  it('shows a farther relationship through a marriage second', async () => {
    const {el} = createElement({
      relations: {'A-C': blood('first cousin', 2, 2)},
      paths: {'A-C': Promise.resolve({data: [cousin, cousinInLaw]})},
    })
    element = el
    document.body.append(el)
    await settled(el)
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('.other')).toBeTruthy()
    )
    expect(el.shadowRoot.querySelector('.other').textContent).toBe(
      'cousin-in-law'
    )
    expect(el.shadowRoot.textContent.trim()).toMatch(/^first cousin\s/)
  })

  it('shows a distant blood relationship alone without a marriage', async () => {
    const {el, apiGet} = createElement({
      relations: {'A-C': blood('first cousin', 2, 2)},
      paths: {'A-C': Promise.resolve({data: [cousin]})},
    })
    element = el
    document.body.append(el)
    await vi.waitFor(() => expect(pathCalls(apiGet)).toHaveLength(1))
    expect(await settled(el)).toBe('first cousin')
    expect(el.shadowRoot.querySelector('.other')).toBe(null)
  })

  it('links the relationship to its href', async () => {
    const {el} = createElement({
      relations: {'A-C': blood('grandfather', 2, 0)},
    })
    el.href = 'tree/relationship/I2/I1'
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('grandfather')
    const link = el.shadowRoot.querySelector('a')
    expect(link.getAttribute('href')).toBe('/tree/relationship/I2/I1')
    expect(link.textContent.trim()).toBe('grandfather')
  })

  it('links neither Not Related nor the person themselves', async () => {
    const {el} = createElement({
      paths: {'A-C': Promise.resolve({data: [twoMarriages]})},
    })
    el.href = 'tree/relationship/I2/I1'
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('Not Related')
    expect(el.shadowRoot.querySelector('a')).toBe(null)
    el.remove()
    const {el: self} = createElement({})
    self.person2 = 'A'
    self.href = 'tree/relationship/I1/I1'
    element = self
    document.body.append(self)
    expect(await settled(self)).toBe('self')
    expect(self.shadowRoot.querySelector('a')).toBe(null)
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
