import {__APIHOST__, ACCESS_TOKEN_EXPIRY_MS} from './api.js'

function storeTokens(data) {
  const expiresAt = Date.now() + ACCESS_TOKEN_EXPIRY_MS
  localStorage.setItem('access_token', data.access_token)
  localStorage.setItem('access_token_expires', expiresAt.toString())
  if (data.refresh_token) {
    localStorage.setItem('refresh_token', data.refresh_token)
  }
  if (data.id_token) {
    localStorage.setItem('id_token', data.id_token)
  }
}

export async function handleOIDCCallback(errorCallback) {
  try {
    const urlParams = new URLSearchParams(window.location.search)
    const code = urlParams.get('code')
    const state = urlParams.get('state')
    const provider = urlParams.get('provider')

    if (!code) {
      errorCallback('OIDC authentication failed - no authorization code')
      window.location.href = '/'
      return
    }

    const resp = await fetch(
      `${__APIHOST__}/api/oidc/callback/?code=${code}&state=${
        state || ''
      }&provider=${provider || ''}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
      }
    )

    if (!resp.ok) {
      throw new Error(resp.statusText || `Error ${resp.status}`)
    }

    const data = await resp.json()
    if (!data.access_token) {
      throw new Error('Access token missing in response')
    }

    storeTokens(data)

    requestAnimationFrame(() => {
      window.location.href = data.frontend_url || '/'
    })
  } catch (error) {
    errorCallback(`OIDC authentication failed: ${error.message}`)
    window.location.href = '/'
  }
}

// Where linking an identity reports its result for the settings page, which
// the browser returns to; see GrampsjsOidcAccounts.
export const OIDC_LINK_RESULT_KEY = 'oidc_link_result'

// Where a sign-in returns to instead of the home page, e.g. the page that was
// opened while signed out, or the settings page after signing in again there.
export const OIDC_RETURN_PATH_KEY = 'oidc_return_path'

// Pages that are part of signing in, which a sign-in never returns to
const SIGN_IN_PAGES = ['login', 'register', 'firstrun', 'oidc']

export function rememberReturnPath(pathname) {
  if (SIGN_IN_PAGES.includes(pathname.split('/')[1])) {
    return
  }
  try {
    sessionStorage.setItem(OIDC_RETURN_PATH_KEY, pathname)
  } catch {
    // then the sign-in ends on the home page
  }
}

export function takeReturnPath() {
  try {
    const path = sessionStorage.getItem(OIDC_RETURN_PATH_KEY)
    sessionStorage.removeItem(OIDC_RETURN_PATH_KEY)
    // only paths on this site
    return path?.startsWith('/') && !path.startsWith('//') ? path : '/'
  } catch {
    return '/'
  }
}

// The providers to offer for signing in again, as {id, name}: the configured
// ones the user has linked, or, if `accounts` is null because the API can't
// list them or the configuration could not be loaded, the one from the
// token's `oidc_provider` claim. Tokens from a refresh don't have that claim.
export function reloginProviders(config, accounts, claimProvider) {
  const configLoaded = Boolean(config) && !('error' in config)
  if (configLoaded && !config.enabled) {
    return []
  }
  const configured = (configLoaded && config.providers) || []
  if (!configLoaded || !Array.isArray(accounts)) {
    if (!claimProvider) {
      return []
    }
    const name = configured.find(p => p.id === claimProvider)?.name
    return [{id: claimProvider, name: name ?? claimProvider}]
  }
  const linked = new Set(accounts.map(account => account.provider_id))
  return configured
    .filter(p => linked.has(p.id))
    .map(p => ({id: p.id, name: p.name ?? p.id}))
}

// A link started in Settings comes back with `link_code` or `error` instead of
// a login code. Only the user who started it can complete it, with their token.
export async function completeLink(appState, linkCode, error) {
  let result = {error: error || 'link_failed'}
  if (linkCode) {
    const res = await appState.apiPost(
      '/api/oidc/link/complete/',
      {code: linkCode},
      {dbChanged: false, saving: false}
    )
    result = 'error' in res ? {error: res.error} : {linked: res.data.provider}
  }
  try {
    sessionStorage.setItem(OIDC_LINK_RESULT_KEY, JSON.stringify(result))
  } catch {
    // the settings page then just shows the current state
  }
  window.location.href = '/settings/user'
}

// The code is single use, so the exchange must not run twice.
let oidcCompleteStarted = false

export async function handleOIDCComplete(errorCallback, appState) {
  if (oidcCompleteStarted) {
    return
  }
  oidcCompleteStarted = true
  try {
    const params = new URLSearchParams(window.location.hash.slice(1))
    const code = params.get('code')

    // Remove the fragment from the address bar before anything can read the
    // code back out of it.
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname)
    }

    if (params.has('link_code') || params.has('error')) {
      await completeLink(appState, params.get('link_code'), params.get('error'))
      return
    }

    if (!code) {
      throw new Error('Authorization code missing')
    }

    const resp = await fetch(`${__APIHOST__}/api/oidc/tokens/`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({code}),
    })

    if (!resp.ok) {
      const errorText = await resp.text()
      throw new Error(
        errorText ? `${resp.statusText}: ${errorText}` : `Error ${resp.status}`
      )
    }

    const data = await resp.json()
    if (!data.access_token) {
      throw new Error('Access token missing in response')
    }

    storeTokens(data)

    const path = takeReturnPath()
    requestAnimationFrame(() => {
      window.location.href = path
    })
  } catch (error) {
    errorCallback(`OIDC authentication failed: ${error.message}`)
    window.location.href = '/'
  }
}
