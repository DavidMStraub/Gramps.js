/*
Extension points that plugins register into. GrampsjsPages renders the
registered views and re-renders on `plugins:changed`.
*/

import {fireEvent} from '../util.js'

// A view's name is the last part of its route, /plugin/<name>
const VIEW_NAME_PATTERN = /^[a-z0-9][a-z0-9-]*$/

// Valid custom element names: lowercase, starting with a letter and
// containing a hyphen
const TAG_PATTERN = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/

const views = new Map()

export function registerView(pluginId, view) {
  const {name, tag} = view ?? {}
  if (!VIEW_NAME_PATTERN.test(name ?? '')) {
    throw new Error(`Invalid plugin view name: ${name}`)
  }
  if (!TAG_PATTERN.test(tag ?? '')) {
    throw new Error(`Invalid plugin view element name: ${tag}`)
  }
  if (views.has(name)) {
    throw new Error(`Plugin view "${name}" is already registered`)
  }
  views.set(name, {pluginId, name, tag})
  fireEvent(window, 'plugins:changed')
}

export function getViews() {
  return [...views.values()]
}

// Removes everything the plugin registered
export function unregisterPlugin(pluginId) {
  let changed = false
  views.forEach((view, name) => {
    if (view.pluginId === pluginId) {
      views.delete(name)
      changed = true
    }
  })
  if (changed) {
    fireEvent(window, 'plugins:changed')
  }
}
