import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest'
import {GrampsJs} from '../../src/GrampsJs.js'
import {apiGetTokens} from '../../src/api.js'
import {OIDC_RETURN_PATH_KEY} from '../../src/oidc.js'
import {
  LOADING_STATE_UNAUTHORIZED,
  selectPreReadyView,
} from '../../src/routing.js'

vi.mock('../../src/api.js', async importActual => {
  const actual = await importActual()
  return {
    ...actual,
    apiGetOIDCConfig: vi.fn().mockResolvedValue({}),
    apiGetRegistrationEnabled: vi.fn().mockResolvedValue(false),
    apiGetTokens: vi.fn(),
  }
})

let pathname
let navigatedTo

// The address bar: the app's relative URLs resolve against <base href="/">
function openPage(path) {
  pathname = path
  vi.stubGlobal('location', {
    get pathname() {
      return pathname
    },
    get href() {
      return `https://gramps.example.com${pathname}`
    },
    set href(url) {
      navigatedTo = url
    },
  })
}

function makeApp() {
  const app = Object.create(GrampsJs.prototype)
  app.appState = {auth: {unpinTree: vi.fn()}}
  app._historyPoller = {stop: vi.fn()}
  app._loadPage = vi.fn()
  app._renderLogin = vi.fn()
  app._renderRegister = vi.fn()
  return app
}

// Renders what a signed-out visitor gets in place of `page`
const renderSignedOut = (app, page) =>
  app._renderPreReadyView(
    selectPreReadyView(LOADING_STATE_UNAUTHORIZED, {page})
  )

const remembered = () => sessionStorage.getItem(OIDC_RETURN_PATH_KEY)

beforeEach(() => {
  sessionStorage.clear()
  navigatedTo = null
  const setPath = (state, title, url) => {
    pathname = `/${url.replace(/^\//, '')}`
  }
  vi.spyOn(window.history, 'pushState').mockImplementation(setPath)
  vi.spyOn(window.history, 'replaceState').mockImplementation(setPath)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the login view in place of a page', () => {
  it('remembers the page', () => {
    openPage('/person/I0001')
    renderSignedOut(makeApp(), 'person')
    expect(remembered()).toBe('/person/I0001')
    expect(pathname).toBe('/login')
  })

  it('keeps the page when it renders again', () => {
    openPage('/person/I0001')
    const app = makeApp()
    renderSignedOut(app, 'person')
    renderSignedOut(app, 'person')
    expect(remembered()).toBe('/person/I0001')
  })

  it('keeps the page when the login page is opened', () => {
    openPage('/person/I0001')
    renderSignedOut(makeApp(), 'person')
    openPage('/login')
    renderSignedOut(makeApp(), 'login')
    expect(remembered()).toBe('/person/I0001')
  })

  it('replaces the page with the home page opened after it', () => {
    openPage('/person/I0001')
    renderSignedOut(makeApp(), 'person')
    openPage('/')
    renderSignedOut(makeApp(), 'home')
    expect(remembered()).toBe('/')
  })

  it('remembers nothing for the register view', () => {
    openPage('/register')
    renderSignedOut(makeApp(), 'register')
    expect(remembered()).toBeNull()
  })
})

describe('signing out', () => {
  it('ends on the home page, which the login view then remembers', () => {
    openPage('/person/I0001')
    const app = makeApp()
    app._handleLogout({detail: {redirecting: false}})
    expect(pathname).toBe('/')
    expect(app._loadPage).toHaveBeenCalledWith('/')
    expect(navigatedTo).toBeNull()
    renderSignedOut(app, 'home')
    expect(remembered()).toBe('/')
  })

  it('leaves the page to the identity provider', () => {
    openPage('/person/I0001')
    const app = makeApp()
    app._handleLogout({detail: {redirecting: true}})
    expect(pathname).toBe('/person/I0001')
    expect(app._loadPage).not.toHaveBeenCalled()
  })
})

describe('a session that ended', () => {
  it('stays on its page, which the login view then remembers', () => {
    openPage('/person/I0001')
    const app = makeApp()
    app._handleLogout({detail: {expired: true}})
    expect(pathname).toBe('/person/I0001')
    expect(app._loadPage).not.toHaveBeenCalled()
    expect(navigatedTo).toBeNull()
    renderSignedOut(app, 'person')
    expect(remembered()).toBe('/person/I0001')
  })
})

describe('signing in with a password', () => {
  const mounted = []

  async function signIn() {
    const el = document.createElement('grampsjs-login')
    el.appState = {i18n: {lang: 'en', strings: {}}}
    document.body.appendChild(el)
    mounted.push(el)
    await new Promise(resolve => {
      setTimeout(resolve)
    })
    await el.updateComplete
    el.shadowRoot.getElementById('username').value = 'user'
    el.shadowRoot.getElementById('password').value = 'password'
    openPage('/login')
    apiGetTokens.mockResolvedValue({})
    await el._submitLogin()
    await vi.waitFor(() => expect(navigatedTo).not.toBeNull())
  }

  beforeEach(() => {
    window.grampsjsConfig = {}
  })

  afterEach(() => {
    mounted.splice(0).forEach(el => el.remove())
    delete window.grampsjsConfig
  })

  it('returns to the remembered page', async () => {
    sessionStorage.setItem(OIDC_RETURN_PATH_KEY, '/person/I0001')
    await signIn()
    expect(navigatedTo).toBe('/person/I0001')
    expect(remembered()).toBeNull()
  })

  it('goes to the home page when no page is remembered', async () => {
    await signIn()
    expect(navigatedTo).toBe('/')
  })
})
