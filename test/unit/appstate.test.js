import {describe, it, expect, afterEach, vi} from 'vitest'
import {
  appStateUpdatePermissions,
  getInitialAppState,
  isTaskActive,
} from '../../src/appState.js'

// Minimal fake JWT with known permissions claims.
// jwtDecode only base64-decodes the payload — no signature verification needed.
function makeFakeJwt(claims) {
  const header = btoa(JSON.stringify({alg: 'HS256', typ: 'JWT'}))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
  const payload = btoa(JSON.stringify(claims))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
  return `${header}.${payload}.fakesignature`
}

const BASE_STATE = {permissions: {}}

describe('appStateUpdatePermissions', () => {
  afterEach(() => {
    localStorage.removeItem('access_token')
  })

  it('sets canAdd when AddObject permission is present', () => {
    localStorage.setItem(
      'access_token',
      makeFakeJwt({permissions: ['AddObject'], exp: 9999999999})
    )
    const result = appStateUpdatePermissions(BASE_STATE)
    expect(result.permissions.canAdd).to.be.true
    expect(result.permissions.canEdit).to.be.false
  })

  it('sets canEdit when EditObject permission is present', () => {
    localStorage.setItem(
      'access_token',
      makeFakeJwt({permissions: ['EditObject'], exp: 9999999999})
    )
    const result = appStateUpdatePermissions(BASE_STATE)
    expect(result.permissions.canEdit).to.be.true
  })

  it('sets canViewOtherTree when ViewOtherTree permission is present', () => {
    localStorage.setItem(
      'access_token',
      makeFakeJwt({permissions: ['ViewOtherTree'], exp: 9999999999})
    )
    const result = appStateUpdatePermissions(BASE_STATE)
    expect(result.permissions.canViewOtherTree).to.be.true
  })

  it('sets canManageBackups when ManageBackups permission is present', () => {
    localStorage.setItem(
      'access_token',
      makeFakeJwt({permissions: ['ManageBackups'], exp: 9999999999})
    )
    const result = appStateUpdatePermissions(BASE_STATE)
    expect(result.permissions.canManageBackups).to.be.true
    expect(result.permissions.canEditTree).to.be.false
  })

  it('sets canMergeUsers only with both other-tree user permissions', () => {
    localStorage.setItem(
      'access_token',
      makeFakeJwt({permissions: ['EditOtherTreeUser'], exp: 9999999999})
    )
    expect(appStateUpdatePermissions(BASE_STATE).permissions.canMergeUsers).to
      .be.false
    localStorage.setItem(
      'access_token',
      makeFakeJwt({
        permissions: ['EditOtherTreeUser', 'DeleteOtherTreeUser'],
        exp: 9999999999,
      })
    )
    expect(appStateUpdatePermissions(BASE_STATE).permissions.canMergeUsers).to
      .be.true
  })

  it('does not set canViewOtherTree for an owner-level token', () => {
    localStorage.setItem(
      'access_token',
      makeFakeJwt({
        permissions: ['AddObject', 'EditObject', 'EditOtherUser'],
        exp: 9999999999,
      })
    )
    const result = appStateUpdatePermissions(BASE_STATE)
    expect(result.permissions.canViewOtherTree).to.be.false
  })

  it('sets all permissions for owner-level token', () => {
    localStorage.setItem(
      'access_token',
      makeFakeJwt({
        permissions: [
          'AddObject',
          'EditObject',
          'ViewPrivate',
          'EditOtherUser',
          'ImportFile',
          'UseChat',
          'UpgradeSchema',
        ],
        exp: 9999999999,
      })
    )
    const result = appStateUpdatePermissions(BASE_STATE)
    expect(result.permissions.canAdd).to.be.true
    expect(result.permissions.canEdit).to.be.true
    expect(result.permissions.canViewPrivate).to.be.true
    expect(result.permissions.canManageUsers).to.be.true
    expect(result.permissions.canImport).to.be.true
    expect(result.permissions.canUseChat).to.be.true
    expect(result.permissions.canUpgradeTree).to.be.true
  })

  it('sets no permissions when token has empty permissions', () => {
    localStorage.setItem(
      'access_token',
      makeFakeJwt({permissions: [], exp: 9999999999})
    )
    const result = appStateUpdatePermissions(BASE_STATE)
    expect(result.permissions.canAdd).to.be.false
    expect(result.permissions.canEdit).to.be.false
    expect(result.permissions.canViewPrivate).to.be.false
    expect(result.permissions.canManageUsers).to.be.false
    expect(result.permissions.canImport).to.be.false
    expect(result.permissions.canUseChat).to.be.false
    expect(result.permissions.canUpgradeTree).to.be.false
  })

  it('does not mutate the original appState', () => {
    localStorage.setItem(
      'access_token',
      makeFakeJwt({permissions: ['AddObject'], exp: 9999999999})
    )
    appStateUpdatePermissions(BASE_STATE)
    expect(BASE_STATE.permissions).to.deep.equal({})
  })
})

describe('isTaskActive', () => {
  it('uses the status field when present', () => {
    expect(isTaskActive({status: 'queued', state: 'PENDING'})).to.be.true
    expect(isTaskActive({status: 'running', state: 'PROGRESS'})).to.be.true
    expect(isTaskActive({status: 'lost', state: 'FAILURE'})).to.be.false
    expect(isTaskActive({status: 'unknown', state: 'PENDING'})).to.be.false
  })

  it('falls back to the Celery state without a status field', () => {
    expect(isTaskActive({state: 'STARTED'})).to.be.true
    expect(isTaskActive({state: 'SUCCESS'})).to.be.false
  })
})

describe('appState.apiGet progress counter', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function countCounterEvents(options) {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: () => Promise.resolve({}),
        headers: {get: () => null},
      })
    )
    const events = []
    const listener = e => events.push(e.detail.activeGet)
    window.addEventListener('requests:changed', listener)
    try {
      await getInitialAppState().apiGet('/api/metadata/', options)
    } finally {
      window.removeEventListener('requests:changed', listener)
    }
    return events
  }

  it('counts a normal request', async () => {
    expect(await countCounterEvents()).to.deep.equal([1, 0])
  })

  it('skips the counter for a background request', async () => {
    expect(await countCounterEvents({background: true})).to.deep.equal([])
  })
})

describe('appState date format requests', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.removeItem('grampsjs_settings')
  })

  it('sends a saved format when its locale options are cached', async () => {
    localStorage.setItem(
      'grampsjs_settings',
      JSON.stringify({lang: 'de', dateFormat: 6})
    )
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: () => Promise.resolve({}),
      headers: {get: () => null},
    })
    vi.stubGlobal('fetch', fetchMock)

    const appState = getInitialAppState()
    appState.setDateFormatOptions('de', [
      ...Array.from({length: 6}, (_, format) => ({
        format,
        label: `Format ${format}`,
      })),
      {format: 6, label: 'German format'},
    ])
    await appState.apiGet('/api/people/?locale=de&profile=all')

    expect(fetchMock.mock.calls[0][0]).to.contain('date_format=6')
  })

  it('keeps German users on ISO unless a format was explicitly saved', async () => {
    localStorage.setItem('grampsjs_settings', JSON.stringify({lang: 'de'}))
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: () => Promise.resolve({}),
      headers: {get: () => null},
    })
    vi.stubGlobal('fetch', fetchMock)

    await getInitialAppState().apiGet('/api/people/?locale=de')

    expect(fetchMock.mock.calls[0][0]).to.contain('date_format=0')
  })

  it('looks up options using the same English fallback as startup', async () => {
    localStorage.setItem('grampsjs_settings', JSON.stringify({dateFormat: 2}))
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: () => Promise.resolve({}),
      headers: {get: () => null},
    })
    vi.stubGlobal('fetch', fetchMock)

    const appState = getInitialAppState()
    appState.setDateFormatOptions('en', [
      {format: 0, label: 'ISO'},
      {format: 1, label: 'One'},
      {format: 2, label: 'Two'},
    ])
    await appState.apiGet('/api/people/?locale=en')

    expect(fetchMock.mock.calls[0][0]).to.contain('date_format=2')
  })

  it('does not add locale or date format to requests without a locale', async () => {
    localStorage.setItem('grampsjs_settings', JSON.stringify({lang: 'de'}))
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: () => Promise.resolve({}),
      headers: {get: () => null},
    })
    vi.stubGlobal('fetch', fetchMock)

    const appState = getInitialAppState()
    await appState.apiGet('/api/notes/handle?profile=self')

    expect(fetchMock.mock.calls[0][0]).not.to.contain('locale=')
    expect(fetchMock.mock.calls[0][0]).not.to.contain('date_format=')
  })

  it('does not add date format on APIs older than 3.26', async () => {
    localStorage.setItem(
      'grampsjs_settings',
      JSON.stringify({lang: 'en', dateFormat: 3})
    )
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: () => Promise.resolve({}),
      headers: {get: () => null},
    })
    vi.stubGlobal('fetch', fetchMock)

    const appState = getInitialAppState()
    appState.dbInfo = {gramps_webapi: {version: '3.25.9'}}
    await appState.apiGet('/api/people/?locale=en')

    expect(fetchMock.mock.calls[0][0]).not.to.contain('date_format=')
  })

  it('does not request date format options on APIs older than 3.27', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const appState = getInitialAppState()
    appState.dbInfo = {gramps_webapi: {version: '3.26.2'}}
    const result = await appState.loadDateFormatOptions('en')

    expect(fetchMock).not.toHaveBeenCalled()
    expect(result.data.formats).to.deep.equal([
      {format: 0, label: 'YYYY-MM-DD (ISO)'},
    ])
  })

  it('falls back to ISO when a saved format is unsupported', async () => {
    localStorage.setItem(
      'grampsjs_settings',
      JSON.stringify({lang: 'en', dateFormat: 6})
    )
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: () => Promise.resolve({}),
      headers: {get: () => null},
    })
    vi.stubGlobal('fetch', fetchMock)

    const appState = getInitialAppState()
    await appState.apiGet('/api/people/?locale=en&profile=all')

    expect(fetchMock.mock.calls[0][0]).to.contain('date_format=0')
  })

  it('does not send a format that the selected locale does not provide', async () => {
    localStorage.setItem(
      'grampsjs_settings',
      JSON.stringify({lang: 'sv', dateFormat: 4})
    )
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: () => Promise.resolve({}),
      headers: {get: () => null},
    })
    vi.stubGlobal('fetch', fetchMock)

    const appState = getInitialAppState()
    appState.setDateFormatOptions(
      'sv',
      Array.from({length: 4}, (_, format) => ({
        format,
        label: `Format ${format}`,
      }))
    )
    await appState.apiGet('/api/people/?locale=sv&profile=all')

    expect(fetchMock.mock.calls[0][0]).to.contain('date_format=0')
  })

  it('validates formats against an endpoint locale override', async () => {
    localStorage.setItem(
      'grampsjs_settings',
      JSON.stringify({lang: 'de', dateFormat: 3})
    )
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: () => Promise.resolve({}),
      headers: {get: () => null},
    })
    vi.stubGlobal('fetch', fetchMock)

    const appState = getInitialAppState()
    appState.setDateFormatOptions(
      'sv',
      Array.from({length: 4}, (_, format) => ({
        format,
        label: `Swedish format ${format}`,
      }))
    )
    appState.setDateFormatOptions('de', [
      ...Array.from({length: 6}, (_, format) => ({
        format,
        label: `Format ${format}`,
      })),
      {format: 6, label: 'German format'},
    ])
    await appState.apiGet('/api/people/?locale=sv')

    expect(fetchMock.mock.calls[0][0]).not.to.contain('date_format=')
  })

  it('loads the format options for a locale before using its selected format', async () => {
    localStorage.setItem(
      'grampsjs_settings',
      JSON.stringify({lang: 'sv', dateFormat: 3})
    )
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: () =>
          Promise.resolve({
            locale: 'sv',
            formats: Array.from({length: 4}, (_, format) => ({
              number: format,
              name: `Format ${format}`,
              example: `Example ${format}`,
            })),
          }),
        headers: {get: () => null},
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: () => Promise.resolve({}),
        headers: {get: () => null},
      })
    vi.stubGlobal('fetch', fetchMock)

    const appState = getInitialAppState()
    const formatResult = await appState.loadDateFormatOptions('sv')
    await appState.apiGet('/api/people/?locale=sv')

    expect(formatResult.data.formats).toHaveLength(4)
    expect(appState.getDateFormatOptions('sv')).to.deep.equal([
      {format: 0, label: 'Format 0', example: 'Example 0'},
      {format: 1, label: 'Format 1', example: 'Example 1'},
      {format: 2, label: 'Format 2', example: 'Example 2'},
      {format: 3, label: 'Format 3', example: 'Example 3'},
    ])
    expect(fetchMock.mock.calls[0][0]).to.contain(
      '/api/date-formats/?locale=sv'
    )
    expect(fetchMock.mock.calls[1][0]).to.contain('date_format=3')
  })

  it('does not cache an ISO fallback when loading options fails', async () => {
    localStorage.setItem(
      'grampsjs_settings',
      JSON.stringify({lang: 'sv', dateFormat: 3})
    )
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        status: 503,
        ok: false,
        statusText: 'Service Unavailable',
        json: () => Promise.resolve({}),
        headers: {get: () => null},
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: () =>
          Promise.resolve({
            formats: Array.from({length: 4}, (_, format) => ({
              number: format,
              name: `Format ${format}`,
              example: `Example ${format}`,
            })),
          }),
        headers: {get: () => null},
      })
    vi.stubGlobal('fetch', fetchMock)

    const appState = getInitialAppState()
    const failedResult = await appState.loadDateFormatOptions('sv')
    expect(failedResult).to.have.property('error')
    expect(appState.hasDateFormatOptions('sv')).to.be.false

    const retriedResult = await appState.loadDateFormatOptions('sv')
    expect(retriedResult).to.have.property('data')
    expect(appState.hasDateFormatOptions('sv')).to.be.true
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
