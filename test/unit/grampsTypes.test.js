import {afterEach, describe, expect, it, vi} from 'vitest'

import {
  clearGrampsTypes,
  getGrampsTypes,
  grampsTypesKey,
} from '../../src/grampsTypes.js'
import '../../src/components/GrampsjsFormSelectType.js'

const TYPES = {default: {event_types: ['Birth']}, custom: {}}

function makeAppState(response = {data: TYPES}, tree = 'tree-a') {
  return {
    auth: {tabTreeId: tree},
    apiGet: vi.fn().mockResolvedValue(response),
  }
}

describe('getGrampsTypes', () => {
  afterEach(() => {
    clearGrampsTypes()
  })

  it('fetches the types once for all callers', async () => {
    const appState = makeAppState()
    const [a, b] = await Promise.all([
      getGrampsTypes(appState),
      getGrampsTypes(appState),
    ])
    await getGrampsTypes(appState)
    expect(a.data).toEqual(TYPES)
    expect(b.data).toEqual(TYPES)
    expect(appState.apiGet).toHaveBeenCalledTimes(1)
    expect(appState.apiGet).toHaveBeenCalledWith('/api/types/')
  })

  it('fetches again after the data changed, not before', async () => {
    const appState = makeAppState()
    await getGrampsTypes(appState)
    window.dispatchEvent(new CustomEvent('db:changed'))
    expect(appState.apiGet).toHaveBeenCalledTimes(1)
    await getGrampsTypes(appState)
    expect(appState.apiGet).toHaveBeenCalledTimes(2)
  })

  it('fetches again for another tree', async () => {
    const appState = makeAppState()
    await getGrampsTypes(appState)
    appState.auth.tabTreeId = 'tree-b'
    await getGrampsTypes(appState)
    expect(appState.apiGet).toHaveBeenCalledTimes(2)
  })

  it('tries again after an error', async () => {
    const appState = makeAppState({error: 'Network error'})
    const res = await getGrampsTypes(appState)
    expect(res.error).toBe('Network error')
    await getGrampsTypes(appState)
    expect(appState.apiGet).toHaveBeenCalledTimes(2)
  })
})

describe('grampsTypesKey', () => {
  it('changes after the data changed and for another tree', () => {
    const appState = makeAppState()
    const key = grampsTypesKey(appState)
    expect(grampsTypesKey(appState)).toBe(key)
    window.dispatchEvent(new CustomEvent('db:changed'))
    const changed = grampsTypesKey(appState)
    expect(changed).not.toBe(key)
    appState.auth.tabTreeId = 'tree-b'
    expect(grampsTypesKey(appState)).not.toBe(changed)
  })
})

describe('grampsjs-form-select-type', () => {
  afterEach(() => {
    clearGrampsTypes()
  })

  const flush = () => new Promise(resolve => setTimeout(resolve, 0))

  // An update as when the view that holds the select is shown
  async function show(select, appState) {
    // eslint-disable-next-line no-param-reassign
    select.appState = appState
    select.willUpdate(new Map([['appState', undefined]]))
    await flush()
  }

  function makeSelect() {
    const select = document.createElement('grampsjs-form-select-type')
    select.typeName = 'event_types'
    return select
  }

  it('loads the types again when shown after the data changed', async () => {
    const appState = makeAppState()
    const select = makeSelect()
    await show(select, appState)
    expect(select.getTypes()).toEqual(['Birth'])

    await show(select, {...appState})
    expect(appState.apiGet).toHaveBeenCalledTimes(1)

    const custom = {...TYPES, custom: {event_types: ['Graduation party']}}
    appState.apiGet.mockResolvedValue({data: custom})
    window.dispatchEvent(new CustomEvent('db:changed'))
    await show(select, {...appState})
    expect(appState.apiGet).toHaveBeenCalledTimes(2)
    expect(select.getTypes()).toEqual(['Birth', 'Graduation party'])
  })

  it('sets the default once the types are loaded', async () => {
    const select = makeSelect()
    select.defaultValue = 'Birth'
    await show(select, makeAppState())
    select.updated()
    expect(select.value).toBe('Birth')
  })

  it('keeps a custom type being entered when the types load again', async () => {
    const select = makeSelect()
    select.defaultValue = 'Birth'
    await show(select, makeAppState())
    select.updated()
    select._hasCustomType = true
    select.value = 'Interview'
    // the types loaded again, e.g. after a tag was created in the form
    select._types = {...TYPES}
    select.updated()
    expect(select.value).toBe('Interview')
  })

  it('restores the default after a reset', async () => {
    const select = makeSelect()
    select.defaultValue = 'Birth'
    await show(select, makeAppState())
    select.updated()
    select.value = 'Death'
    select.reset()
    expect(select.value).toBe('')
    select.updated()
    expect(select.value).toBe('Birth')
  })

  it('sets the default when the types load after an error', async () => {
    const appState = makeAppState({error: 'Network error'})
    const select = makeSelect()
    select.defaultValue = 'Birth'
    await show(select, appState)
    select.updated()
    expect(select.value).toBe('')

    appState.apiGet.mockResolvedValue({data: TYPES})
    await show(select, {...appState})
    select.updated()
    expect(select.value).toBe('Birth')
  })

  it('tries again when shown after an error, not on its own update', async () => {
    const appState = makeAppState({error: 'Network error'})
    const select = makeSelect()
    await show(select, appState)
    expect(select._types).toEqual({})

    select.willUpdate(new Map([['_types', null]]))
    await flush()
    expect(appState.apiGet).toHaveBeenCalledTimes(1)

    appState.apiGet.mockResolvedValue({data: TYPES})
    await show(select, {...appState})
    expect(appState.apiGet).toHaveBeenCalledTimes(2)
    expect(select.getTypes()).toEqual(['Birth'])
  })
})
