/*
Extension points that plugins register into. GrampsjsPages renders the
registered views and re-renders on `plugins:changed`.

A plugin is registered under the `key` from its manifest. Its views are
routed at /plugin/<key>/<view> and its element names start with `<key>-`.
*/

import {fireEvent} from '../util.js'

// Lowercase words joined by single hyphens, usable as an element name prefix
const KEY_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/
const KEY_MAX_LENGTH = 32

// Element name prefixes of the host and its libraries
export const RESERVED_KEYS = ['grampsjs', 'md', 'mwc', 'wa']

const VIEW_NAME_PATTERN = /^[a-z0-9][a-z0-9-]*$/

// Valid custom element names: lowercase, starting with a letter and
// containing a hyphen
const TAG_PATTERN = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/

const plugins = new Set()
const views = new Map()

export function isValidKey(key) {
  return (
    typeof key === 'string' &&
    key.length <= KEY_MAX_LENGTH &&
    KEY_PATTERN.test(key) &&
    !RESERVED_KEYS.includes(key)
  )
}

export function registerPlugin(key) {
  if (!isValidKey(key)) {
    throw new Error(`Invalid plugin key: ${key}`)
  }
  if (plugins.has(key)) {
    throw new Error(`A plugin with the key "${key}" is already loaded`)
  }
  plugins.add(key)
}

export function registerView(key, view) {
  if (!plugins.has(key)) {
    throw new Error(`Unknown plugin: ${key}`)
  }
  const {name, tag} = view ?? {}
  if (!VIEW_NAME_PATTERN.test(name ?? '')) {
    throw new Error(`Invalid plugin view name: ${name}`)
  }
  if (!TAG_PATTERN.test(tag ?? '') || !tag.startsWith(`${key}-`)) {
    throw new Error(`Plugin view element name must start with "${key}-"`)
  }
  const id = `${key}/${name}`
  if (views.has(id)) {
    throw new Error(`Plugin view "${id}" is already registered`)
  }
  views.set(id, {key, name, tag})
  fireEvent(window, 'plugins:changed')
}

export function getViews() {
  return [...views.values()]
}

// Removes the plugin and everything it registered
export function unregisterPlugin(key) {
  plugins.delete(key)
  let changed = false
  views.forEach((view, id) => {
    if (view.key === key) {
      views.delete(id)
      changed = true
    }
  })
  if (changed) {
    fireEvent(window, 'plugins:changed')
  }
}
