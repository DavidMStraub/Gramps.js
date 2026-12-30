/*
The configuration a plugin keeps: one object per tree, in the tree config,
and one per user, in the browser
*/

import {getTreeConfig, getTreeId} from '../api.js'
import {fireEvent} from '../util.js'

export const USER_CONFIG_STORAGE_KEY = 'grampsjs_plugin_config'

// The key of a plugin's object in the tree config
export const treeConfigKey = key => `plugin.${key}`

const isObject = value =>
  !!value && typeof value === 'object' && !Array.isArray(value)

const notAnObject = {error: 'The plugin configuration must be an object'}

// The app state, which holds the user and the way to save the tree config
let app = null

// Called by the app before it loads plugins
export function connectPluginConfig(appState) {
  app = appState
}

export function getPluginTreeConfig(key) {
  const config = getTreeConfig()[treeConfigKey(key)]
  return isObject(config) ? config : {}
}

export async function setPluginTreeConfig(key, config) {
  if (!isObject(config)) {
    return notAnObject
  }
  const result = await app.updateTreeConfig({[treeConfigKey(key)]: config})
  return 'error' in result
    ? {error: result.error}
    : {data: getPluginTreeConfig(key)}
}

// {<tree>/<user>: {<plugin key>: <config>}}
function readUserConfigs() {
  try {
    return JSON.parse(localStorage.getItem(USER_CONFIG_STORAGE_KEY)) ?? {}
  } catch {
    return {}
  }
}

const userScope = () => `${getTreeId()}/${app?.auth?.claims?.sub}`

export function getPluginUserConfig(key) {
  const config = readUserConfigs()[userScope()]?.[key]
  return isObject(config) ? config : {}
}

export async function setPluginUserConfig(key, config) {
  if (!isObject(config)) {
    return notAnObject
  }
  const all = readUserConfigs()
  const scope = userScope()
  try {
    localStorage.setItem(
      USER_CONFIG_STORAGE_KEY,
      JSON.stringify({...all, [scope]: {...all[scope], [key]: config}})
    )
  } catch (error) {
    // e.g. storage full
    return {error: error.message}
  }
  // gives the elements a new appState
  fireEvent(window, 'settings:changed')
  return {data: getPluginUserConfig(key)}
}

// Drops what the plugin kept in this browser, for every user of this tree
export function removePluginUserConfigs(key) {
  const treePrefix = `${getTreeId()}/`
  const all = readUserConfigs()
  Object.keys(all)
    .filter(scope => scope.startsWith(treePrefix))
    .forEach(scope => delete all[scope][key])
  try {
    localStorage.setItem(USER_CONFIG_STORAGE_KEY, JSON.stringify(all))
  } catch {
    // ignore
  }
}
