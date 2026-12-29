/*
Extension points that plugins register into. The app re-renders what it
shows from here on `plugins:changed`.

A plugin is registered under the `key` from its manifest. Its views are
routed at /plugin/<key>/<view>, its charts at /tree/<key>.<chart>, and its
element names start with `<key>-`.
*/

import {fireEvent} from '../util.js'
import {chartId, checkChart} from './charts.js'
import {checkObjectSection, SECTION_OBJECT_TYPES} from './objectSections.js'

// Lowercase words joined by single hyphens, usable as an element name prefix
const KEY_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/
const KEY_MAX_LENGTH = 32

// Element name prefixes of the host and its libraries
export const RESERVED_KEYS = ['grampsjs', 'md', 'mwc', 'wa']

const NAME_PATTERN = /^[a-z0-9][a-z0-9-]*$/

// Valid custom element names: lowercase, starting with a letter and
// containing a hyphen
const TAG_PATTERN = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/

const plugins = new Map()
const views = new Map()
const cards = new Map()
const charts = new Map()
const objectSections = new Map()

// Whether the app is done loading plugins, so that no more are coming
let settled = false

const changed = () => fireEvent(window, 'plugins:changed')

export function isValidKey(key) {
  return (
    typeof key === 'string' &&
    key.length <= KEY_MAX_LENGTH &&
    KEY_PATTERN.test(key) &&
    !RESERVED_KEYS.includes(key)
  )
}

export function registerPlugin(key, manifest = {}) {
  if (!isValidKey(key)) {
    throw new Error(`Invalid plugin key: ${key}`)
  }
  if (plugins.has(key)) {
    throw new Error(`A plugin with the key "${key}" is already loaded`)
  }
  plugins.set(key, {key, manifest, translations: {}})
  changed()
}

// The loaded plugins, each with its key and manifest
export function getPlugins() {
  return [...plugins.values()].map(({key, manifest}) => ({key, manifest}))
}

function getPlugin(key) {
  const plugin = plugins.get(key)
  if (!plugin) {
    throw new Error(`Unknown plugin: ${key}`)
  }
  return plugin
}

// `translations` is {<lang>: {<string>: <translation>}}
export function setTranslations(key, translations) {
  getPlugin(key).translations = translations ?? {}
  changed()
}

// Translates a string of the plugin, falling back to the app's strings. Without
// a key, it is one of the app.
export function translate(key, s, i18n = {}) {
  const own = plugins.get(key)?.translations?.[i18n.lang] ?? {}
  const t = own[s] ?? i18n.strings?.[s] ?? s
  return t.replace('_', '')
}

function checkElement(key, {name, tag} = {}) {
  if (!NAME_PATTERN.test(name ?? '')) {
    throw new Error(`Invalid name: ${name}`)
  }
  if (!TAG_PATTERN.test(tag ?? '') || !tag.startsWith(`${key}-`)) {
    throw new Error(`Element names must start with "${key}-"`)
  }
}

// `title` labels the view in menus; `icon` is an SVG path, e.g. from @mdi/js
export function registerView(key, view) {
  getPlugin(key)
  checkElement(key, view)
  const {name, tag, title, icon = ''} = view
  if (typeof title !== 'string' || !title) {
    throw new Error(`The view "${name}" has no title`)
  }
  if (typeof icon !== 'string') {
    throw new Error(`The icon of the view "${name}" is not an SVG path`)
  }
  const id = `${key}/${name}`
  if (views.has(id)) {
    throw new Error(`Plugin view "${id}" is already registered`)
  }
  views.set(id, {id, key, name, tag, title, icon})
  changed()
}

export function getViews() {
  return [...views.values()]
}

// Dashboard cards are shown at the end of the dashboard
export function registerCard(key, card) {
  getPlugin(key)
  checkElement(key, card)
  const id = `${key}/${card.name}`
  if (cards.has(id)) {
    throw new Error(`Plugin card "${id}" is already registered`)
  }
  cards.set(id, {id, key, name: card.name, tag: card.tag})
  changed()
}

export function getCards() {
  return [...cards.values()]
}

// Charts are tabs of the tree view, after the built-in ones
export function registerChart(key, chart) {
  getPlugin(key)
  checkElement(key, chart)
  checkChart(chart)
  const {name, tag, title, icon = '', request, settings = []} = chart
  const id = chartId(key, name)
  if (charts.has(id)) {
    throw new Error(`Plugin chart "${id}" is already registered`)
  }
  const connection = Boolean(chart.connection)
  charts.set(id, {
    id,
    key,
    name,
    tag,
    title,
    icon,
    request,
    settings,
    connection,
  })
  changed()
}

export function getCharts() {
  return [...charts.values()]
}

export function getChart(id) {
  return charts.get(id)
}

// Sections are shown on the pages of the given types of objects
export function registerObjectSection(key, section) {
  getPlugin(key)
  checkElement(key, section)
  checkObjectSection(section)
  const {name, tag, title, condition = () => true} = section
  const id = `${key}.${name}`
  if (objectSections.has(id)) {
    throw new Error(`Plugin section "${id}" is already registered`)
  }
  objectSections.set(id, {
    id,
    key,
    name,
    tag,
    title,
    condition,
    objectTypes: section.objectTypes ?? SECTION_OBJECT_TYPES,
    initiallyHidden: Boolean(section.initiallyHidden),
  })
  changed()
}

export function getObjectSections(objectType) {
  return [...objectSections.values()].filter(({objectTypes}) =>
    objectTypes.includes(objectType)
  )
}

export function setPluginsSettled(value = true) {
  settled = value
  changed()
}

export function arePluginsSettled() {
  return settled
}

// Removes the plugin and everything it registered
export function unregisterPlugin(key) {
  if (!plugins.has(key)) {
    return
  }
  plugins.delete(key)
  ;[views, cards, charts, objectSections].forEach(registry =>
    registry.forEach((item, id) => {
      if (item.key === key) {
        registry.delete(id)
      }
    })
  )
  changed()
}
