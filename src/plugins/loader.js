/*
Loads plugins and calls their register(host)
*/

import {createHost, PLUGIN_API_VERSION} from './host.js'
import {isValidKey, registerPlugin, unregisterPlugin} from './registry.js'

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
  if (manifest.pluginApi !== PLUGIN_API_VERSION) {
    throw new Error(
      `${manifest.key} needs plugin API ${manifest.pluginApi}, this app has ${PLUGIN_API_VERSION}`
    )
  }
}

async function fetchManifest(url) {
  const response = await fetch(url, {cache: 'no-store'})
  if (!response.ok) {
    throw new Error(`Could not load the plugin manifest: ${url}`)
  }
  return response.json()
}

const importUrl = url => import(/* @vite-ignore */ url)

const defaultDeps = {fetchManifest, importModule: importUrl}

// Loads the manifest at `manifestUrl` and the module at `url`, then
// registers the plugin under its key. A plugin that fails to load or throws
// in register() leaves nothing registered and returns the error.
export async function loadPlugin({url, manifestUrl}, deps = defaultDeps) {
  let key = null
  try {
    const manifest = await deps.fetchManifest(manifestUrl)
    validateManifest(manifest)
    registerPlugin(manifest.key)
    key = manifest.key
    const module = await deps.importModule(url)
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
  return loadPlugin({url, manifestUrl}, deps)
}
