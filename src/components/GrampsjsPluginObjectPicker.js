/*
The object picker that plugins open with host.pickObject()
*/

import {html, LitElement} from 'lit'

import './GrampsjsObjectPickerDialog.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {setObjectPicker} from '../plugins/objectPicker.js'

class GrampsjsPluginObjectPicker extends GrampsjsAppStateMixin(LitElement) {
  static get properties() {
    return {
      // what the open picker offers, null while there is none
      _request: {state: true},
    }
  }

  constructor() {
    super()
    this._request = null
    this._picked = null
    this._resolve = null
  }

  connectedCallback() {
    super.connectedCallback()
    setObjectPicker(this)
  }

  disconnectedCallback() {
    setObjectPicker(null)
    super.disconnectedCallback()
  }

  // The dialog exists only while it is open, so that each one starts without
  // the type filters of the one before
  render() {
    if (!this._request) {
      return ''
    }
    return html`
      <grampsjs-object-picker-dialog
        objectType="${this._request.types.join(',')}"
        .excludeHandles="${this._request.exclude}"
        .appState="${this.appState}"
        @select-object:selected="${this._handleSelected}"
        @closed="${this._handleClosed}"
      ></grampsjs-object-picker-dialog>
    `
  }

  // Resolves to {type, handle, object}, or to null if the user picks nothing
  // or a picker is open already
  async pick({types = [], exclude = [], query = ''} = {}) {
    if (this._request) {
      return null
    }
    this._request = {types, exclude}
    this._picked = null
    const result = new Promise(resolve => {
      this._resolve = resolve
    })
    await this.updateComplete
    const dialog = this.renderRoot.querySelector(
      'grampsjs-object-picker-dialog'
    )
    await dialog.updateComplete
    dialog.open(query)
    return result
  }

  _handleSelected(e) {
    const {object_type: type, handle, object} = e.detail
    this._picked = {type, handle: handle ?? object?.handle, object}
  }

  // Answers only once the dialog is gone, so that the plugin can open the
  // next one right away
  _handleClosed() {
    this._request = null
    this._resolve(this._picked)
  }
}

window.customElements.define(
  'grampsjs-plugin-object-picker',
  GrampsjsPluginObjectPicker
)
