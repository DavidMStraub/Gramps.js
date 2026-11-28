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
import '../components/GrampsjsIcon.js'

import {registerCard, registerView, setTranslations} from './registry.js'

export const PLUGIN_API_VERSION = 1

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
]

// `key` is the plugin's key from its manifest
export function createHost(key) {
  return Object.freeze({
    apiVersion: PLUGIN_API_VERSION,
    registerView: view => registerView(key, view),
    registerCard: card => registerCard(key, card),
    // {<lang>: {<string>: <translation>}}, used for the plugin's view titles
    registerTranslations: translations => setTranslations(key, translations),
    ready: async () => {
      await Promise.all(
        PLUGIN_ELEMENTS.map(tag => window.customElements.whenDefined(tag))
      )
    },
  })
}
