/*
Installing plugins from mirrors, which owners do for the tree, and loading
them, which each user consents to for themselves.

An installed plugin is an entry in the tree config:
{mirror, id, sha, sha256, key, name, description, translations, version,
license}, where translations and license are optional. The hash, the manifest
fields and the licence are copied from the mirror's index.json at install, so
the Plugins tab can show a plugin before anything is fetched for it.
*/

import {TREE_CONFIG_PLUGINS, TREE_CONFIG_PLUGIN_MENU} from '../api.js'
import {treeConfigKey} from './pluginConfig.js'
import {isCompatibleApi} from './host.js'
import {isValidKey} from './registry.js'

export const DEFAULT_PLUGIN_MIRRORS = [
  {name: 'Gramps Web', url: 'https://plugins.grampsweb.org'},
]

export const CONSENT_STORAGE_KEY = 'grampsjs_plugin_consent'

// <owner>/<repo> as on GitHub: the owner is letters, digits and hyphens,
// and the repo cannot be . or .., so an ID is always two path segments
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]*\/(?!\.\.?$)[A-Za-z0-9_.-]+$/
const SHA_PATTERN = /^[0-9a-f]{40}$/
const SHA256_PATTERN = /^[0-9a-f]{64}$/
// shaped like an SPDX licence identifier, such as MIT or GPL-3.0; which
// licences a mirror accepts is up to the mirror
const LICENSE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9.+-]*$/

// language codes as in src/strings.js, such as de or pt_BR
const LANG_PATTERN = /^[a-z]{2,3}(_[A-Z]{2})?$/
const TRANSLATED_FIELDS = ['name', 'description']

const isText = value => typeof value === 'string' && value !== ''

export const normalizeUrl = url => `${url ?? ''}`.replace(/\/+$/, '')

// Plugins are on unless the frontend config sets pluginsEnabled to false
export function arePluginsEnabled(config) {
  return !!(config?.pluginsEnabled ?? true)
}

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

// The valid part of a plugin's `translations`, {<lang>: {name, description}}
// with each field optional; undefined if nothing is left
function parseTranslations(translations) {
  const parsed = Object.entries(translations ?? {})
    .filter(([lang]) => LANG_PATTERN.test(lang))
    .map(([lang, fields]) => [
      lang,
      Object.fromEntries(
        TRANSLATED_FIELDS.filter(field => isText(fields?.[field])).map(
          field => [field, fields[field]]
        )
      ),
    ])
    .filter(([, fields]) => Object.keys(fields).length > 0)
  return parsed.length > 0 ? Object.fromEntries(parsed) : undefined
}

// The `name` or `description` of a plugin, an index or tree config entry or
// a manifest, in the user's language. Falls back from e.g. de_AT to de, then
// to the untranslated text.
export function localized(plugin, field, lang) {
  const languages = [lang, `${lang ?? ''}`.split('_')[0]]
  return (
    languages.map(code => plugin.translations?.[code]?.[field]).find(isText) ??
    plugin[field]
  )
}

const RELEASE_LIMIT = 20

// The plugins a mirror's index.json offers, each at the newest version this
// app can load, with `releases`: the versions it can load, newest first,
// with their release notes
export function parseIndex(data, mirror) {
  const plugins = Array.isArray(data?.plugins) ? data.plugins : []
  return plugins
    .filter(
      plugin =>
        ID_PATTERN.test(plugin?.id ?? '') &&
        isValidKey(plugin.key) &&
        ['name', 'description'].every(
          field => typeof plugin[field] === 'string'
        )
    )
    .map(plugin => {
      const releases = (Array.isArray(plugin.versions) ? plugin.versions : [])
        .filter(
          version =>
            isValidEntry({id: plugin.id, ...version}) &&
            typeof version.version === 'string' &&
            isCompatibleApi(version.pluginApi) &&
            !version.withdrawn
        )
        .slice(0, RELEASE_LIMIT)
      if (releases.length === 0) {
        return null
      }
      const [newest] = releases
      const translations = parseTranslations(plugin.translations)
      return {
        mirror: normalizeUrl(mirror),
        id: plugin.id,
        sha: newest.sha,
        sha256: newest.sha256,
        key: plugin.key,
        name: plugin.name,
        description: plugin.description,
        ...(translations ? {translations} : {}),
        version: newest.version,
        ...(typeof plugin.license === 'string' &&
        LICENSE_PATTERN.test(plugin.license)
          ? {license: plugin.license}
          : {}),
        releases: releases.map(({version, sha, date, notes}) => ({
          version,
          sha,
          date: typeof date === 'string' ? date : '',
          notes: typeof notes === 'string' ? notes : '',
        })),
      }
    })
    .filter(plugin => plugin !== null)
}

// The releases of `plugin` newer than the version `installed` has, newest
// first; just the newest when the installed one is not among them
export function newerReleases(plugin, installed) {
  const releases = plugin?.releases ?? []
  const index = releases.findIndex(release => release.sha === installed?.sha)
  return index === -1 ? releases.slice(0, 1) : releases.slice(0, index)
}

export async function fetchIndex(mirror, fetchJson = defaultFetchJson) {
  return parseIndex(
    await fetchJson(`${normalizeUrl(mirror)}/index.json`),
    mirror
  )
}

// The releases a mirror's withdrawn.json lists, [{id, version, reason,
// sha256}], without a version for every release of a plugin
export function parseWithdrawn(data) {
  const withdrawn = Array.isArray(data?.withdrawn) ? data.withdrawn : []
  return withdrawn
    .filter(
      item =>
        ID_PATTERN.test(item?.id ?? '') &&
        typeof item.reason === 'string' &&
        Array.isArray(item.sha256)
    )
    .map(({id, version, reason, sha256}) => ({
      id,
      ...(typeof version === 'string' ? {version} : {}),
      reason,
      sha256: sha256.filter(hash => SHA256_PATTERN.test(`${hash}`)),
    }))
}

// The withdrawal that applies to an installed plugin, if any
export function findWithdrawal(entry, withdrawn) {
  return withdrawn.find(
    item =>
      item.id === entry?.id &&
      (item.version === undefined || item.sha256.includes(entry.sha256))
  )
}

// A mirror without withdrawn.json, or one that cannot be reached, withdraws
// nothing: the hash check still applies
export async function fetchWithdrawn(mirror, fetchJson = defaultFetchJson) {
  try {
    return parseWithdrawn(
      await fetchJson(`${normalizeUrl(mirror)}/withdrawn.json`)
    )
  } catch {
    return []
  }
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
export function installPatch(treeConfig, available) {
  const {
    mirror,
    id,
    sha,
    sha256,
    key,
    name,
    description,
    translations,
    version,
    license,
  } = available
  const plugin = {
    mirror,
    id,
    sha,
    sha256,
    key,
    name,
    description,
    ...(translations ? {translations} : {}),
    version,
    ...(license ? {license} : {}),
  }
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

// The tree config change that removes the plugin, its menu entries and its
// configuration; undefined values are not saved
export function removePatch(treeConfig, id) {
  const installed = getInstalled(treeConfig)
  const removed = installed.find(entry => entry.id === id)
  const menu = treeConfig?.[TREE_CONFIG_PLUGIN_MENU]
  return {
    [TREE_CONFIG_PLUGINS]: installed.filter(entry => entry.id !== id),
    [TREE_CONFIG_PLUGIN_MENU]: Array.isArray(menu)
      ? menu.filter(viewId => !viewId.startsWith(`${removed?.key}/`))
      : [],
    ...(removed ? {[treeConfigKey(removed.key)]: undefined} : {}),
  }
}

// Consent is kept per browser, by tree and user: {<id>: <sha256>}. It holds
// for the plugin file with that hash only, so it does not carry over to
// another version or build.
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
  return !!entry?.sha256 && consent?.[entry.id] === entry.sha256
}

// `sha256` null withdraws consent
export function setConsent(treeId, userId, id, sha256) {
  const all = readConsent()
  const own = {...(all[scope(treeId, userId)] ?? {})}
  if (sha256) {
    own[id] = sha256
  } else {
    delete own[id]
  }
  all[scope(treeId, userId)] = own
  localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(all))
}
