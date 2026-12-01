import {describe, it, expect, vi, afterEach} from 'vitest'
import '../../src/components/GrampsjsChat.js'
import {openExternalLinkInNewTab} from '../../src/components/GrampsjsChatMessage.js'
import {apiPutPostDelete} from '../../src/api.js'
import {APP_VERSION} from '../../src/version.js'

describe('the version of the app', () => {
  it('is dev when the build has not filled it in', () => {
    expect(APP_VERSION).toBe('dev')
  })
})

describe('the Gramps-Client header', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('is sent with a chat request', async () => {
    const chat = document.createElement('grampsjs-chat')
    chat.appState = {
      i18n: {strings: {}},
      apiPost: vi.fn().mockResolvedValue({data: {response: 'Done'}}),
    }
    chat.messages = [{role: 'human', message: 'How do I merge two people?'}]
    await chat._generateResponse()

    const [endpoint, , options] = chat.appState.apiPost.mock.calls[0]
    expect(endpoint).toMatch(/^\/api\/chat\//)
    expect(options.headers).toEqual({'Gramps-Client': 'Gramps Web/dev'})
  })

  it('is added to the headers of the request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: () => Promise.resolve({}),
        headers: {get: () => null},
      })
    )
    const auth = {getValidAccessToken: vi.fn().mockResolvedValue('token')}
    await apiPutPostDelete(
      auth,
      'POST',
      '/api/chat/',
      {query: 'q'},
      {headers: {'Gramps-Client': 'Gramps Web/26.11.3'}}
    )

    const [, request] = fetch.mock.calls[0]
    expect(request.headers).toEqual({
      'Gramps-Client': 'Gramps Web/26.11.3',
      Accept: 'application/json',
      Authorization: 'Bearer token',
      'Content-Type': 'application/json',
    })
  })
})

describe('links in chat answers', () => {
  const link = href => {
    const a = document.createElement('a')
    a.setAttribute('href', href)
    openExternalLinkInNewTab(a)
    return a
  }

  it('open other sites in a new tab', () => {
    const a = link('https://www.grampsweb.org/user-guide/merge/')
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('leave pages of the app to the router', () => {
    for (const href of ['/person/I0044', `${window.location.origin}/places`]) {
      const a = link(href)
      expect(a.hasAttribute('target')).toBe(false)
      expect(a.hasAttribute('rel')).toBe(false)
    }
  })

  it('leave mail links as they are', () => {
    expect(link('mailto:a@example.com').hasAttribute('target')).toBe(false)
  })

  it('leave other elements as they are', () => {
    const p = document.createElement('p')
    openExternalLinkInNewTab(p)
    expect(p.hasAttribute('target')).toBe(false)
  })
})
