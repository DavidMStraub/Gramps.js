import {describe, it, expect, vi} from 'vitest'
import {GrampsJs} from '../../src/GrampsJs.js'
import {LOADING_STATE_READY} from '../../src/routing.js'

function makeApp() {
  const app = Object.create(GrampsJs.prototype)
  const pending = []
  app.loadingState = LOADING_STATE_READY
  app._showError = vi.fn()
  app._updateTitle = vi.fn()
  app._applyDocumentLanguage = vi.fn()
  app.appState = {
    settings: {homePerson: 'I0001', lang: 'de'},
    i18n: {lang: '', strings: {}},
    apiGet: url =>
      new Promise(resolve => {
        const {searchParams} = new URL(url, location.origin)
        pending.push({locale: searchParams.get('locale'), resolve})
      }),
  }
  return {app, pending}
}

// Simulate Lit's update after the translations have loaded.
function loadLanguage(app, lang, selected = lang) {
  const previous = app.appState
  app._updateAppState({
    settings: {...previous.settings, lang: selected},
    i18n: {lang, strings: {}},
  })
  app.updated(new Map([['appState', previous]]))
}

describe('home person', () => {
  it('uses the selected language at startup and refetches only on a language change', async () => {
    const {app, pending} = makeApp()
    app._loadHomePersonInfo()
    expect(pending[0].locale).toBe('de')
    pending[0].resolve({data: [{name: 'first'}]})
    await Promise.resolve()
    loadLanguage(app, 'de')
    loadLanguage(app, 'fr')
    loadLanguage(app, 'fr')
    expect(pending.map(request => request.locale)).toEqual(['de', 'fr'])
    pending[1].resolve({data: [{name: 'second'}]})
    await Promise.resolve()
    expect(app._homePersonDetails).toEqual({name: 'second'})
  })

  it('skips superseded translations and ignores an older profile arriving last', async () => {
    const {app, pending} = makeApp()
    loadLanguage(app, 'de')
    expect(pending).toHaveLength(0)
    app._loadHomePersonInfo()
    loadLanguage(app, 'fr', 'en')
    loadLanguage(app, 'en')
    expect(pending.map(request => request.locale)).toEqual(['de', 'en'])
    pending[1].resolve({data: [{name: 'new'}]})
    pending[0].resolve({data: [{name: 'old'}]})
    await Promise.resolve()
    expect(app._homePersonDetails).toEqual({name: 'new'})
  })

  it('ignores stale responses even after switching back to the original language', async () => {
    const {app, pending} = makeApp()
    app._loadHomePersonInfo()
    loadLanguage(app, 'de')
    loadLanguage(app, 'fr')
    loadLanguage(app, 'de')
    app._loadHomePersonInfo()
    expect(pending.map(request => request.locale)).toEqual(['de', 'fr', 'de'])

    pending[0].resolve({data: []})
    await Promise.resolve()
    expect(app._homePersonMissing).toBe(false)
    pending[2].resolve({data: [{name: 'latest'}]})
    pending[1].resolve({error: 'late error'})
    await Promise.resolve()
    expect(app._showError).not.toHaveBeenCalled()
    expect(app._homePersonDetails).toEqual({name: 'latest'})
  })
})
