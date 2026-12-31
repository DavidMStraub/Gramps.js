import {describe, it, expect, beforeEach, afterEach, vi} from 'vitest'
import {
  apiGet,
  apiGetTokens,
  apiRegisterUser,
  apiResetPassword,
  apiGetOIDCConfig,
  apiGetRegistrationEnabled,
  apiOIDCLogin,
  apiPutPostDelete,
  Auth,
  createTree,
  doLogout,
  getSettings,
  isTreeMismatch,
  REGISTER_RETRY_DELAY_MS,
  TreeMismatchError,
  updateSettings,
  updateTaskStatus,
} from '../../src/api.js'

// jwtDecode only base64-decodes the payload, so no signature is needed.
function makeFakeJwt(claims) {
  const encode = obj =>
    btoa(JSON.stringify(obj))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '')
  return `${encode({alg: 'HS256', typ: 'JWT'})}.${encode(claims)}.sig`
}

// Far-future expiry, so Auth treats the token as fresh and skips refreshing.
const exp = 9999999999

describe('apiGet authentication', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: () => Promise.resolve({}),
        headers: {get: () => null},
      })
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('includes Authorization header when auth is provided', async () => {
    const mockAuth = {
      getValidAccessToken: vi.fn().mockResolvedValue('test-token'),
    }

    await apiGet(mockAuth, '/api/tasks/test-123')

    expect(fetch).toHaveBeenCalled()
    const [, options] = fetch.mock.calls[0]
    expect(options.headers).to.have.property(
      'Authorization',
      'Bearer test-token'
    )
  })

  it('returns an error when auth is undefined and backend returns 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 401,
        ok: false,
        statusText: 'Unauthorized',
        json: () => Promise.resolve({error: {message: 'Unauthorized'}}),
        headers: {get: () => null},
      })
    )

    const result = await apiGet(undefined, '/api/tasks/test-123')

    expect(result.error).toBeDefined()
    expect(result.error).to.be.a('string')
  })
})

describe('apiGet conditional requests', () => {
  const mockAuth = {
    getValidAccessToken: vi.fn().mockResolvedValue('test-token'),
  }

  function stubResponse(status, headers = {}) {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status,
        ok: status === 200,
        statusText: '',
        json: () =>
          status === 304
            ? Promise.reject(new SyntaxError('empty body'))
            : Promise.resolve([{id: 1}]),
        headers: {get: name => headers[name] ?? null},
      })
    )
  }

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends no If-None-Match without an etag', async () => {
    stubResponse(200)
    await apiGet(mockAuth, '/api/transactions/history/')
    const [, options] = fetch.mock.calls[0]
    expect(options.headers).not.to.have.property('If-None-Match')
  })

  it('sends If-None-Match and reports a 304 as not modified', async () => {
    stubResponse(304, {ETag: '"abc"', 'X-Total-Count': '7'})
    const result = await apiGet(mockAuth, '/api/transactions/history/', {
      etag: '"abc"',
    })
    const [, options] = fetch.mock.calls[0]
    expect(options.headers).to.have.property('If-None-Match', '"abc"')
    expect(result).to.deep.equal({
      notModified: true,
      total_count: '7',
      etag: '"abc"',
    })
  })

  it('returns data and the new etag on a 200', async () => {
    stubResponse(200, {ETag: '"def"', 'X-Total-Count': '1'})
    const result = await apiGet(mockAuth, '/api/transactions/history/', {
      etag: '"abc"',
    })
    expect(result).to.deep.equal({
      data: [{id: 1}],
      total_count: '1',
      etag: '"def"',
    })
  })
})

describe('apiGetTokens error handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns error.message from JSON body on non-200 response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 422,
        statusText: 'UNPROCESSABLE ENTITY',
        json: () =>
          Promise.resolve({
            error: {
              message: 'username: Missing data for required field.',
            },
          }),
      })
    )

    const result = await apiGetTokens('', '')
    expect(result.error).toBe('username: Missing data for required field.')
  })

  it('falls back to statusText when JSON body has no error.message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 503,
        statusText: 'Service Unavailable',
        json: () => Promise.resolve({}),
      })
    )

    const result = await apiGetTokens('user', 'pass')
    expect(result.error).toBe('Service Unavailable')
  })

  it('falls back to Error <status> when JSON parse fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 503,
        statusText: '',
        json: () => Promise.reject(new SyntaxError('Unexpected token')),
      })
    )

    const result = await apiGetTokens('user', 'pass')
    expect(result.error).toBe('Error 503')
  })

  it('surfaces JSON parse failure on 200 response as an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 200,
        statusText: 'OK',
        json: () => Promise.reject(new SyntaxError('Unexpected token')),
      })
    )

    const result = await apiGetTokens('user', 'pass')
    expect(result.error).toBeDefined()
    expect(result.error).not.toBe('Access token missing in response')
  })
})

describe('createTree', () => {
  function makeAppState({postResult, putResult} = {}) {
    return {
      apiPost: vi
        .fn()
        .mockResolvedValue(postResult ?? {data: {id: 'tree-123'}}),
      apiPut: vi.fn().mockResolvedValue(putResult ?? {data: {}}),
      refreshTokenIfNeeded: vi.fn().mockResolvedValue(undefined),
    }
  }

  it('leaves the user without the tree unless asked', async () => {
    const appState = makeAppState()

    const result = await createTree(appState, 'Smith')

    expect(appState.apiPost).toHaveBeenCalledWith(
      '/api/trees/',
      {name: 'Smith'},
      {dbChanged: false}
    )
    expect(appState.apiPut).not.toHaveBeenCalled()
    expect(appState.refreshTokenIfNeeded).not.toHaveBeenCalled()
    expect(result).toEqual({data: {id: 'tree-123'}})
  })

  it('makes the tree the own one and refreshes the token', async () => {
    const appState = makeAppState()

    const result = await createTree(appState, 'Smith', {own: true})

    expect(appState.apiPut).toHaveBeenCalledWith(
      '/api/users/-/',
      {tree: 'tree-123'},
      {dbChanged: false}
    )
    expect(appState.refreshTokenIfNeeded).toHaveBeenCalledWith(true)
    expect(result).toEqual({data: {id: 'tree-123'}})
  })

  it('returns an error if no tree was created', async () => {
    const failed = makeAppState({postResult: {error: 'Not allowed'}})
    expect(await createTree(failed, 'Smith', {own: true})).toEqual({
      error: 'Not allowed',
    })
    const noId = makeAppState({postResult: {data: {}}})
    expect((await createTree(noId, 'Smith', {own: true})).error).to.be.a(
      'string'
    )
    expect(failed.apiPut).not.toHaveBeenCalled()
    expect(noId.apiPut).not.toHaveBeenCalled()
  })

  it('tells a failed assignment from a failed creation', async () => {
    const appState = makeAppState({putResult: {error: 'Not authorized'}})

    const result = await createTree(appState, 'Smith', {own: true})

    expect(result).toEqual({
      data: {id: 'tree-123'},
      ownError: 'Not authorized',
    })
    expect(appState.refreshTokenIfNeeded).not.toHaveBeenCalled()
  })
})

describe('apiResetPassword error handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns error.message from JSON body on unexpected status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 422,
        statusText: 'UNPROCESSABLE ENTITY',
        json: () =>
          Promise.resolve({error: {message: 'username: Missing field.'}}),
      })
    )

    const result = await apiResetPassword('user')
    expect(result.error).toBe('username: Missing field.')
  })

  it('falls back to statusText when response body is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 400,
        statusText: 'Bad Request',
        json: () => Promise.reject(new SyntaxError('Unexpected token')),
      })
    )

    const result = await apiResetPassword('user')
    expect(result.error).toBe('Bad Request')
  })
})

describe('apiRegisterUser error handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns error.message from JSON body on non-201 response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 422,
        statusText: 'UNPROCESSABLE ENTITY',
        json: () =>
          Promise.resolve({error: {message: 'password: Missing field.'}}),
      })
    )

    const result = await apiRegisterUser('user', 'pass', '', '', '')
    expect(result.error).toBe('password: Missing field.')
  })

  it('falls back to statusText when JSON body has no error.message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 500,
        statusText: 'Internal Server Error',
        json: () => Promise.resolve({}),
      })
    )

    const result = await apiRegisterUser('user', 'pass', '', '', '')
    expect(result.error).toBe('Internal Server Error')
  })
})

describe('e-mail language', () => {
  const created = {status: 201, json: () => Promise.resolve({})}
  // how API versions before 3.27.0 refuse the locale field
  const unknownLocale = {
    status: 422,
    statusText: 'UNPROCESSABLE ENTITY',
    json: () =>
      Promise.resolve({
        error: {
          message: 'json: locale: Unknown field.',
          messages: {json: {locale: ['Unknown field.']}},
        },
      }),
  }
  const body = call => JSON.parse(call[1].body)

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('asks for the password reset e-mail in the given language', async () => {
    const fetchMock = vi.fn().mockResolvedValue(created)
    vi.stubGlobal('fetch', fetchMock)
    await apiResetPassword('user', 'pt_BR')
    expect(fetchMock.mock.calls[0][0]).toMatch(
      /\/api\/users\/user\/password\/reset\/trigger\/\?locale=pt_BR$/
    )
  })

  it('sends no language for the password reset without one', async () => {
    const fetchMock = vi.fn().mockResolvedValue(created)
    vi.stubGlobal('fetch', fetchMock)
    await apiResetPassword('user')
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/trigger\/$/)
  })

  it('sends the language with the registration', async () => {
    const fetchMock = vi.fn().mockResolvedValue(created)
    vi.stubGlobal('fetch', fetchMock)
    const result = await apiRegisterUser('user', 'pw', 'a@b.c', 'A', 't', 'de')
    expect(result).toEqual({})
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(body(fetchMock.mock.calls[0])).toEqual({
      password: 'pw',
      email: 'a@b.c',
      full_name: 'A',
      tree: 't',
      locale: 'de',
    })
  })

  it('registers again without the language if the API refuses it', async () => {
    vi.useFakeTimers()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(unknownLocale)
      .mockResolvedValueOnce(created)
    vi.stubGlobal('fetch', fetchMock)
    const promise = apiRegisterUser('user', 'pw', 'a@b.c', 'A', '', 'de')
    await vi.advanceTimersByTimeAsync(REGISTER_RETRY_DELAY_MS)
    expect(await promise).toEqual({})
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(body(fetchMock.mock.calls[0]).locale).toBe('de')
    expect(body(fetchMock.mock.calls[1])).toEqual({
      password: 'pw',
      email: 'a@b.c',
      full_name: 'A',
    })
  })

  it('reports the error of the second registration attempt', async () => {
    vi.useFakeTimers()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(unknownLocale)
      .mockResolvedValueOnce({status: 409, json: () => Promise.resolve({})})
    vi.stubGlobal('fetch', fetchMock)
    const promise = apiRegisterUser('user', 'pw', 'a@b.c', 'A', '', 'de')
    await vi.advanceTimersByTimeAsync(REGISTER_RETRY_DELAY_MS)
    expect(await promise).toEqual({
      error: 'Username or e-mail already taken.',
    })
  })

  it('does not register again after other validation errors', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 422,
      json: () =>
        Promise.resolve({
          error: {
            message: 'json: email: Missing data.',
            messages: {json: {email: ['Missing data.']}},
          },
        }),
    })
    vi.stubGlobal('fetch', fetchMock)
    const result = await apiRegisterUser('user', 'pw', '', 'A', '', 'de')
    expect(result.error).toBe('json: email: Missing data.')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('apiGetRegistrationEnabled', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const stubFetch = response => {
    const fetchMock = vi.fn().mockResolvedValue(response)
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  it('reports what the server says', async () => {
    for (const enabled of [true, false]) {
      stubFetch({ok: true, status: 200, json: () => Promise.resolve({enabled})})
      expect(await apiGetRegistrationEnabled()).toBe(enabled)
    }
  })

  it('asks about the given tree', async () => {
    const fetchMock = stubFetch({
      ok: true,
      status: 200,
      json: () => Promise.resolve({enabled: true}),
    })
    await apiGetRegistrationEnabled('tree a')
    expect(fetchMock.mock.calls[0][0]).toMatch(
      /\/api\/register\/config\/\?tree=tree\+a$/
    )
  })

  it('asks without a tree when none is given', async () => {
    const fetchMock = stubFetch({
      ok: true,
      status: 200,
      json: () => Promise.resolve({enabled: true}),
    })
    await apiGetRegistrationEnabled()
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/register\/config\/$/)
  })

  it('resolves to null for a backend without the endpoint', async () => {
    stubFetch({ok: false, status: 404, json: () => Promise.resolve({})})
    expect(await apiGetRegistrationEnabled()).toBeNull()
  })

  it('resolves to null without a boolean answer', async () => {
    stubFetch({ok: true, status: 200, json: () => Promise.resolve({})})
    expect(await apiGetRegistrationEnabled()).toBeNull()
  })

  it('resolves to null when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    expect(await apiGetRegistrationEnabled()).toBeNull()
  })
})

describe('apiGetOIDCConfig error handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns error.message from JSON body on error response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: () =>
          Promise.resolve({error: {message: 'OIDC provider misconfigured.'}}),
      })
    )

    const result = await apiGetOIDCConfig()
    expect(result.error).toBe('OIDC provider misconfigured.')
  })

  it('falls back to statusText on error response with non-JSON body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
        json: () => Promise.reject(new SyntaxError('Unexpected token')),
      })
    )

    const result = await apiGetOIDCConfig()
    expect(result.error).toBe('Bad Gateway')
  })

  it('surfaces JSON parse failure on ok response as an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.reject(new SyntaxError('Unexpected token')),
      })
    )

    const result = await apiGetOIDCConfig()
    expect(result.error).toBeDefined()
  })
})

describe('apiOIDCLogin', () => {
  let target

  beforeEach(() => {
    target = null
    vi.stubGlobal('location', {
      get href() {
        return 'https://gramps.example.com/login'
      },
      set href(url) {
        target = new URL(url, 'https://gramps.example.com')
      },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends the tree a new account is created in (#1661)', async () => {
    await apiOIDCLogin('custom', 'tree-1')
    expect(target.pathname).toBe('/api/oidc/login/')
    expect(target.searchParams.get('provider')).toBe('custom')
    expect(target.searchParams.get('tree')).toBe('tree-1')
  })

  it('leaves the tree out when there is none', async () => {
    await apiOIDCLogin('custom')
    expect(target.searchParams.get('provider')).toBe('custom')
    expect(target.searchParams.has('tree')).toBe(false)
  })

  it('encodes the provider and tree', async () => {
    await apiOIDCLogin('a&b', 'x y')
    expect(target.searchParams.get('provider')).toBe('a&b')
    expect(target.searchParams.get('tree')).toBe('x y')
  })

  it('refuses a missing provider without navigating', async () => {
    const result = await apiOIDCLogin('', 'tree-1')
    expect(result.error).toBeDefined()
    expect(target).toBeNull()
  })
})

describe('updateTaskStatus cleanup behavior', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('stops polling when shouldContinue becomes false', async () => {
    vi.useFakeTimers()
    let keepPolling = true
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: () =>
          Promise.resolve({state: 'PENDING', result_object: {progress: 0.25}}),
        headers: {get: () => null},
      })
    )

    const callback = vi.fn(() => {
      keepPolling = false
    })

    const promise = updateTaskStatus(
      {getValidAccessToken: vi.fn().mockResolvedValue('test-token')},
      'task-1',
      callback,
      1000,
      Infinity,
      () => keepPolling
    )

    await Promise.resolve()
    await vi.runAllTimersAsync()
    await promise

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(callback).toHaveBeenCalledTimes(1)
  })

  it('does not schedule another wait after a terminal task state', async () => {
    vi.useFakeTimers()
    const timeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: () => Promise.resolve({state: 'SUCCESS'}),
        headers: {get: () => null},
      })
    )

    await updateTaskStatus(
      {getValidAccessToken: vi.fn().mockResolvedValue('test-token')},
      'task-2',
      vi.fn(),
      1000
    )

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(timeoutSpy).not.toHaveBeenCalled()
  })
})

describe('Auth.signout', () => {
  // Minimal unsigned JWT: only the payload is ever decoded.
  const makeToken = claims => {
    const encode = obj =>
      btoa(JSON.stringify(obj))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
    return `${encode({alg: 'HS256', typ: 'JWT'})}.${encode(claims)}.signature`
  }

  let events
  let calls

  const setUpLocation = () => {
    vi.stubGlobal('location', {
      origin: 'https://gramps.example.com',
      get href() {
        return 'https://gramps.example.com/'
      },
      set href(url) {
        calls.push(`navigate:${url}`)
      },
    })
  }

  const onLoggedOut = e => events.push(e)

  beforeEach(() => {
    events = []
    calls = []
    localStorage.setItem('id_token', 'the-id-token')
    window.addEventListener('user:loggedout', onLoggedOut)
    setUpLocation()
  })

  afterEach(() => {
    window.removeEventListener('user:loggedout', onLoggedOut)
    localStorage.clear()
    vi.unstubAllGlobals()
  })

  const stubLogoutFetch = logoutUrl =>
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(url => {
        calls.push(`fetch:${url}`)
        return Promise.resolve({
          status: 200,
          ok: true,
          json: () => Promise.resolve({logout_url: logoutUrl}),
        })
      })
    )

  it('resolves the provider logout URL before announcing the logout', async () => {
    localStorage.setItem('access_token', makeToken({oidc_provider: 'custom'}))
    stubLogoutFetch('https://auth.example.com/end-session')

    const auth = new Auth()
    const signout = auth.signout()
    // The event must not fire while the logout URL request is still in flight:
    // it would send the app back through the OIDC login flow (#1325).
    expect(events).toHaveLength(0)
    await signout

    expect(calls[0]).toContain('/api/oidc/logout/')
    expect(calls[1]).toBe('navigate:https://auth.example.com/end-session')
    expect(events).toHaveLength(1)
    expect(events[0].detail.redirecting).toBe(true)
  })

  it('passes the id token and post-logout redirect URI to the backend', async () => {
    localStorage.setItem('access_token', makeToken({oidc_provider: 'custom'}))
    stubLogoutFetch('https://auth.example.com/end-session')

    await new Auth().signout()

    const [url] = fetch.mock.calls[0]
    expect(url).toContain('provider=custom')
    expect(url).toContain('id_token=the-id-token')
    expect(url).toContain(
      `post_logout_redirect_uri=${encodeURIComponent(
        'https://gramps.example.com'
      )}`
    )
  })

  it('falls back to the login view when the provider has no logout URL', async () => {
    localStorage.setItem('access_token', makeToken({oidc_provider: 'custom'}))
    stubLogoutFetch(null)

    await new Auth().signout()

    expect(calls.some(c => c.startsWith('navigate:'))).toBe(false)
    expect(events[0].detail.redirecting).toBe(false)
  })

  it('clears the stored tokens', async () => {
    localStorage.setItem('access_token', makeToken({oidc_provider: 'custom'}))
    localStorage.setItem('refresh_token', 'refresh')
    localStorage.setItem('access_token_expires', '123')
    stubLogoutFetch('https://auth.example.com/end-session')

    await new Auth().signout()

    expect(localStorage.getItem('access_token')).toBeNull()
    expect(localStorage.getItem('refresh_token')).toBeNull()
    expect(localStorage.getItem('access_token_expires')).toBeNull()
    expect(localStorage.getItem('id_token')).toBeNull()
  })

  it('does not call the OIDC logout endpoint for a local account', async () => {
    localStorage.setItem('access_token', makeToken({sub: 'alice'}))
    stubLogoutFetch('https://auth.example.com/end-session')

    await new Auth().signout()

    expect(fetch).not.toHaveBeenCalled()
    expect(events[0].detail.redirecting).toBe(false)
  })

  it('is told apart from a session that ended', async () => {
    localStorage.setItem('access_token', makeToken({sub: 'alice'}))

    await new Auth().signout()
    doLogout()

    expect(events[0].detail.expired).toBeFalsy()
    expect(events[1].detail.expired).toBe(true)
  })
})

describe('isTreeMismatch', () => {
  it('is true when a pinned tab sees a token for a different tree', () => {
    expect(isTreeMismatch('tree-a', 'tree-b')).to.be.true
    expect(isTreeMismatch('tree-a', 'tree-a')).to.be.false
  })

  it('is true when a pinned tab sees a token that lost its tree claim', () => {
    expect(isTreeMismatch('tree-a', null)).to.be.true
    expect(isTreeMismatch('tree-a', undefined)).to.be.true
  })

  it('is false for an unpinned tab, regardless of the current tree', () => {
    expect(isTreeMismatch(null, 'tree-b')).to.be.false
    expect(isTreeMismatch(undefined, undefined)).to.be.false
  })
})

describe('per-tree settings', () => {
  afterEach(() => {
    localStorage.removeItem('access_token')
    localStorage.removeItem('grampsjs_settings_tree')
  })

  it("keeps other trees' settings when one tree saves a setting", () => {
    localStorage.setItem('access_token', makeFakeJwt({tree: 'tree-a', exp}))
    updateSettings({homePerson: 'I0001'}, true)
    localStorage.setItem('access_token', makeFakeJwt({tree: 'tree-b', exp}))
    updateSettings({homePerson: 'I0002'}, true)

    expect(getSettings().homePerson).toBe('I0002')
    localStorage.setItem('access_token', makeFakeJwt({tree: 'tree-a', exp}))
    expect(getSettings().homePerson).toBe('I0001')
  })
})

describe('Auth tree pinning', () => {
  afterEach(() => {
    localStorage.removeItem('access_token')
    localStorage.removeItem('refresh_token')
  })

  it('pins from the token it hands out and keeps that pin', async () => {
    localStorage.setItem('access_token', makeFakeJwt({tree: 'tree-a', exp}))
    const auth = new Auth()

    await auth.getValidAccessToken()

    expect(auth.tabTreeId).toBe('tree-a')
  })

  it('throws once the shared token moves to another tree', async () => {
    localStorage.setItem('access_token', makeFakeJwt({tree: 'tree-a', exp}))
    const auth = new Auth()
    await auth.getValidAccessToken()

    localStorage.setItem('access_token', makeFakeJwt({tree: 'tree-b', exp}))

    await expect(auth.getValidAccessToken()).rejects.toBeInstanceOf(
      TreeMismatchError
    )
    expect(auth.tabTreeId).toBe('tree-a')
  })

  // Distinct from a failed refresh: the token is valid, it just no longer
  // scopes the tab to the tree whose data is on screen.
  it('throws when a valid token drops the tree claim on a pinned tab', async () => {
    localStorage.setItem('access_token', makeFakeJwt({tree: 'tree-a', exp}))
    const auth = new Auth()
    await auth.getValidAccessToken()

    localStorage.setItem('access_token', makeFakeJwt({exp}))

    await expect(auth.getValidAccessToken()).rejects.toBeInstanceOf(
      TreeMismatchError
    )
    expect(auth.tabTreeId).toBe('tree-a')
  })

  it('does not pin from a token without a tree claim', async () => {
    localStorage.setItem('access_token', makeFakeJwt({exp}))
    const auth = new Auth()

    await auth.getValidAccessToken()

    expect(auth.tabTreeId).toBe(null)
  })

  // A failed refresh must surface as the auth error it is, never as a tree
  // change, and must not disturb an existing pin.
  it('reports a failed refresh as an auth error, keeping the pin', async () => {
    localStorage.setItem('access_token', makeFakeJwt({tree: 'tree-a', exp}))
    const auth = new Auth()
    await auth.getValidAccessToken()

    localStorage.removeItem('access_token')

    const error = await auth.getValidAccessToken().catch(e => e)
    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(TreeMismatchError)
    expect(auth.tabTreeId).toBe('tree-a')
  })

  it('repins after unpinning', async () => {
    localStorage.setItem('access_token', makeFakeJwt({tree: 'tree-a', exp}))
    const auth = new Auth()
    await auth.getValidAccessToken()

    auth.unpinTree()
    localStorage.setItem('access_token', makeFakeJwt({tree: 'tree-b', exp}))
    await auth.getValidAccessToken()

    expect(auth.tabTreeId).toBe('tree-b')
  })
})

describe('tree mismatch aborts requests', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: () => Promise.resolve({}),
        headers: {get: () => null},
      })
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const mismatchingAuth = () => ({
    getValidAccessToken: vi.fn().mockRejectedValue(new TreeMismatchError()),
  })

  // Ordinary auth failures are swallowed so the backend can answer with a 401.
  const failingAuth = () => ({
    getValidAccessToken: vi
      .fn()
      .mockRejectedValue(new Error('No refresh token')),
  })

  it('aborts a write on a mismatch', async () => {
    const result = await apiPutPostDelete(
      mismatchingAuth(),
      'POST',
      '/api/people/',
      {},
      {}
    )

    expect(fetch).not.toHaveBeenCalled()
    expect(result.error).to.be.a('string')
  })

  it('aborts a read on a mismatch', async () => {
    const result = await apiGet(mismatchingAuth(), '/api/people/')

    expect(fetch).not.toHaveBeenCalled()
    expect(result.error).to.be.a('string')
  })

  it('still sends a write when auth merely fails', async () => {
    await apiPutPostDelete(failingAuth(), 'POST', '/api/people/', {}, {})

    expect(fetch).toHaveBeenCalled()
  })

  it('still sends a read when auth merely fails', async () => {
    await apiGet(failingAuth(), '/api/people/')

    expect(fetch).toHaveBeenCalled()
  })
})

describe('apiPutPostDelete success statuses', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns the OCR transcript for a synchronous text response', async () => {
    const transcript = 'María García\nDiciembre de 1987\n'
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(transcript, {
          status: 201,
          headers: {'Content-Type': 'text/html; charset=utf-8'},
        })
      )
    )

    const result = await apiPutPostDelete(
      undefined,
      'POST',
      '/api/media/example/ocr?lang=spa',
      undefined,
      {acceptTextResult: true, dbChanged: false, skipAuth: true}
    )

    expect(result.data).toBe(transcript)
  })

  it('returns the task reference for a queued OCR request', async () => {
    const queued = {task: {id: 't1', href: '/api/tasks/t1'}}
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(queued), {
          status: 202,
          headers: {'Content-Type': 'application/json'},
        })
      )
    )

    const result = await apiPutPostDelete(
      undefined,
      'POST',
      '/api/media/example/ocr?lang=spa',
      undefined,
      {acceptTextResult: true, dbChanged: false, skipAuth: true}
    )

    expect(result).toEqual(queued)
  })

  it('treats 204 No Content as success with empty data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 204,
        statusText: 'No Content',
        json: () => Promise.reject(new SyntaxError('Unexpected end of JSON')),
        headers: {get: () => null},
      })
    )

    const result = await apiPutPostDelete(
      undefined,
      'DELETE',
      '/api/users/-/access-tokens/sync/tokens/1/',
      undefined,
      {dbChanged: false, skipAuth: true}
    )

    expect(result).not.to.have.property('error')
    expect(result.data).to.deep.equal({})
  })
})

describe('apiPutPostDelete upload progress', () => {
  // An XMLHttpRequest that reports sending half the body, then the whole
  // body, and answers with `status` and `body`.
  const fakeXhr = (status, body) =>
    class {
      constructor() {
        this.listeners = {}
        this.upload = {
          addEventListener: (name, fn) => {
            this.uploadProgress = fn
          },
        }
        this.headers = {}
      }

      open(method, url) {
        Object.assign(this, {method, url})
      }

      setRequestHeader(name, value) {
        this.headers[name] = value
      }

      addEventListener(name, fn) {
        this.listeners[name] = fn
      }

      getResponseHeader() {
        return null
      }

      send() {
        this.uploadProgress({lengthComputable: true, loaded: 5, total: 10})
        this.uploadProgress({lengthComputable: true, loaded: 10, total: 10})
        Object.assign(this, {
          status,
          statusText: '',
          responseText: JSON.stringify(body),
        })
        this.listeners.load()
      }
    }

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reports the progress and returns the response', async () => {
    vi.stubGlobal('fetch', vi.fn())
    vi.stubGlobal('XMLHttpRequest', fakeXhr(202, {task: {id: 't1'}}))
    const onUploadProgress = vi.fn()

    const result = await apiPutPostDelete(
      undefined,
      'POST',
      '/api/importers/ged/file',
      new Blob(['0 HEAD']),
      {isJson: false, dbChanged: false, skipAuth: true, onUploadProgress}
    )

    expect(fetch).not.toHaveBeenCalled()
    expect(onUploadProgress.mock.calls).toEqual([[0.5], [1]])
    expect(result).toEqual({task: {id: 't1'}})
  })

  it('reports errors like fetch', async () => {
    vi.stubGlobal('XMLHttpRequest', fakeXhr(413, {}))

    const result = await apiPutPostDelete(
      undefined,
      'POST',
      '/api/importers/ged/file',
      new Blob(['0 HEAD']),
      {
        isJson: false,
        dbChanged: false,
        skipAuth: true,
        onUploadProgress: () => {},
      }
    )

    expect(result.error).toBe('Error 413')
    expect(result.errorDetail.status).toBe(413)
  })
})
