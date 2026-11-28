/*
Installing plugins from mirrors, which owners do for the tree, and loading
them, which each user consents to for themselves.

An installed plugin is an entry in the tree config:
{mirror, id, sha, sha256, key, name, description, version}. The hash and
the manifest fields are copied from the mirror's index.json at install, so
the Plugins tab can show a plugin before anything is fetched for it.
*/

import {TREE_CONFIG_PLUGINS, TREE_CONFIG_PLUGIN_MENU} from '../api.js'
import {isCompatibleApi} from './host.js'
import {isValidKey} from './registry.js'

export const DEFAULT_PLUGIN_MIRRORS = [
  {name: 'Gramps Web', url: 'https://plugins.grampsweb.org'},
]

const CONSENT_STORAGE_KEY = 'grampsjs_plugin_consent'

// <owner>/<repo> as on GitHub: the owner is letters, digits and hyphens,
// and the repo cannot be . or .., so an ID is always two path segments
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]*\/(?!\.\.?$)[A-Za-z0-9_.-]+$/
const SHA_PATTERN = /^[0-9a-f]{40}$/
const SHA256_PATTERN = /^[0-9a-f]{64}$/

export const normalizeUrl = url => `${url ?? ''}`.replace(/\/+$/, '')

export function getMirrors(config) {
  return Array.isArray(config?.pluginMirrors)
    ? config.pluginMirrors
    : DEFAULT_PLUGIN_MIRRORS
}

export function isTrustedMirror(url, mirrors) {
  return (
    !!url &&
    mirrors.some(mirror => normalizeUrl(mirror.url) === normalizeUrl(url))
  )
}

export function mirrorName(url, mirrors) {
  return (
    mirrors.find(mirror => normalizeUrl(mirror.url) === normalizeUrl(url))
      ?.name ?? normalizeUrl(url)
  )
}

export function isValidEntry(entry) {
  return (
    ID_PATTERN.test(entry?.id ?? '') &&
    SHA_PATTERN.test(entry?.sha ?? '') &&
    SHA256_PATTERN.test(entry?.sha256 ?? '')
  )
}

// The tree's installed plugins
export function getInstalled(treeConfig) {
  const entries = treeConfig?.[TREE_CONFIG_PLUGINS]
  return Array.isArray(entries) ? entries.filter(isValidEntry) : []
}

// The plugins a mirror's index.json offers that this app can load
export function parseIndex(data, mirror) {
  const plugins = Array.isArray(data?.plugins) ? data.plugins : []
  return plugins
    .filter(
      plugin =>
        isValidEntry(plugin) &&
        isValidKey(plugin.key) &&
        isCompatibleApi(plugin.pluginApi) &&
        ['name', 'description', 'version'].every(
          field => typeof plugin[field] === 'string'
        )
    )
    .map(({id, sha, sha256, key, name, description, version}) => ({
      mirror: normalizeUrl(mirror),
      id,
      sha,
      sha256,
      key,
      name,
      description,
      version,
    }))
}

export async function fetchIndex(mirror, fetchJson = defaultFetchJson) {
  return parseIndex(
    await fetchJson(`${normalizeUrl(mirror)}/index.json`),
    mirror
  )
}

async function defaultFetchJson(url) {
  const response = await fetch(url, {cache: 'no-store'})
  if (!response.ok) {
    throw new Error(`Could not load ${url} (${response.status})`)
  }
  return response.json()
}

// The tree config change that installs `plugin`, or replaces the installed
// version of it. Throws if another installed plugin has its key.
export function installPatch(treeConfig, plugin) {
  const installed = getInstalled(treeConfig)
  const conflict = installed.find(
    entry => entry.key === plugin.key && entry.id !== plugin.id
  )
  if (conflict) {
    throw new Error(`The key "${plugin.key}" is already used by ${conflict.id}`)
  }
  const index = installed.findIndex(entry => entry.id === plugin.id)
  const entries =
    index === -1
      ? [...installed, plugin]
      : installed.map((entry, i) => (i === index ? plugin : entry))
  return {[TREE_CONFIG_PLUGINS]: entries}
}

// The tree config change that removes the plugin and its menu entries
export function removePatch(treeConfig, id) {
  const installed = getInstalled(treeConfig)
  const removed = installed.find(entry => entry.id === id)
  const menu = treeConfig?.[TREE_CONFIG_PLUGIN_MENU]
  return {
    [TREE_CONFIG_PLUGINS]: installed.filter(entry => entry.id !== id),
    [TREE_CONFIG_PLUGIN_MENU]: Array.isArray(menu)
      ? menu.filter(viewId => !viewId.startsWith(`${removed?.key}/`))
      : [],
  }
}

// Consent is kept per browser, by tree and user: {<id>: <sha>}. Consent to
// one version does not carry over to another.
function readConsent() {
  try {
    return JSON.parse(localStorage.getItem(CONSENT_STORAGE_KEY)) ?? {}
  } catch {
    return {}
  }
}

const scope = (treeId, userId) => `${treeId}/${userId}`

export function getConsent(treeId, userId) {
  return readConsent()[scope(treeId, userId)] ?? {}
}

export function hasConsent(entry, consent) {
  return !!entry?.sha && consent?.[entry.id] === entry.sha
}

// `sha` null withdraws consent
export function setConsent(treeId, userId, id, sha) {
  const all = readConsent()
  const own = {...(all[scope(treeId, userId)] ?? {})}
  if (sha) {
    own[id] = sha
  } else {
    delete own[id]
  }
  all[scope(treeId, userId)] = own
  localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(all))
}
