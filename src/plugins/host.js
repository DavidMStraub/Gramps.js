/*
The `host` object handed to a plugin's register(host)
*/

import '@material/web/button/filled-button.js'
import '@material/web/button/outlined-button.js'
import '@material/web/button/text-button.js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/list/list.js'
import '@material/web/list/list-item.js'
import '@material/web/dialog/dialog.js'
import '@material/web/progress/circular-progress.js'
import '@material/web/textfield/filled-text-field.js'
import '@material/web/select/filled-select.js'
import '@material/web/select/select-option.js'
import '@material/web/checkbox/checkbox.js'
import '../components/GrampsjsIcon.js'
import '../components/GrampsjsImg.js'

import {getThumbnailUrlCropped} from '../api.js'
import {
  getPluginTreeConfig,
  getPluginUserConfig,
  setPluginTreeConfig,
  setPluginUserConfig,
} from './pluginConfig.js'
import {pickObject} from './objectPicker.js'
import {
  registerCard,
  registerChart,
  registerObjectSection,
  registerView,
  setTranslations,
} from './registry.js'

// <major>.<minor>. A minor version only adds to the API, so a plugin written
// for 1.2 also loads with 1.3; a new major version breaks plugins.
export const PLUGIN_API_VERSION = '1.1'

const API_VERSION_PATTERN = /^(\d+)\.(\d+)$/

// Whether a plugin written for `version` loads with `appVersion`
export function isCompatibleApi(version, appVersion = PLUGIN_API_VERSION) {
  const plugin = API_VERSION_PATTERN.exec(
    typeof version === 'string' ? version : ''
  )
  const app = API_VERSION_PATTERN.exec(appVersion)
  return (
    !!plugin &&
    Number(plugin[1]) === Number(app[1]) &&
    Number(plugin[2]) <= Number(app[2])
  )
}

// Host elements plugins may use by tag once host.ready() has resolved
export const PLUGIN_ELEMENTS = [
  'md-filled-button',
  'md-outlined-button',
  'md-text-button',
  'md-icon-button',
  'md-list',
  'md-list-item',
  'md-dialog',
  'md-circular-progress',
  'grampsjs-icon',
  // since 1.1
  'grampsjs-img',
  'md-filled-text-field',
  'md-filled-select',
  'md-select-option',
  'md-checkbox',
]

// The URL of a thumbnail, of the whole file without a valid `rect`. It
// carries the user's access token.
const thumbnailUrl = ({handle, size, rect, square = false, checksum = null}) =>
  getThumbnailUrlCropped(handle, rect, size, square, checksum)

// `key` is the plugin's key from its manifest
export function createHost(key) {
  return Object.freeze({
    apiVersion: PLUGIN_API_VERSION,
    registerView: view => registerView(key, view),
    registerCard: card => registerCard(key, card),
    // since 1.1
    registerChart: chart => registerChart(key, chart),
    // since 1.1
    registerObjectSection: section => registerObjectSection(key, section),
    // {<lang>: {<string>: <translation>}}, used for the titles of
    // the plugin's views, charts and sections and for chart settings
    registerTranslations: translations => setTranslations(key, translations),
    // since 1.1: the plugin's configuration for the tree, which owners write
    getTreeConfig: () => getPluginTreeConfig(key),
    setTreeConfig: config => setPluginTreeConfig(key, config),
    // since 1.1: its configuration for the user, kept in the browser
    getUserConfig: () => getPluginUserConfig(key),
    setUserConfig: config => setPluginUserConfig(key, config),
    // since 1.1: for charts; other elements use grampsjs-img
    getThumbnailUrl: options => thumbnailUrl(options),
    // since 1.1: resolves to {type, handle, object} or null
    pickObject: options => pickObject(options),
    ready: async () => {
      await Promise.all(
        PLUGIN_ELEMENTS.map(tag => window.customElements.whenDefined(tag))
      )
    },
  })
}
