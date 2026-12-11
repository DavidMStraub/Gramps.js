import {afterEach, describe, expect, it, vi} from 'vitest'

import {clearGrampsTypes, getGrampsTypes} from '../../src/grampsTypes.js'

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
