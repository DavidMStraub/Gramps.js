/*
Loads plugins and calls their register(host)
*/

import {TREE_CONFIG_PLUGINS} from '../api.js'
import {createHost, PLUGIN_API_VERSION} from './host.js'
import {isValidKey, registerPlugin, unregisterPlugin} from './registry.js'

export const DEFAULT_PLUGIN_MIRRORS = [
  {name: 'Gramps Web', url: 'https://plugins.grampsweb.org'},
]

const LOCAL_HOSTNAMES = ['localhost', '127.0.0.1', '[::1]']

const ID_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const SHA_PATTERN = /^[0-9a-f]{40}$/
const SHA256_PATTERN = /^[0-9a-f]{64}$/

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

const normalizeUrl = url => `${url ?? ''}`.replace(/\/+$/, '')

export function isTrustedMirror(url, mirrors) {
  return (
    !!url &&
    mirrors.some(mirror => normalizeUrl(mirror.url) === normalizeUrl(url))
  )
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
  if (manifest.pluginApi !== PLUGIN_API_VERSION) {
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

const defaultDeps = {
  fetchManifest: async url => (await fetchChecked(url)).json(),
  fetchBytes: async url => (await fetchChecked(url)).arrayBuffer(),
  importModule: importUrl,
  importBytes,
}

// Loads and checks the manifest, registers the plugin under its key, then
// loads the module with `loadModule()` and calls its register(). A plugin
// that fails leaves nothing registered and returns the error.
async function loadPlugin(manifestUrl, loadModule, deps) {
  let key = null
  try {
    const manifest = await deps.fetchManifest(manifestUrl)
    validateManifest(manifest)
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

// Loads a plugin the tree allows, `{mirror, id, sha, sha256}`, from
// <mirror>/<id>/<sha>/. The code must match the sha256 taken at install.
export async function loadMirrorPlugin(entry, deps = defaultDeps) {
  const {mirror, id, sha, sha256} = entry ?? {}
  if (
    !ID_PATTERN.test(id ?? '') ||
    !SHA_PATTERN.test(sha ?? '') ||
    !SHA256_PATTERN.test(sha256 ?? '')
  ) {
    return {key: null, error: new Error(`Invalid plugin entry: ${id}`)}
  }
  const base = `${normalizeUrl(mirror)}/${id}/${sha}/`
  return loadPlugin(
    `${base}manifest.json`,
    async () => {
      const bytes = await deps.fetchBytes(`${base}plugin.js`)
      if ((await sha256Hex(bytes)) !== sha256) {
        throw new Error(`${id}: the code does not match its hash`)
      }
      return deps.importBytes(bytes)
    },
    deps
  )
}

// Loads the plugins the tree config lists. Nothing is loaded unless the
// frontend config enables plugins, nor for roles above owner, and only from
// trusted mirrors. Returns one result per entry.
export async function loadTreePlugins(
  {treeConfig, permissions, config = window.grampsjsConfig},
  deps = defaultDeps
) {
  if (!config?.pluginsEnabled || permissions?.canViewOtherTree) {
    return []
  }
  const mirrors = config.pluginMirrors ?? DEFAULT_PLUGIN_MIRRORS
  const entries = treeConfig?.[TREE_CONFIG_PLUGINS]
  if (!Array.isArray(entries)) {
    return []
  }
  const results = []
  for (const entry of entries) {
    if (!isTrustedMirror(entry?.mirror, mirrors)) {
      results.push({
        key: null,
        error: new Error(`${entry?.id}: not from a trusted mirror`),
      })
    } else {
      // one at a time, so a key conflict always rejects the later entry
      // eslint-disable-next-line no-await-in-loop
      results.push(await loadMirrorPlugin(entry, deps))
    }
  }
  return results
}

// Developer mode: loads the plugin at `pluginDevUrl` from the frontend
// config, with the manifest.json next to it, without a hash check. Only
// local URLs are accepted.
export async function loadDevPlugin(
  config = window.grampsjsConfig,
  deps = defaultDeps
) {
  const url = config?.pluginDevUrl
  if (!url) {
    return null
  }
  if (!isLocalUrl(url)) {
    return {key: null, error: new Error(`Not a local plugin URL: ${url}`)}
  }
  const manifestUrl = new URL('manifest.json', url).href
  return loadPlugin(manifestUrl, () => deps.importModule(url), deps)
}
