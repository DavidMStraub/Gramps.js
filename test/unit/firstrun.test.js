import {describe, it, expect, vi, beforeEach} from 'vitest'
import {GrampsJs} from '../../src/GrampsJs.js'
import {apiGetTokens} from '../../src/api.js'
import {passwordsMismatch} from '../../src/components/GrampsjsFirstRun.js'

vi.mock('../../src/api.js', async importActual => {
  const actual = await importActual()
  return {...actual, apiGetTokens: vi.fn()}
})

const fakeJwt = claims => `header.${btoa(JSON.stringify(claims))}.signature`

describe('password confirmation', () => {
  it('reports nothing while the confirmation is empty', () => {
    expect(passwordsMismatch('hunter2', '')).to.equal(false)
    expect(passwordsMismatch('', '')).to.equal(false)
  })

  it('reports a mismatch once the confirmation differs', () => {
    expect(passwordsMismatch('hunter2', 'hunter')).to.equal(true)
    expect(passwordsMismatch('hunter2', 'Hunter2')).to.equal(true)
  })

  it('accepts an exact repeat', () => {
    expect(passwordsMismatch('hunter2', 'hunter2')).to.equal(false)
  })

  it('treats a missing password as a mismatch for a typed confirmation', () => {
    expect(passwordsMismatch(undefined, 'hunter2')).to.equal(true)
  })
})

describe('first run onboarding', () => {
  it('requests the owner token without using stored auth tokens', async () => {
    const element = Object.create(GrampsJs.prototype)
    const apiPost = vi
      .fn()
      .mockResolvedValue({data: {access_token: 'first-run-token'}})

    element.appState = {
      path: {page: 'home', pageId: '', pageId2: ''},
      apiPost,
    }
    element._firstRunToken = ''

    element._fetchOnboardingToken()
    await Promise.resolve()

    expect(apiPost).toHaveBeenCalledWith(
      '/api/token/create_owner/',
      {},
      {
        dbChanged: false,
        saving: false,
        skipAuth: true,
      }
    )
    expect(element._firstRunToken).to.equal('first-run-token')
  })

  it('keeps the tree id when requesting a tree-specific owner token', async () => {
    const element = Object.create(GrampsJs.prototype)
    const apiPost = vi
      .fn()
      .mockResolvedValue({data: {access_token: 'first-run-token'}})

    element.appState = {
      path: {page: 'firstrun', pageId: 'tree-id', pageId2: ''},
      apiPost,
    }
    element._firstRunToken = ''

    element._fetchOnboardingToken()
    await Promise.resolve()

    expect(apiPost).toHaveBeenCalledWith(
      '/api/token/create_owner/',
      {tree: 'tree-id'},
      {dbChanged: false, saving: false, skipAuth: true}
    )
  })
})

describe('first run submit', () => {
  const makeElement = () => {
    const element = document.createElement('grampsjs-first-run')
    element.createRenderRoot()
    element.appState = {apiPut: vi.fn()}
    element._submitUser = vi.fn(async () => {
      element.stateUser = 3
    })
    return element
  }

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('creates no tree and offers to start once signed in', async () => {
    apiGetTokens.mockImplementation(async () => {
      localStorage.setItem('access_token', fakeJwt({}))
      return {}
    })
    const element = makeElement()
    element.appState.apiPost = vi.fn()

    await element._submit()

    expect(element._signedIn).to.equal(true)
    expect(element.appState.apiPost).not.toHaveBeenCalled()
  })

  it('does not offer to start if signing in failed', async () => {
    apiGetTokens.mockResolvedValue({error: 'Forbidden'})
    const element = makeElement()

    await element._submit()

    expect(element._signedIn).to.equal(false)
    expect(element._errorUser).to.equal('Forbidden')
  })

  it('stores no server configuration', async () => {
    // e-mail settings and the base URL are set in the server configuration,
    // see gramps-project/gramps-web-api#905
    apiGetTokens.mockImplementation(async () => {
      localStorage.setItem('access_token', fakeJwt({}))
      return {}
    })
    const element = makeElement()

    await element._submit()

    expect(element.appState.apiPut).not.toHaveBeenCalled()
  })
})
