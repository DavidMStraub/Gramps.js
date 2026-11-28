/*
Loads plugins and calls their register(host)
*/

import {createHost} from './host.js'
import {unregisterPlugin} from './registry.js'

export const DEV_PLUGIN_ID = 'dev'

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

const importUrl = url => import(/* @vite-ignore */ url)

// Imports the plugin module and registers it. A plugin that fails to load
// or throws in register() leaves nothing registered and returns the error.
export async function loadPlugin(id, url, importModule = importUrl) {
  try {
    const module = await importModule(url)
    if (typeof module?.register !== 'function') {
      throw new Error('The plugin does not export register()')
    }
    await module.register(createHost(id))
    return {error: null}
  } catch (error) {
    unregisterPlugin(id)
    return {error}
  }
}

// Developer mode: loads the plugin at `pluginDevUrl` from the frontend
// config, without a hash check. Only local URLs are accepted.
export async function loadDevPlugin(
  config = window.grampsjsConfig,
  importModule = importUrl
) {
  const url = config?.pluginDevUrl
  if (!url) {
    return null
  }
  if (!isLocalUrl(url)) {
    return {error: new Error(`Not a local plugin URL: ${url}`)}
  }
  return loadPlugin(DEV_PLUGIN_ID, url, importModule)
}
