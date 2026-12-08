import {describe, it, expect, vi} from 'vitest'
import {GrampsJs} from '../../src/GrampsJs.js'
import {grampsStrings} from '../../src/strings.js'
import {LOADING_STATE_READY} from '../../src/routing.js'

vi.mock('../../src/strings.js', async importOriginal => ({
  ...(await importOriginal()),
  getFrontendStrings: async () => ({}),
}))

const ok = lang => ({
  data: [
    {original: grampsStrings[0], translation: `${grampsStrings[0]} ${lang}`},
  ],
})

function makeApp({lang = 'de', response = () => ok(lang)} = {}) {
  const app = Object.create(GrampsJs.prototype)
  app.loadingState = LOADING_STATE_READY
  app._loadingStrings = false
  app._stringsRequestedLang = null
  app._stringsFailed = false
  app.appState = {
    settings: {lang},
    i18n: {strings: {}, lang: ''},
    dbInfo: {gramps_webapi: {version: '3.0.0'}},
    path: {page: 'home'},
    apiPost: vi.fn(async url => response(url)),
  }
  app._updateAppState = vi.fn(patch => {
    app.appState = {...app.appState, ...patch}
  })
  app._showError = vi.fn()
  app._applyDocumentLanguage = vi.fn()
  app._updateTitle = vi.fn()
  app._handleRefresh = vi.fn()
  return app
}

// what Lit calls after each update of appState
const update = app => app.updated(new Map([['appState', app.appState]]))

const settle = () => new Promise(resolve => setTimeout(resolve))

describe('loading the translations', () => {
  it('sends a failed request once, however often the app updates', async () => {
    const app = makeApp({response: () => ({error: 'Server error'})})
    for (let i = 0; i < 20; i++) {
      update(app)
      // eslint-disable-next-line no-await-in-loop
      await settle()
    }
    expect(app.appState.apiPost).toHaveBeenCalledTimes(1)
    expect(app._showError).toHaveBeenCalledTimes(1)
  })

  it('does not repeat a request that returned no strings it knows', async () => {
    const app = makeApp({response: () => ({data: []})})
    for (let i = 0; i < 5; i++) {
      update(app)
      // eslint-disable-next-line no-await-in-loop
      await settle()
    }
    expect(app.appState.apiPost).toHaveBeenCalledTimes(1)
  })

  it('loads the strings once', async () => {
    const app = makeApp()
    update(app)
    update(app)
    await settle()
    update(app)
    await settle()
    expect(app.appState.apiPost).toHaveBeenCalledTimes(1)
    expect(app.appState.i18n.lang).toBe('de')
    expect(app.appState.apiPost.mock.calls[0][0]).toBe(
      '/api/translations/de?v=3.0.0'
    )
  })

  it('loads the backend strings when the frontend strings set the language', async () => {
    const app = makeApp()
    app.appState.i18n = {strings: {Plugins: 'Plugins'}, lang: 'de'}
    update(app)
    await settle()
    expect(app.appState.apiPost).toHaveBeenCalledTimes(1)
  })

  it('loads a new language', async () => {
    const app = makeApp()
    update(app)
    await settle()
    app.appState.settings = {lang: 'fr'}
    update(app)
    await settle()
    expect(app.appState.apiPost.mock.calls.map(call => call[0])).toEqual([
      '/api/translations/de?v=3.0.0',
      '/api/translations/fr?v=3.0.0',
    ])
  })

  it('loads the language chosen while another one was loading', async () => {
    const app = makeApp()
    update(app)
    app.appState.settings = {lang: 'fr'}
    update(app)
    await settle()
    await settle()
    expect(app.appState.apiPost.mock.calls.map(call => call[0])).toEqual([
      '/api/translations/de?v=3.0.0',
      '/api/translations/fr?v=3.0.0',
    ])
  })

  it('tries a failed language again when the browser is back online', async () => {
    let fail = true
    const app = makeApp({
      response: () => (fail ? {error: 'offline'} : ok('de')),
    })
    update(app)
    await settle()
    fail = false
    app._handleOnline()
    update(app)
    await settle()
    expect(app.appState.apiPost).toHaveBeenCalledTimes(2)
    expect(app.appState.i18n.lang).toBe('de')
  })

  // the app moving to another page
  const navigate = app => {
    const previous = app.appState
    app.appState = {...previous, path: {page: 'people'}}
    app.updated(new Map([['appState', previous]]))
  }

  it('tries a failed language again on the next page change', async () => {
    let fail = true
    const app = makeApp({
      response: () => (fail ? {error: 'Bad gateway'} : ok('de')),
    })
    update(app)
    await settle()
    fail = false
    navigate(app)
    await settle()
    expect(app.appState.apiPost).toHaveBeenCalledTimes(2)
    expect(app.appState.i18n.lang).toBe('de')
  })

  it('does not try a loaded language again on a page change', async () => {
    const app = makeApp()
    update(app)
    await settle()
    navigate(app)
    await settle()
    expect(app.appState.apiPost).toHaveBeenCalledTimes(1)
  })

  it('does not try a loaded language again when the browser is back online', async () => {
    const app = makeApp()
    update(app)
    await settle()
    app._handleOnline()
    update(app)
    await settle()
    expect(app.appState.apiPost).toHaveBeenCalledTimes(1)
  })

  it('waits for the backend metadata', async () => {
    const app = makeApp()
    app.appState.dbInfo = {}
    update(app)
    await settle()
    expect(app.appState.apiPost).not.toHaveBeenCalled()
  })
})
