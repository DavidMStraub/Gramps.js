/*
Loads plugins and calls their register(host)
*/

import {createHost, isCompatibleApi, PLUGIN_API_VERSION} from './host.js'
import {isValidKey, registerPlugin, unregisterPlugin} from './registry.js'
import {
  arePluginsEnabled,
  fetchWithdrawn,
  findWithdrawal,
  getInstalled,
  getMirrors,
  hasConsent,
  isTrustedMirror,
  isValidEntry,
  normalizeUrl,
} from './install.js'

const LOCAL_HOSTNAMES = ['localhost', '127.0.0.1', '[::1]']

export function isLocalUrl(url) {
  try {
    const {protocol, hostname} = new URL(url)
    return (
      ['http:', 'https:'].includes(protocol) &&
      LOCAL_HOSTNAMES.includes(hostname)
    )
  } catch {
    return false
  }
}

// Throws if the manifest lacks a field or targets another plugin API version
export function validateManifest(manifest) {
  if (!isValidKey(manifest?.key)) {
    throw new Error(`Invalid plugin key: ${manifest?.key}`)
  }
  ;['name', 'description', 'version'].forEach(field => {
    if (typeof manifest[field] !== 'string' || !manifest[field]) {
      throw new Error(`The plugin manifest has no ${field}`)
    }
  })
  if (!isCompatibleApi(manifest.pluginApi)) {
    throw new Error(
      `${manifest.key} needs plugin API ${manifest.pluginApi}, this app has ${PLUGIN_API_VERSION}`
    )
  }
}

export async function sha256Hex(bytes) {
  const digest = await window.crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)]
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('')
}

async function fetchChecked(url) {
  const response = await fetch(url, {cache: 'no-store'})
  if (!response.ok) {
    throw new Error(`Could not load ${url} (${response.status})`)
  }
  return response
}

const importUrl = url => import(/* @vite-ignore */ url)

// The module's code is imported from a blob URL, so what runs is exactly
// the bytes that were checked
async function importBytes(bytes) {
  const blobUrl = URL.createObjectURL(
    new Blob([bytes], {type: 'text/javascript'})
  )
  try {
    return await importUrl(blobUrl)
  } finally {
    URL.revokeObjectURL(blobUrl)
  }
}

const PLUGIN_CACHE = 'gramps-plugins-v1'

const openCache = async cacheStorage => {
  try {
    return (await cacheStorage?.open(PLUGIN_CACHE)) ?? null
  } catch {
    return null
  }
}

// A published file of a plugin version never changes, so the first copy
// fetched is kept and used from then on, also offline. Without the Cache
// API, as outside secure contexts, it is fetched every time.
export async function fetchPublished(
  url,
  {cacheStorage = globalThis.caches, fetchFn = target => fetch(target)} = {}
) {
  const cache = await openCache(cacheStorage)
  const cached = await cache?.match(url)
  if (cached) {
    return cached
  }
  const response = await fetchFn(url)
  if (!response.ok) {
    throw new Error(`Could not load ${url} (${response.status})`)
  }
  try {
    await cache?.put(url, response.clone())
  } catch {
    // e.g. storage full; the plugin still loads
  }
  return response
}

// Drops the kept copies, so that the next load fetches them again
export async function evictPublished(
  urls,
  {cacheStorage = globalThis.caches} = {}
) {
  const cache = await openCache(cacheStorage)
  await Promise.all(urls.map(url => cache?.delete(url)))
}

// Developer mode fetches the current files
const devDeps = {
  fetchManifest: async url => (await fetchChecked(url)).json(),
  importModule: importUrl,
}

// A mirror's withdrawals, fetched once per page
const withdrawnByMirror = new Map()

export function getWithdrawn(mirror) {
  const url = normalizeUrl(mirror)
  if (!withdrawnByMirror.has(url)) {
    withdrawnByMirror.set(url, fetchWithdrawn(url))
  }
  return withdrawnByMirror.get(url)
}

// Mirrors serve published versions, which are kept
const mirrorDeps = {
  fetchManifest: async url => (await fetchPublished(url)).json(),
  fetchBytes: async url => (await fetchPublished(url)).arrayBuffer(),
  importBytes,
  evict: evictPublished,
  getWithdrawn,
}

// Loads and checks the manifest, registers the plugin under its key, then
// loads the module with `loadModule()` and calls its register(). A plugin
// that fails leaves nothing registered and returns the error.
async function loadPlugin(manifestUrl, loadModule, deps, expectedKey = null) {
  let key = null
  try {
    const manifest = await deps.fetchManifest(manifestUrl)
    validateManifest(manifest)
    if (expectedKey !== null && manifest.key !== expectedKey) {
      throw new Error(
        `The plugin's key is "${manifest.key}", installed as "${expectedKey}"`
      )
    }
    registerPlugin(manifest.key, manifest)
    key = manifest.key
    const module = await loadModule()
    if (typeof module?.register !== 'function') {
      throw new Error('The plugin does not export register()')
    }
    await module.register(createHost(key))
    return {key, error: null}
  } catch (error) {
    if (key !== null) {
      unregisterPlugin(key)
    }
    return {key, error}
  }
}

// Loads an installed plugin, `{mirror, id, sha, sha256, key}`, from
// <mirror>/<id>/<sha>/. The code must match the sha256 taken at install,
// and the manifest the key. After a failure the kept copies of its files
// are dropped, so a bad copy is not used again.
export async function loadMirrorPlugin(entry, deps = mirrorDeps) {
  if (!isValidEntry(entry)) {
    return {key: null, error: new Error(`Invalid plugin entry: ${entry?.id}`)}
  }
  const {mirror, id, sha, sha256} = entry
  const base = `${normalizeUrl(mirror)}/${id}/${sha}/`
  const manifestUrl = `${base}manifest.json`
  const codeUrl = `${base}plugin.js`
  const result = await loadPlugin(
    manifestUrl,
    async () => {
      const bytes = await deps.fetchBytes(codeUrl)
      if ((await sha256Hex(bytes)) !== sha256) {
        throw new Error(`${id}: the code does not match its hash`)
      }
      return deps.importBytes(bytes)
    },
    deps,
    entry.key ?? null
  )
  if (result.error) {
    await deps.evict?.([manifestUrl, codeUrl])
  }
  return result
}

// The installed plugins this page tried to load, and whether it tried a
// plugin in developer mode. Their code may run until the page loads again,
// even when loading failed.
const triedEntries = []
let devTried = false

export function getTriedPlugins() {
  return [...triedEntries]
}

export function pluginCodeMayRun() {
  return devTried || triedEntries.length > 0
}

// Whether a plugin this page tried is still installed in the same version
// and consented to
export function isStillAllowed(entry, treeConfig, consent) {
  return (
    hasConsent(entry, consent) &&
    getInstalled(treeConfig).some(
      installed =>
        installed.id === entry.id && installed.sha256 === entry.sha256
    )
  )
}

// Loads an installed plugin if its mirror is trusted and has not withdrawn
// it
export async function loadInstalledPlugin(
  entry,
  config = window.grampsjsConfig,
  deps = mirrorDeps
) {
  if (!isTrustedMirror(entry?.mirror, getMirrors(config))) {
    return {
      key: null,
      error: new Error(`${entry?.id}: not from a trusted mirror`),
    }
  }
  const withdrawal = findWithdrawal(
    entry,
    (await deps.getWithdrawn?.(entry.mirror)) ?? []
  )
  if (withdrawal) {
    return {
      key: null,
      error: new Error(
        `${entry.name ?? entry.id} ${entry.version ?? ''} was withdrawn: ${
          withdrawal.reason
        }`
      ),
    }
  }
  triedEntries.push(entry)
  return loadMirrorPlugin(entry, deps)
}

// Whether this session may load the tree's plugins: the frontend config
// does not turn them off, and the user's role is not above owner
export function canLoadPlugins(permissions, config = window.grampsjsConfig) {
  return arePluginsEnabled(config) && !permissions?.canViewOtherTree
}

// Loads the installed plugins the user consented to, `consent` being
// {<id>: <sha256>}, from trusted mirrors only. Returns one result per plugin
// it tried to load.
export async function loadTreePlugins(
  {treeConfig, permissions, consent, config = window.grampsjsConfig},
  deps = mirrorDeps
) {
  if (!canLoadPlugins(permissions, config)) {
    return []
  }
  const entries = getInstalled(treeConfig).filter(entry =>
    hasConsent(entry, consent)
  )
  const results = []
  // one at a time, so a key conflict always rejects the later entry
  for (const entry of entries) {
    // eslint-disable-next-line no-await-in-loop
    results.push(await loadInstalledPlugin(entry, config, deps))
  }
  return results
}

// Developer mode: loads the plugin at `pluginDevUrl` from the frontend
// config, with the manifest.json next to it, without a hash check. Only
// local URLs are accepted.
export async function loadDevPlugin(
  config = window.grampsjsConfig,
  deps = devDeps
) {
  const url = config?.pluginDevUrl
  if (!url) {
    return null
  }
  if (!isLocalUrl(url)) {
    return {key: null, error: new Error(`Not a local plugin URL: ${url}`)}
  }
  devTried = true
  const manifestUrl = new URL('manifest.json', url).href
  return loadPlugin(manifestUrl, () => deps.importModule(url), deps)
}
