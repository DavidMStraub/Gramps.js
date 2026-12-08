import {describe, expect, it, vi} from 'vitest'

import {
  canLinkInTree,
  fetchLinkedPeople,
  linkedPersonGrampsId,
  personHandleChange,
  supportsPersonLink,
} from '../../src/userPersonLink.js'

const dbInfo = version => ({gramps_webapi: {version}})

describe('supportsPersonLink', () => {
  it('needs API 3.27.0', () => {
    expect(supportsPersonLink(dbInfo('3.26.4'))).toBe(false)
    expect(supportsPersonLink(dbInfo('3.27.0'))).toBe(true)
    expect(supportsPersonLink(dbInfo('4.0.0'))).toBe(true)
    expect(supportsPersonLink({})).toBe(false)
  })
})

describe('canLinkInTree', () => {
  it('allows every user in a single-tree setup', () => {
    expect(canLinkInTree({name: 'a', tree: ''}, '', false)).toBe(true)
    expect(canLinkInTree({name: 'a', tree: 'x'}, 'y', false)).toBe(true)
  })

  it('allows only users of the own tree in a multi-tree setup', () => {
    expect(canLinkInTree({name: 'a', tree: 'x'}, 'x', true)).toBe(true)
    expect(canLinkInTree({name: 'a', tree: 'y'}, 'x', true)).toBe(false)
    expect(canLinkInTree({name: 'a', tree: ''}, '', true)).toBe(false)
    expect(canLinkInTree({name: 'a'}, 'x', true)).toBe(false)
  })

  it('refuses a missing user', () => {
    expect(canLinkInTree(undefined, 'x', false)).toBe(false)
  })
})

describe('personHandleChange', () => {
  it('is undefined when the link did not change', () => {
    expect(personHandleChange('H1', 'H1')).toBeUndefined()
    expect(personHandleChange(null, null)).toBeUndefined()
    expect(personHandleChange(undefined, null)).toBeUndefined()
    expect(personHandleChange(null, undefined)).toBeUndefined()
  })

  it('returns the new handle', () => {
    expect(personHandleChange(null, 'H1')).toBe('H1')
    expect(personHandleChange('H1', 'H2')).toBe('H2')
  })

  it('returns null to remove the link', () => {
    expect(personHandleChange('H1', null)).toBeNull()
    expect(personHandleChange('H1', undefined)).toBeNull()
  })
})

describe('fetchLinkedPeople', () => {
  it('fetches each handle once and keys the people by handle', async () => {
    const apiGet = vi.fn().mockResolvedValue({
      data: [
        {handle: 'H1', gramps_id: 'I1'},
        {handle: 'H2', gramps_id: 'I2'},
      ],
    })
    const people = await fetchLinkedPeople({apiGet}, ['H1', null, 'H2', 'H1'])
    expect(apiGet).toHaveBeenCalledTimes(1)
    expect(apiGet.mock.calls[0][0]).toContain('handles=H1,H2&')
    expect(Object.keys(people)).toEqual(['H1', 'H2'])
    expect(people.H2.gramps_id).toBe('I2')
  })

  it('leaves out people the API does not return', async () => {
    const apiGet = vi.fn().mockResolvedValue({data: [{handle: 'H1'}]})
    const people = await fetchLinkedPeople({apiGet}, ['H1', 'MISSING'])
    expect(people.MISSING).toBeUndefined()
  })

  it('makes no request without handles', async () => {
    const apiGet = vi.fn()
    expect(await fetchLinkedPeople({apiGet}, [null, undefined])).toEqual({})
    expect(apiGet).not.toHaveBeenCalled()
  })

  it('returns nothing on an error', async () => {
    const apiGet = vi.fn().mockResolvedValue({error: 'Forbidden'})
    expect(await fetchLinkedPeople({apiGet}, ['H1'])).toEqual({})
  })
})

describe('linkedPersonGrampsId', () => {
  const appState = responses => ({
    apiGet: vi.fn(url =>
      Promise.resolve(
        url.startsWith('/api/users/') ? responses.user : responses.people
      )
    ),
  })

  it('returns the Gramps ID of the linked person', async () => {
    const state = appState({
      user: {data: {name: 'a', person_handle: 'H1'}},
      people: {data: [{handle: 'H1', gramps_id: 'I0044'}]},
    })
    expect(await linkedPersonGrampsId(state)).toBe('I0044')
  })

  it('returns an empty string without a link', async () => {
    const state = appState({user: {data: {name: 'a', person_handle: null}}})
    expect(await linkedPersonGrampsId(state)).toBe('')
    expect(state.apiGet).toHaveBeenCalledTimes(1)
  })

  it('returns an empty string for an API without links', async () => {
    const state = appState({user: {data: {name: 'a'}}})
    expect(await linkedPersonGrampsId(state)).toBe('')
  })

  it('returns an empty string when the person is not found', async () => {
    const state = appState({
      user: {data: {name: 'a', person_handle: 'H1'}},
      people: {data: []},
    })
    expect(await linkedPersonGrampsId(state)).toBe('')
  })

  it('returns an empty string when the user request fails', async () => {
    const state = appState({user: {error: 'Network error'}})
    expect(await linkedPersonGrampsId(state)).toBe('')
  })
})
