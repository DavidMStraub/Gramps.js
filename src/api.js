import {jwtDecode} from 'jwt-decode'

import {fireEvent, normalizeRect} from './util.js'

export const __APIHOST__ = 'http://localhost:5555'

// Access token expiration time (15 minutes in milliseconds)
export const ACCESS_TOKEN_EXPIRY_MS = 15 * 60 * 1000

export function doLogout() {
  localStorage.removeItem('access_token')
  localStorage.removeItem('access_token_expires')
  localStorage.removeItem('refresh_token')
  localStorage.removeItem('id_token')
  // `expired`: the session ended by itself, unlike in `Auth.signout`
  fireEvent(window, 'user:loggedout', {expired: true})
}

export function storeAuthToken(authToken, expires) {
  localStorage.setItem('access_token', authToken)
  localStorage.setItem('access_token_expires', expires)
}

export function storeRefreshToken(refreshToken) {
  localStorage.setItem('refresh_token', refreshToken)
}

export function getTreeId() {
  const accessToken = localStorage.getItem('access_token')
  let claims = {}
  try {
    claims = jwtDecode(accessToken) || {}
  } catch {
    claims = {}
  }
  return claims.tree
}

export function getTreeFromToken(token) {
  try {
    const claims = jwtDecode(token) || {}
    return claims.tree
  } catch {
    return null
  }
}

// Raised when the shared token has moved to a different tree than the one
// this tab pinned. Distinct from an auth failure: callers swallow those and
// let the backend answer, but a mismatch must abort the request.
export class TreeMismatchError extends Error {
  constructor() {
    super('The family tree was changed in another tab')
    this.name = 'TreeMismatchError'
  }
}

// True when a tab pinned to `tabTreeId` holds a token for a different tree.
// Only called with a tree id read from a token that was actually obtained,
// so a missing `currentTreeId` means a treeless token, not a failed refresh.
export function isTreeMismatch(tabTreeId, currentTreeId) {
  return Boolean(tabTreeId) && tabTreeId !== currentTreeId
}

// Thumbnail and tile cache keys contain object handles, which are only unique
// within a tree, so these caches must be emptied whenever the tree changes.
export function clearMediaCaches() {
  const container = navigator.serviceWorker
  if (!container) return
  const message = {type: 'CLEAR_MEDIA_CACHES'}
  if (container.controller) {
    // Synchronous, so the message survives a caller that navigates next.
    container.controller.postMessage(message)
    return
  }
  // A hard reload leaves the page uncontrolled while the caches are still
  // populated. Callers in that state do not navigate, so the lookup is safe.
  container.getRegistration().then(reg => reg?.active?.postMessage(message))
}

export function getPermissions() {
  const accessToken = localStorage.getItem('access_token')
  if (!accessToken || accessToken === '1') {
    return []
  }
  try {
    const claims = jwtDecode(accessToken) || {}
    return Array.isArray(claims.permissions) ? claims.permissions : []
  } catch (e) {
    return []
  }
}

// grampsjs_settings are tree-independent settings
// grampsjs_settings_tree are tree-dependendent settings
// this function returns all of them without distinguishing
export function getSettings() {
  try {
    const settingString = localStorage.getItem('grampsjs_settings')
    const settings = JSON.parse(settingString) || {}
    const settingStringTree = localStorage.getItem('grampsjs_settings_tree')
    const treeId = getTreeId() || 'unknown'
    const settingsTree = JSON.parse(settingStringTree)?.[treeId] || {}
    return {...settings, ...settingsTree}
  } catch (e) {
    return {}
  }
}

// update the settings; if `tree` is true, update the tree-dependent settings
// otherwise the tree-independent ones
export function updateSettings(settings, tree = false) {
  const key = tree ? 'grampsjs_settings_tree' : 'grampsjs_settings'
  const settingString = localStorage.getItem(key)
  const parsedSettings = JSON.parse(settingString) || {}
  const treeId = getTreeId() || 'unknown'
  const existingSettings = tree ? parsedSettings?.[treeId] : parsedSettings
  const finalSettings = {...existingSettings, ...settings}
  const data = tree
    ? {...parsedSettings, [treeId]: finalSettings}
    : finalSettings
  localStorage.setItem(key, JSON.stringify(data))
  fireEvent(window, 'settings:changed')
}

export function getMapViewport() {
  try {
    const treeId = getTreeId() || 'unknown'
    const {lat, lng, zoom} =
      JSON.parse(localStorage.getItem('grampsjs_map_viewport'))?.[treeId] ?? {}
    if (
      typeof lat === 'number' &&
      typeof lng === 'number' &&
      typeof zoom === 'number'
    ) {
      return {lat, lng, zoom}
    }
  } catch (_) {
    // ignore
  }
  return null
}

export function saveMapViewport(lat, lng, zoom) {
  try {
    const treeId = getTreeId() || 'unknown'
    const existing =
      JSON.parse(localStorage.getItem('grampsjs_map_viewport')) ?? {}
    existing[treeId] = {lat, lng, zoom}
    localStorage.setItem('grampsjs_map_viewport', JSON.stringify(existing))
  } catch (_) {
    // ignore
  }
}

// Map style ('base' or 'ohm'), hidden overlay handles, overlay opacity by
// handle and the places display (mode, heat map radius and intensity
// factors) of the map view, per tree.
export function getMapLayerSettings() {
  try {
    const treeId = getTreeId() || 'unknown'
    const settings = JSON.parse(localStorage.getItem('grampsjs_map_layers'))?.[
      treeId
    ]
    if (
      typeof settings?.style === 'string' &&
      Array.isArray(settings?.hiddenOverlays)
    ) {
      const {overlayOpacity} = settings
      return {
        ...settings,
        // settings saved before opacity have no overlay opacity
        overlayOpacity:
          overlayOpacity && typeof overlayOpacity === 'object'
            ? overlayOpacity
            : {},
      }
    }
  } catch (_) {
    // ignore
  }
  return null
}

export function saveMapLayerSettings({
  style,
  hiddenOverlays,
  overlayOpacity = {},
  placesMode,
  heatmapRadius,
  heatmapIntensity,
}) {
  try {
    const treeId = getTreeId() || 'unknown'
    const existing =
      JSON.parse(localStorage.getItem('grampsjs_map_layers')) ?? {}
    existing[treeId] = {
      style,
      hiddenOverlays,
      overlayOpacity,
      placesMode,
      heatmapRadius,
      heatmapIntensity,
    }
    localStorage.setItem('grampsjs_map_layers', JSON.stringify(existing))
  } catch (_) {
    // ignore
  }
}

export const TREE_CONFIG_APP_TITLE = 'frontend.appTitle'

// The name the app shows for the tree: the app title set for it, else the
// name of its database, or '' when it has neither
export function getTreeName(appState) {
  return (
    appState?.treeConfig?.[TREE_CONFIG_APP_TITLE] ||
    appState?.dbInfo?.database?.name ||
    ''
  )
}
export const TREE_CONFIG_PRIMARY_COLOR = 'frontend.primaryColor'
export const TREE_CONFIG_SECONDARY_COLOR = 'frontend.secondaryColor'
export const TREE_CONFIG_HOME_PAGE_NOTE = 'frontend.homePageNote'
export const TREE_CONFIG_HOME_PAGE_IMAGE = 'frontend.homePageImage'
// the plugins installed in the tree, [{mirror, id, sha, sha256, key, ...}]
export const TREE_CONFIG_PLUGINS = 'frontend.plugins'
// the plugin views shown in the main menu, ['<key>/<view>']
export const TREE_CONFIG_PLUGIN_MENU = 'frontend.pluginMenu'

export function getTreeConfig() {
  try {
    const treeId = getTreeId() ?? 'unknown'
    const data = JSON.parse(localStorage.getItem('grampsjs_tree_config')) ?? {}
    return data[treeId] ?? {}
  } catch (e) {
    return {}
  }
}

export function setTreeConfig(config) {
  try {
    const treeId = getTreeId() ?? 'unknown'
    const all = JSON.parse(localStorage.getItem('grampsjs_tree_config')) ?? {}
    all[treeId] = config
    localStorage.setItem('grampsjs_tree_config', JSON.stringify(all))
  } catch (e) {
    // ignore
  }
}

export function getRecentObjects() {
  try {
    const string = localStorage.getItem('recentObjects')
    const data = JSON.parse(string)
    if (Array.isArray(data)) {
      return data
    }
    const tree = getTreeId()
    if (tree) {
      return data[tree]
    }
    return []
  } catch (e) {
    return []
  }
}

export function setRecentObjects(data) {
  const tree = getTreeId()
  const objectData = tree ? {[tree]: data} : data
  const stringData = JSON.stringify(objectData)
  localStorage.setItem('recentObjects', stringData)
}

export function getChatHistory() {
  try {
    const string = localStorage.getItem('chatMessages')
    const data = JSON.parse(string)
    const tree = getTreeId()
    if (tree) {
      return data[tree]
    }
    return []
  } catch (e) {
    return []
  }
}

export function setChatHistory(data) {
  const tree = getTreeId()
  if (!tree) {
    return
  }
  const stringDataAll = localStorage.getItem('chatMessages')
  const objectDataAll = JSON.parse(stringDataAll)
  const objectDataNew = {[tree]: data}
  const objectData = {...objectDataAll, ...objectDataNew}
  const stringData = JSON.stringify(objectData)
  localStorage.setItem('chatMessages', stringData)
}

export function getChatTaskId() {
  try {
    const tree = getTreeId()
    if (!tree) {
      return null
    }
    const string = localStorage.getItem('chatTaskId')
    const data = JSON.parse(string)
    return data?.[tree] ?? null
  } catch (e) {
    return null
  }
}

export function setChatTaskId(taskId, onlyIfEquals = undefined) {
  const tree = getTreeId()
  if (!tree) {
    return
  }
  if (taskId === null) {
    try {
      const string = localStorage.getItem('chatTaskId')
      const data = JSON.parse(string) ?? {}
      if (onlyIfEquals !== undefined && data[tree] !== onlyIfEquals) {
        return
      }
      delete data[tree]
      localStorage.setItem('chatTaskId', JSON.stringify(data))
    } catch (e) {
      // ignore
    }
    return
  }
  try {
    const string = localStorage.getItem('chatTaskId')
    const data = {...(JSON.parse(string) ?? {}), [tree]: taskId}
    localStorage.setItem('chatTaskId', JSON.stringify(data))
  } catch (e) {
    // ignore
  }
}

export function getChatMessageHistoryRaw() {
  try {
    const tree = getTreeId()
    if (!tree) {
      return null
    }
    const string = localStorage.getItem('chatMessageHistoryRaw')
    const data = JSON.parse(string)
    return data?.[tree] ?? null
  } catch (e) {
    return null
  }
}

export function setChatMessageHistoryRaw(blob, onlyIfEquals = undefined) {
  const tree = getTreeId()
  if (!tree) {
    return
  }
  if (blob === null) {
    try {
      const string = localStorage.getItem('chatMessageHistoryRaw')
      const data = JSON.parse(string) ?? {}
      if (onlyIfEquals !== undefined && data[tree] !== onlyIfEquals) {
        return
      }
      delete data[tree]
      localStorage.setItem('chatMessageHistoryRaw', JSON.stringify(data))
    } catch (e) {
      // ignore
    }
    return
  }
  try {
    const string = localStorage.getItem('chatMessageHistoryRaw')
    const data = {...(JSON.parse(string) ?? {}), [tree]: blob}
    localStorage.setItem('chatMessageHistoryRaw', JSON.stringify(data))
  } catch (e) {
    // ignore
  }
}

// Editor draft management
const DRAFT_EXPIRY_DAYS = 7

// `base` is the text the draft was started from
export function saveDraft(key, data, base) {
  const tree = getTreeId()
  if (!tree || !key) {
    return
  }
  try {
    const stringDataAll = localStorage.getItem('grampsjs_editor_drafts')
    const objectDataAll = stringDataAll ? JSON.parse(stringDataAll) : {}
    const treeDrafts = objectDataAll[tree] || {}

    treeDrafts[key] = {
      data,
      base,
      timestamp: Date.now(),
    }

    objectDataAll[tree] = treeDrafts
    localStorage.setItem(
      'grampsjs_editor_drafts',
      JSON.stringify(objectDataAll)
    )
  } catch (e) {
    // Silently fail if localStorage is full or unavailable
    console.warn('Failed to save draft:', e)
  }
}

export function getDraft(key) {
  const tree = getTreeId()
  if (!tree || !key) {
    return null
  }
  try {
    const stringDataAll = localStorage.getItem('grampsjs_editor_drafts')
    if (!stringDataAll) {
      return null
    }
    const objectDataAll = JSON.parse(stringDataAll)
    const treeDrafts = objectDataAll[tree] || {}
    const draft = treeDrafts[key]

    if (!draft) {
      return null
    }

    // Check if draft is expired
    const ageInDays = (Date.now() - draft.timestamp) / (1000 * 60 * 60 * 24)
    if (ageInDays > DRAFT_EXPIRY_DAYS) {
      // Clean up expired draft
      delete treeDrafts[key]
      objectDataAll[tree] = treeDrafts
      localStorage.setItem(
        'grampsjs_editor_drafts',
        JSON.stringify(objectDataAll)
      )
      return null
    }

    return draft
  } catch (e) {
    return null
  }
}

export function clearDraft(key) {
  const tree = getTreeId()
  if (!tree || !key) {
    return
  }
  try {
    const stringDataAll = localStorage.getItem('grampsjs_editor_drafts')
    if (!stringDataAll) {
      return
    }
    const objectDataAll = JSON.parse(stringDataAll)
    const treeDrafts = objectDataAll[tree] || {}

    if (treeDrafts[key]) {
      delete treeDrafts[key]
      objectDataAll[tree] = treeDrafts
      localStorage.setItem(
        'grampsjs_editor_drafts',
        JSON.stringify(objectDataAll)
      )
    }
  } catch (e) {
    // Silently fail
  }
}

export function clearDraftsWithPrefix(prefix) {
  const tree = getTreeId()
  if (!tree || !prefix) {
    return
  }
  try {
    const stringDataAll = localStorage.getItem('grampsjs_editor_drafts')
    if (!stringDataAll) {
      return
    }
    const objectDataAll = JSON.parse(stringDataAll)
    const treeDrafts = objectDataAll[tree] || {}

    // Delete all keys that start with the prefix
    const keysToDelete = []
    Object.keys(treeDrafts).forEach(key => {
      if (key.startsWith(prefix)) {
        keysToDelete.push(key)
      }
    })

    if (keysToDelete.length > 0) {
      keysToDelete.forEach(key => {
        delete treeDrafts[key]
      })
      objectDataAll[tree] = treeDrafts
      localStorage.setItem(
        'grampsjs_editor_drafts',
        JSON.stringify(objectDataAll)
      )
    }
  } catch (e) {
    // Silently fail
  }
}

export function cleanOldDrafts() {
  try {
    const stringDataAll = localStorage.getItem('grampsjs_editor_drafts')
    if (!stringDataAll) {
      return
    }
    const objectDataAll = JSON.parse(stringDataAll)
    const cutoffTime = Date.now() - DRAFT_EXPIRY_DAYS * 24 * 60 * 60 * 1000

    // Clean all trees
    Object.keys(objectDataAll).forEach(treeId => {
      const treeDrafts = objectDataAll[treeId] || {}
      Object.keys(treeDrafts).forEach(key => {
        if (treeDrafts[key].timestamp < cutoffTime) {
          delete treeDrafts[key]
        }
      })
      objectDataAll[treeId] = treeDrafts
    })

    localStorage.setItem(
      'grampsjs_editor_drafts',
      JSON.stringify(objectDataAll)
    )
  } catch (e) {
    // Silently fail
  }
}

// The e-mail is in the language `locale`, with API 3.27.0 or newer; older
// versions ignore it.
export async function apiResetPassword(username, locale = '') {
  try {
    const query = locale ? `?${new URLSearchParams({locale})}` : ''
    const resp = await fetch(
      `${__APIHOST__}/api/users/${username}/password/reset/trigger/${query}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      }
    )
    let resJson
    try {
      resJson = await resp.json()
    } catch (error) {
      resJson = {}
    }
    if (resp.status === 404) {
      throw new Error('User not found or user has no e-mail address.')
    }
    if (resp.status === 500) {
      throw new Error(
        'The server encountered an error while trying to send the e-mail.'
      )
    }
    if (resp.status !== 201 && resp.status !== 202) {
      throw new Error(
        resJson?.error?.message || resp.statusText || `Error ${resp.status}`
      )
    }
    return {}
  } catch (error) {
    return {error: error.message}
  }
}

export async function apiGetOIDCConfig() {
  try {
    const resp = await fetch(`${__APIHOST__}/api/oidc/config/`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    })
    if (!resp.ok) {
      let resJson
      try {
        resJson = await resp.json()
      } catch {
        resJson = {}
      }
      throw new Error(
        resJson?.error?.message || resp.statusText || `Error ${resp.status}`
      )
    }
    return await resp.json()
  } catch (error) {
    return {error: error.message}
  }
}

// Whether new accounts can be registered, in `tree` if given. Resolves to
// null when the server does not say, e.g. a backend without this endpoint.
export async function apiGetRegistrationEnabled(tree = '') {
  try {
    const query = tree ? `?${new URLSearchParams({tree})}` : ''
    const resp = await fetch(`${__APIHOST__}/api/register/config/${query}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    })
    if (!resp.ok) {
      return null
    }
    const {enabled} = await resp.json()
    return typeof enabled === 'boolean' ? enabled : null
  } catch {
    return null
  }
}

// `tree` names the tree a new account is created in; multi-tree servers
// need it for identities that are not linked to an account yet.
export async function apiOIDCLogin(providerId, tree = '') {
  try {
    if (!providerId) {
      throw new Error('Provider ID is required')
    }
    const params = new URLSearchParams({provider: providerId})
    if (tree) {
      params.append('tree', tree)
    }
    window.location.href = `${__APIHOST__}/api/oidc/login/?${params}`
    return {success: true}
  } catch (error) {
    return {error: error.message}
  }
}

export async function apiGetOIDCLogoutUrl(
  providerId,
  idToken,
  postLogoutRedirectUri
) {
  try {
    if (!providerId) {
      throw new Error('Provider ID is required')
    }
    const params = new URLSearchParams({provider: providerId})
    if (idToken) {
      params.append('id_token', idToken)
    }
    if (postLogoutRedirectUri) {
      params.append('post_logout_redirect_uri', postLogoutRedirectUri)
    }
    const resp = await fetch(
      `${__APIHOST__}/api/oidc/logout/?${params.toString()}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
      }
    )
    let resJson
    try {
      resJson = await resp.json()
    } catch (error) {
      resJson = {}
    }
    if (!resp.ok) {
      throw new Error(
        resJson?.error?.message || resp.statusText || `Error ${resp.status}`
      )
    }
    return resJson
  } catch (error) {
    return {error: error.message, logout_url: null}
  }
}

// The registration endpoint accepts one request per second
export const REGISTER_RETRY_DELAY_MS = 1100

async function postRegistration(username, payload) {
  const resp = await fetch(`${__APIHOST__}/api/users/${username}/register/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  let resJson
  try {
    resJson = await resp.json()
  } catch (error) {
    resJson = {}
  }
  return {resp, resJson}
}

// The confirmation e-mail is in the language `locale`. API versions before
// 3.27.0 refuse the field, so the registration is then sent again without it.
export async function apiRegisterUser(
  username,
  password,
  email,
  fullname,
  tree,
  locale = ''
) {
  try {
    let payload = {password, email, full_name: fullname}
    payload = tree ? {...payload, tree} : payload
    let {resp, resJson} = await postRegistration(
      username,
      locale ? {...payload, locale} : payload
    )
    if (resp.status === 422 && resJson?.error?.messages?.json?.locale) {
      await new Promise(resolve => {
        setTimeout(resolve, REGISTER_RETRY_DELAY_MS)
      })
      ;({resp, resJson} = await postRegistration(username, payload))
    }
    if (resp.status === 409) {
      throw new Error('Username or e-mail already taken.')
    }
    if (resp.status !== 201) {
      throw new Error(
        resJson?.error?.message || resp.statusText || `Error ${resp.status}`
      )
    }
    return {}
  } catch (error) {
    return {error: error.message}
  }
}

export async function apiGetTokens(username, password) {
  try {
    const resp = await fetch(`${__APIHOST__}/api/token/`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({username, password}),
    })
    if (resp.status === 401 || resp.status === 403) {
      throw new Error('Wrong username or password')
    } else if (resp.status !== 200) {
      let resJson
      try {
        resJson = await resp.json()
      } catch {
        resJson = {}
      }
      throw new Error(
        resJson?.error?.message || resp.statusText || `Error ${resp.status}`
      )
    }
    const data = await resp.json()
    if (data.access_token === undefined) {
      return {error: 'Access token missing in response'}
    }
    if (data.refresh_token === undefined) {
      return {error: 'Refresh token missing in response'}
    }
    const expires = Date.now() + ACCESS_TOKEN_EXPIRY_MS
    storeAuthToken(data.access_token, expires)
    storeRefreshToken(data.refresh_token)
    return {}
  } catch (error) {
    return {error: error.message}
  }
}

// Makes the user, who has no tree, a user of this one. The caller reloads the
// app's data, as db:changed would do so before the token names the tree.
export async function joinTree(appState, treeId) {
  const res = await appState.apiPut(
    '/api/users/-/',
    {tree: treeId},
    {dbChanged: false}
  )
  if ('error' in res) return {error: res.error}
  await appState.refreshTokenIfNeeded(true)
  return {}
}

// Creates a family tree and returns {data: tree} or {error}. With `own`, a user
// without a tree becomes a user of the new one. If only that fails, the tree
// exists nevertheless, so the message is returned as `ownError` with the data.
//
// db:changed is suppressed, as it stands for a change in the user's own tree,
// and between the two requests the user has none yet.
export async function createTree(appState, name, {own = false} = {}) {
  const res = await appState.apiPost('/api/trees/', {name}, {dbChanged: false})
  if ('error' in res) return {error: res.error}
  const treeId = res.data?.id
  if (!treeId) {
    return {error: 'Tree creation did not return an id'}
  }
  if (!own) return {data: res.data}
  const res2 = await joinTree(appState, treeId)
  if ('error' in res2) return {data: res.data, ownError: res2.error}
  return {data: res.data}
}

export function getExporterUrl(id, options) {
  const jwt = localStorage.getItem('access_token')
  const queryParam = new URLSearchParams(options).toString()
  return `${__APIHOST__}/api/exporters/${id}/file?jwt=${jwt}&${queryParam}`
}

export function getExporterDownloadUrl(url) {
  const jwt = localStorage.getItem('access_token')
  return `${__APIHOST__}${url}?jwt=${jwt}`
}

/**
 * Whether a task result URL points to a finished export or media archive,
 * the files the UI offers to download with the access token.
 */
export function isExportDownloadUrl(url) {
  return (
    typeof url === 'string' &&
    (url.startsWith('/api/exporters/') || url.startsWith('/api/media/archive/'))
  )
}

/**
 * Downloads an export file through `anchor`, an `<a>` in the caller's
 * template. The URL carries the access token, so the token is refreshed
 * first.
 */
export async function downloadExportFile(appState, anchor, url, fileName) {
  await appState.refreshTokenIfNeeded()
  anchor.href = getExporterDownloadUrl(url)
  anchor.download = fileName
  anchor.click()
}

export function getTileUrl(handle, checksum = null) {
  const jwt = localStorage.getItem('access_token')
  const base = `${__APIHOST__}/api/media/${handle}/tile/{z}/{x}/{y}`
  if (jwt === null) {
    return checksum ? `${base}?checksum=${checksum}` : base
  }
  return `${base}?jwt=${jwt}${_checksumParam(checksum)}`
}

export function getMediaUrl(handle, download = false) {
  const jwt = localStorage.getItem('access_token')
  if (jwt === null) {
    const url = `${__APIHOST__}/api/media/${handle}/file`
    return download ? `${url}?download=1` : url
  }
  const url = `${__APIHOST__}/api/media/${handle}/file?jwt=${jwt}`
  return download ? `${url}&download=1` : url
}

function _isNormalizedRect(rect) {
  if (!Array.isArray(rect) || rect.length !== 4) {
    return false
  }
  const [x1, y1, x2, y2] = rect
  const values = [x1, y1, x2, y2]
  if (values.some(value => !Number.isInteger(value))) {
    return false
  }
  if (values.some(value => value < 0 || value > 100)) {
    return false
  }
  return x1 < x2 && y1 < y2
}

function _getRectForUrl(rect) {
  return _isNormalizedRect(rect) ? rect : normalizeRect(rect)
}

export function getMediaUrlCropped(handle, rect) {
  const normalizedRect = _getRectForUrl(rect)
  if (!normalizedRect) {
    return getMediaUrl(handle)
  }
  const jwt = localStorage.getItem('access_token')
  const [x1, y1, x2, y2] = normalizedRect
  if (jwt === null) {
    return `${__APIHOST__}/api/media/${handle}/cropped/${x1}/${y1}/${x2}/${y2}`
  }
  return `${__APIHOST__}/api/media/${handle}/cropped/${x1}/${y1}/${x2}/${y2}?jwt=${jwt}`
}

function _checksumParam(checksum) {
  return checksum ? `&checksum=${checksum}` : ''
}

export function getThumbnailUrl(handle, size, square = false, checksum = null) {
  const jwt = localStorage.getItem('access_token')
  const cs = _checksumParam(checksum)
  if (jwt === null) {
    return `${__APIHOST__}/api/media/${handle}/thumbnail/${size}?square=${square}${cs}`
  }
  return `${__APIHOST__}/api/media/${handle}/thumbnail/${size}?jwt=${jwt}&square=${square}${cs}`
}

export function getThumbnailUrlCropped(
  handle,
  rect,
  size,
  square = false,
  checksum = null
) {
  const normalizedRect = _getRectForUrl(rect)
  if (!normalizedRect) {
    return getThumbnailUrl(handle, size, square, checksum)
  }
  const jwt = localStorage.getItem('access_token')
  const cs = _checksumParam(checksum)
  const [x1, y1, x2, y2] = normalizedRect
  if (jwt === null) {
    return `${__APIHOST__}/api/media/${handle}/cropped/${x1}/${y1}/${x2}/${y2}/thumbnail/${size}?square=${square}${cs}`
  }
  return `${__APIHOST__}/api/media/${handle}/cropped/${x1}/${y1}/${x2}/${y2}/thumbnail/${size}?jwt=${jwt}&square=${square}${cs}`
}

export async function queryNominatim(
  q,
  {lang = 'en', limit = 10, signal} = {}
) {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
    q
  )}&format=jsonv2&limit=${limit}&accept-language=${lang}`
  try {
    const resp = await fetch(url, {
      headers: {Accept: 'application/json'},
      signal,
    })
    if (!resp.ok) {
      return {error: resp.statusText, status: resp.status}
    }
    return {data: await resp.json()}
  } catch (error) {
    if (error.name === 'AbortError') throw error
    return {error: error.message}
  }
}

export function getTreeBookmarks() {
  try {
    const string = localStorage.getItem('bookmarks')
    const data = JSON.parse(string)
    const tree = getTreeId()
    if (tree) {
      return data[tree]
    }
    return {}
  } catch (e) {
    return {}
  }
}

export function getAllBookmarks() {
  try {
    const string = localStorage.getItem('bookmarks')
    const data = JSON.parse(string) ?? {}
    return data
  } catch (e) {
    return {}
  }
}

export function hasBookmark(endpoint, handle) {
  const data = getTreeBookmarks()
  return !!data?.[endpoint]?.includes(handle)
}

export function addBookmark(endpoint, handle) {
  const tree = getTreeId()
  const data = getAllBookmarks()
  if (!Object.hasOwn(data, tree)) {
    data[tree] = {[endpoint]: [handle]}
  } else if (!Object.hasOwn(data[tree], endpoint)) {
    data[tree] = {...data[tree], [endpoint]: [handle]}
  } else {
    data[tree][endpoint] = [
      ...data[tree][endpoint].filter(h => h !== handle),
      handle,
    ]
  }
  const stringData = JSON.stringify(data)
  localStorage.setItem('bookmarks', stringData)
}

export function deleteBookmark(endpoint, handle) {
  const tree = getTreeId()
  const data = getAllBookmarks()
  if (data?.[tree]?.[endpoint]) {
    data[tree][endpoint] = [...data[tree][endpoint].filter(h => h !== handle)]
    const stringData = JSON.stringify(data)
    localStorage.setItem('bookmarks', stringData)
  }
}

export class Auth {
  constructor() {
    this._refreshingTokens = null
    // Tree this tab works in. Tokens are shared between tabs via localStorage,
    // so the stored token can move to another tree underneath this tab.
    this.tabTreeId = null
  }

  // Logout only; a tab never repins itself while showing one tree's data.
  unpinTree() {
    this.tabTreeId = null
  }

  // eslint-disable-next-line class-methods-use-this
  get accessToken() {
    return localStorage.getItem('access_token')
  }

  // eslint-disable-next-line class-methods-use-this
  get refreshToken() {
    return localStorage.getItem('refresh_token')
  }

  async getValidAccessToken(force = false) {
    if (force || this._shouldRefresh()) {
      if (this._refreshingTokens) {
        // If already refreshing, wait for that to finish
        await this._refreshingTokens
      } else {
        // Start the refresh process and store the promise
        this._refreshingTokens = this.refreshAuthTokens().finally(() => {
          this._refreshingTokens = null
        })
        await this._refreshingTokens
      }
    }
    const token = this.accessToken
    this._checkTree(token)
    return token
  }

  // Pins from the token the request will carry, so reads and writes are both
  // covered by one rule.
  _checkTree(token) {
    if (!token) return
    let claims
    try {
      claims = jwtDecode(token)
    } catch {
      // Undecodable: let the backend answer with the auth error.
      return
    }
    // A decodable token with no tree still mismatches a pinned tab.
    const tree = claims?.tree
    if (isTreeMismatch(this.tabTreeId, tree)) {
      throw new TreeMismatchError()
    }
    if (tree) {
      this.tabTreeId = tree
    }
  }

  _shouldRefresh() {
    const {claims} = this
    if (!claims.exp) return true
    const tolerance = 60 * 1000 // 1 minute tolerance
    return claims.exp * 1000 < Date.now() + tolerance
  }

  get claims() {
    const token = this.accessToken
    if (!token) return {}
    return jwtDecode(token)
  }

  isTokenFresh() {
    return !!this.claims.fresh
  }

  async signout() {
    const oidcProvider = this.claims.oidc_provider
    const idToken = localStorage.getItem('id_token')

    localStorage.removeItem('access_token')
    localStorage.removeItem('access_token_expires')
    localStorage.removeItem('refresh_token')
    localStorage.removeItem('id_token')

    // Resolve the logout URL before firing `user:loggedout`: the login view it
    // renders auto-redirects to the IdP, aborting this request and logging the
    // user straight back in (#1325).
    let logoutUrl = ''
    if (oidcProvider) {
      try {
        const postLogoutRedirectUri = window.location.origin
        const result = await apiGetOIDCLogoutUrl(
          oidcProvider,
          idToken,
          postLogoutRedirectUri
        )
        logoutUrl = result?.logout_url || ''
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn('Failed to get OIDC logout URL:', error)
      }
    }

    // `redirecting`: clean up, but stay put — we are leaving for the IdP.
    fireEvent(window, 'user:loggedout', {redirecting: !!logoutUrl})

    if (logoutUrl) {
      window.location.href = logoutUrl
    }
  }

  async refreshAuthTokens(attempts = 3) {
    if (this.refreshToken === null) {
      throw new Error('No refresh token found')
    }
    const resp = await fetch(`${__APIHOST__}/api/token/refresh/`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.refreshToken}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
    })
    if (resp.status === 403 || resp.status === 422) {
      doLogout()
      throw new Error('Failed refreshing token')
    }
    // handle 429 too-many-attempts
    if (resp.status === 429 && attempts > 0) {
      // retry after 1s
      const jitter = Math.floor(Math.random() * 1000)
      await new Promise(resolve => setTimeout(resolve, 1000 + jitter))
      return this.refreshAuthTokens(attempts - 1)
    }
    const data = await resp.json()
    if (data.access_token === undefined) {
      throw new Error('Access token missing in response')
    }
    localStorage.setItem('access_token', data.access_token)
    fireEvent(window, 'token:refreshed')
    return {}
  }
}

// With `etag`, the request is conditional: an unchanged resource returns
// `{notModified: true}` with the response headers and no data.
export async function apiGet(auth, endpoint, {etag} = {}) {
  let status
  let resJson
  try {
    const headers = {}
    if (etag) {
      headers['If-None-Match'] = etag
    }
    try {
      const accessToken = await auth.getValidAccessToken()
      headers.Authorization = `Bearer ${accessToken}`
    } catch (error) {
      // Auth failures fall through to the backend; a tree mismatch must not.
      if (error instanceof TreeMismatchError) throw error
    }
    const resp = await fetch(`${__APIHOST__}${endpoint}`, {
      method: 'GET',
      headers,
    })
    status = resp.status
    if (etag && resp.status === 304) {
      return {
        notModified: true,
        total_count: resp.headers.get('X-Total-Count'),
        etag: resp.headers.get('ETag'),
      }
    }
    try {
      resJson = await resp.json()
    } catch (error) {
      resJson = {}
    }
    if (resp.status === 403) {
      throw new Error(
        resJson?.error?.message || resJson?.message || 'Authorization error'
      )
    }
    if (resp.status !== 200) {
      throw new Error(
        resJson?.error?.message ||
          resJson?.message ||
          resJson?.status ||
          resp.statusText ||
          `Error ${resp.status}`
      )
    }
    return {
      data: resJson,
      total_count: resp.headers.get('X-Total-Count'),
      etag: resp.headers.get('ETag'),
    }
  } catch (error) {
    const errorDetail = {method: 'GET', endpoint, status, response: resJson}
    if (error instanceof TypeError) {
      return {error: 'Network error', errorDetail}
    }
    return {error: error.message, errorDetail}
  }
}

// Sends a request like fetch, with XMLHttpRequest, which reports the upload
// progress: `onUploadProgress` receives the fraction of the body sent so far,
// from 0 to 1. Resolves with an object offering the parts of a fetch Response
// that apiPutPostDelete reads.
export function sendWithUploadProgress(
  url,
  {method, headers, body},
  onUploadProgress
) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(method, url)
    Object.entries(headers).forEach(([name, value]) =>
      xhr.setRequestHeader(name, value)
    )
    xhr.upload.addEventListener('progress', e => {
      if (e.lengthComputable && e.total > 0) {
        onUploadProgress(e.loaded / e.total)
      }
    })
    xhr.addEventListener('load', () =>
      resolve({
        status: xhr.status,
        statusText: xhr.statusText,
        json: async () => JSON.parse(xhr.responseText),
        text: async () => xhr.responseText,
        headers: {get: name => xhr.getResponseHeader(name)},
      })
    )
    // fetch rejects with a TypeError on network failures, too
    const fail = () => reject(new TypeError('Network error'))
    xhr.addEventListener('error', fail)
    xhr.addEventListener('abort', fail)
    xhr.addEventListener('timeout', fail)
    xhr.send(body)
  })
}

export async function apiPutPostDelete(
  auth,
  method,
  endpoint,
  payload,
  {
    isJson = true,
    acceptTextResult = false,
    dbChanged = true,
    requireFresh = false,
    skipAuth = false,
    onUploadProgress = null,
    headers: extraHeaders = {},
  } = {}
) {
  let resJson
  let status
  try {
    let headers = {...extraHeaders}
    if (!skipAuth) {
      try {
        const accessToken = await auth.getValidAccessToken()
        headers = {
          ...headers,
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        }
      } catch (error) {
        // Auth failures fall through to the backend; a tree mismatch must not.
        if (error instanceof TreeMismatchError) throw error
      }
    }
    if (isJson) {
      headers['Content-Type'] = 'application/json'
    }
    const request = {
      method,
      headers,
      body: isJson ? JSON.stringify(payload) : payload,
    }
    const url = `${__APIHOST__}${endpoint}`
    const resp = onUploadProgress
      ? await sendWithUploadProgress(url, request, onUploadProgress)
      : await fetch(url, request)
    try {
      const readAsText =
        acceptTextResult &&
        (resp.status === 200 || resp.status === 201) &&
        resp.headers.get('Content-Type')?.startsWith('text/')
      resJson = readAsText ? await resp.text() : await resp.json()
    } catch (error) {
      resJson = {}
    }
    status = resp.status
    if (resp.status === 401) {
      if (requireFresh) {
        throw new Error(resJson.message)
      }
    }
    if (resp.status === 403) {
      throw new Error(
        resJson?.error?.message || resJson?.message || 'Not authorized'
      )
    }
    if (![200, 201, 202, 204].includes(resp.status)) {
      throw new Error(
        resJson?.error?.message ||
          resJson?.message ||
          resJson?.status ||
          resp.statusText ||
          `Error ${resp.status}`
      )
    }
    if (dbChanged) {
      fireEvent(window, 'db:changed')
    }
    if (resp.status === 202 && 'task' in resJson) {
      return resJson
    }
    return {
      data: resJson,
      total_count: resp.headers.get('X-Total-Count'),
      etag: resp.headers.get('ETag'),
    }
  } catch (error) {
    return {
      error: error.message,
      errorDetail: {method, endpoint, status, response: resJson},
    }
  }
}

async function fetchStatus(auth, taskId) {
  const res = await apiGet(auth, `/api/tasks/${taskId}`)
  return res.data
}

// Maximum consecutive fetch failures before polling is abandoned.
const MAX_CONSECUTIVE_FAILURES = 5

export async function updateTaskStatus(
  auth,
  taskId,
  statusCallback,
  pollInterval = 1000,
  maxPolls = Infinity,
  shouldContinue = () => true
) {
  const doneStates = ['FAILURE', 'REVOKED', 'SUCCESS']
  let i = 0
  let consecutiveFailures = 0
  let status = {}
  // Let callers stop polling when the owning UI task changes or disconnects.
  while (
    shouldContinue() &&
    !doneStates.includes(status?.state) &&
    i < maxPolls
  ) {
    // eslint-disable-next-line no-await-in-loop
    status = await fetchStatus(auth, taskId)
    if (!shouldContinue()) {
      break
    }
    // Guard: fetchStatus returns undefined when the API call fails (network
    // error, 404, etc.).  Count consecutive failures and abort after the limit
    // so a persistent error doesn't loop forever.
    if (!status) {
      consecutiveFailures += 1
      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        statusCallback({
          state: 'FAILURE',
          info: 'Polling failed: no response from server',
        })
        break
      }
      // eslint-disable-next-line no-await-in-loop
      await new Promise(resolve => setTimeout(resolve, pollInterval))
      i += 1
      // Reset to empty object so the while condition stays valid on re-entry.
      status = {}
      // eslint-disable-next-line no-continue
      continue
    }
    consecutiveFailures = 0
    statusCallback(status)
    if (!shouldContinue() || doneStates.includes(status.state)) {
      break
    }
    // wait for pollInterval ms before next tick
    // eslint-disable-next-line no-await-in-loop
    await new Promise(resolve => setTimeout(resolve, pollInterval))
    i += 1
  }
}
