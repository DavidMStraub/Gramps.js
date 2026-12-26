/*
Element for selecting a Gramps object
*/

import {html, css, LitElement} from 'lit'

import '@material/web/button/outlined-button.js'

import {mdiLinkPlus, mdiPlus} from '@mdi/js'
import {sharedStyles} from '../SharedStyles.js'

import {fireEvent, makeHandle, objectTypeToEndpoint} from '../util.js'
import './GrampsjsObjectPickerDialog.js'
// Circular imports: the place and source forms contain object selectors
// themselves. This is safe because both sides only use each other's tag names
// at render time.
import './GrampsjsFormNewPlace.js'
import './GrampsjsFormNewSource.js'
import './GrampsjsFormNewMedia.js'
import './GrampsjsIcon.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'

// labels for button
const btnLabel = {
  person: 'Select an existing person',
  place: 'Select an existing place',
  source: 'Select an existing source',
  media: 'Select an existing media object',
  event: 'Share an existing event',
  note: 'Select an existing note',
}

// labels for the create button, for the object types that support allowNew
const newBtnLabel = {
  place: 'Add a new place',
  source: 'Add a new source',
  media: 'Add a new media object',
}

const newDialogTitle = {
  place: 'New Place',
  source: 'New Source',
  media: 'New Media',
}

class GrampsjsFormSelectObject extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        .buttons {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        /* long labels, e.g. in German, wrap rather than run out of narrow
           dialogs */
        .buttons md-outlined-button {
          max-width: 100%;
          white-space: normal;
          text-wrap: wrap;
          text-align: start;
        }
      `,
    ]
  }

  static get properties() {
    return {
      objectType: {type: String},
      objects: {type: Array},
      multiple: {type: Boolean},
      label: {type: String},
      disabled: {type: Boolean},
      hideButton: {type: Boolean},
      initialQuery: {type: String},
      // the search the picker opens with each time, unless initialQuery is set
      defaultQuery: {type: String},
      iconPath: {type: String},
      allowNew: {type: Boolean},
      filter: {attribute: false},
      _newObjectDialogOpen: {type: Boolean, state: true},
      _creatingObject: {type: Boolean, state: true},
    }
  }

  constructor() {
    super()
    this.objectType = ''
    this.objects = []
    this.multiple = false
    this.label = ''
    this.disabled = false
    this.hideButton = false
    this.initialQuery = ''
    this.defaultQuery = ''
    this.iconPath = mdiLinkPlus
    this.allowNew = false
    this.filter = null
    this._newObjectDialogOpen = false
    this._creatingObject = false
  }

  render() {
    return html`
      <div class="buttons">
        <md-outlined-button
          ?disabled="${this.disabled}"
          style="${this.hideButton ? 'display:none;' : ''}"
          @click="${this._handleBtnClick}"
        >
          <grampsjs-icon
            slot="icon"
            path="${this.iconPath}"
            color="currentColor"
          ></grampsjs-icon>
          ${this.label || this._(btnLabel[this.objectType]) || this._('Select')}
        </md-outlined-button>
        ${this._canCreate()
          ? html`
              <md-outlined-button
                ?disabled="${this.disabled}"
                @click="${this._handleNewBtnClick}"
              >
                <grampsjs-icon
                  slot="icon"
                  path="${mdiPlus}"
                  color="currentColor"
                ></grampsjs-icon>
                ${this._(newBtnLabel[this.objectType])}
              </md-outlined-button>
            `
          : ''}
      </div>

      <grampsjs-object-picker-dialog
        objectType="${this.objectType}"
        .excludeHandles="${this._handleList()}"
        .filter="${this.filter}"
        .appState="${this.appState}"
        @select-object:selected="${this._handleSelected}"
      ></grampsjs-object-picker-dialog>

      ${this._newObjectDialogOpen ? this._renderNewObjectDialog() : ''}
    `
  }

  // The create form contains object selectors of its own (e.g. Enclosed By),
  // whose select-object:changed events would otherwise bubble out of this
  // element and be taken as a change of this selector.
  _renderNewObjectDialog() {
    return html`
      <div
        @object:save="${this._handleNewObjectSave}"
        @object:cancel="${this._handleNewObjectCancel}"
        @select-object:changed="${this._stopPropagation}"
      >
        ${this.objectType === 'place'
          ? html`
              <grampsjs-form-new-place
                noReset
                .appState="${this.appState}"
                dialogTitle="${this._(newDialogTitle[this.objectType])}"
              ></grampsjs-form-new-place>
            `
          : ''}
        ${this.objectType === 'source'
          ? html`
              <grampsjs-form-new-source
                noReset
                .appState="${this.appState}"
                dialogTitle="${this._(newDialogTitle[this.objectType])}"
              ></grampsjs-form-new-source>
            `
          : ''}
        ${this.objectType === 'media'
          ? html`
              <grampsjs-form-new-media
                noReset
                .appState="${this.appState}"
                dialogTitle="${this._(newDialogTitle[this.objectType])}"
              ></grampsjs-form-new-media>
            `
          : ''}
      </div>
    `
  }

  // A new media object needs edit permission as well: the file is uploaded
  // first, and its metadata is saved by updating the created object.
  _canCreate() {
    const permissions = this.appState?.permissions ?? {}
    return (
      this.allowNew &&
      !this.hideButton &&
      this.objectType in newBtnLabel &&
      !!permissions.canAdd &&
      (this.objectType !== 'media' || !!permissions.canEdit)
    )
  }

  reset() {
    this.objects = []
  }

  _handleList() {
    return this.objects
      .map(_obj => _obj.handle ?? _obj.object?.handle)
      .filter(Boolean)
  }

  _handleSelected(e) {
    this._selectObject(e.detail)
  }

  _selectObject(obj) {
    const handle = obj.handle ?? obj.object?.handle
    if (!this.multiple) {
      this.objects = [obj]
      fireEvent(this, 'select-object:changed', {objects: this.objects})
    } else if (!this._handleList().includes(handle)) {
      this.objects = [...this.objects, obj]
      fireEvent(this, 'select-object:changed', {objects: this.objects})
    }
  }

  open() {
    const query = this.initialQuery || this.defaultQuery
    this.initialQuery = ''
    this.renderRoot.querySelector('grampsjs-object-picker-dialog')?.open(query)
  }

  _handleBtnClick() {
    this.open()
  }

  _handleNewBtnClick() {
    this._newObjectDialogOpen = true
  }

  // The modal dialog stays open until the object is created and selected, so
  // the enclosing form cannot be submitted without it in the meantime.
  async _handleNewObjectSave(e) {
    e.preventDefault()
    e.stopPropagation()
    if (this._creatingObject) return
    this._creatingObject = true
    const {objectType} = this
    let object
    try {
      object =
        objectType === 'media'
          ? await this._uploadMedia(e.detail.data)
          : await this._postObject(objectType, e.detail.data)
    } finally {
      this._creatingObject = false
    }
    if (!object) return
    this._newObjectDialogOpen = false
    // The form holding this selector may have been closed during the request.
    if (!this.isConnected) return
    this._selectObject({object_type: objectType, handle: object.handle, object})
  }

  // Returns the created object, or null after reporting the error.
  async _postObject(objectType, data) {
    const handle = makeHandle()
    const payload = {...data, handle}
    const result = await this.appState.apiPost(
      `/api/${objectTypeToEndpoint[objectType]}/`,
      payload
    )
    if (!('data' in result)) {
      fireEvent(this, 'grampsjs:error', {message: result.error})
      return null
    }
    return result.data.find(obj => obj.new?.handle === handle)?.new ?? payload
  }

  // Uploads the file chosen in the media form and saves the form's metadata.
  // Returns the created media object, or null after the form reported the
  // error.
  async _uploadMedia(data) {
    const form = this.renderRoot.querySelector('grampsjs-form-new-media')
    const result = await form.upload(data)
    if (!('data' in result)) return null
    // upload() saves without firing db:changed.
    fireEvent(window, 'db:changed')
    return result.data
  }

  _handleNewObjectCancel(e) {
    e.preventDefault()
    e.stopPropagation()
    if (this._creatingObject) return
    this._newObjectDialogOpen = false
  }

  // eslint-disable-next-line class-methods-use-this
  _stopPropagation(e) {
    e.stopPropagation()
  }
}

window.customElements.define(
  'grampsjs-form-select-object',
  GrampsjsFormSelectObject
)
