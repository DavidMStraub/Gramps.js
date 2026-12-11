import {html} from 'lit'

import '@material/web/textfield/filled-text-field.js'
import '@material/web/button/outlined-button.js'

import {mdiMapMarker} from '@mdi/js'

import '../components/GrampsjsFormSelectObjectList.js'
import '../components/GrampsjsFormSelectType.js'
import '../components/GrampsjsFormPrivate.js'
import '../components/GrampsjsFormString.js'
import '../components/GrampsjsFormEditLatLong.js'
import {reportRequiredField} from '../util.js'
import '../components/GrampsjsIcon.js'

export const GrampsjsNewPlaceMixin = superClass =>
  class extends superClass {
    static get properties() {
      return {
        _latLongDialogOpen: {type: Boolean, state: true},
      }
    }

    constructor() {
      super()
      this.data = {_class: 'Place'}
      this._latLongDialogOpen = false
      // Off in the create dialog of an object selector, so that inline
      // creation stays one dialog deep.
      this.allowNewEnclosedBy = false
      this._initialData = this.data
    }

    // Data an embedder passes in before the first render prefills the name
    // and type fields. Later changes to data come from the fields themselves.
    willUpdate(changed) {
      super.willUpdate(changed)
      if (!this.hasUpdated) this._initialData = this.data
    }

    renderForm() {
      return html`
        <h3 class="label">${this._('Name')}</h3>
        <p>
          <md-filled-text-field
            required
            supporting-text="&nbsp;"
            style="width:100%;"
            value="${this._initialData.name?.value ?? ''}"
            @input="${this.handleName}"
            @blur="${this.handleName}"
            id="place-name"
          ></md-filled-text-field>
        </p>

        <h3 class="label">${this._('Type')}</h3>
        <grampsjs-form-select-type
          required
          noheading
          id="select-place-type"
          .appState="${this.appState}"
          ?loadingTypes="${this.loadingTypes}"
          defaultValue="${this._initialData.place_type ?? 'Unknown'}"
          typeName="place_types"
          .types="${this.types}"
        >
        </grampsjs-form-select-type>

        <h3 class="label">${this._('Enclosed By')}</h3>
        <grampsjs-form-select-object-list
          id="enclosed"
          multiple
          objectType="place"
          ?allowNew="${this.allowNewEnclosedBy}"
          .appState="${this.appState}"
        ></grampsjs-form-select-object-list>

        <h3 class="label">${this._('Coordinates')}</h3>
        <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;">
          <grampsjs-form-string
            id="lat"
            style="width:150px;"
            value="${this.data.lat ?? ''}"
            label="${this._('Latitude')}"
            .appState="${this.appState}"
          ></grampsjs-form-string>
          <grampsjs-form-string
            id="long"
            style="width:150px;"
            value="${this.data.long ?? ''}"
            label="${this._('Longitude')}"
            .appState="${this.appState}"
          ></grampsjs-form-string>
          <md-outlined-button
            style="flex-shrink:0;"
            @click="${this._openLatLongDialog}"
          >
            <grampsjs-icon
              slot="icon"
              path="${mdiMapMarker}"
              color="currentColor"
            ></grampsjs-icon>
            ${this._('Pick on map')}
          </md-outlined-button>
        </div>

        ${this._latLongDialogOpen
          ? html`
              <grampsjs-form-edit-lat-long
                @object:save="${this._handleLatLongSave}"
                @object:cancel="${this._closeLatLongDialog}"
                .appState="${this.appState}"
                .data="${{
                  lat: this.data.lat ?? '',
                  long: this.data.long ?? '',
                }}"
              ></grampsjs-form-edit-lat-long>
            `
          : ''}
        ${this._renderCitationForm()} ${this._renderMediaForm()}
        ${this._renderTagsForm()}

        <div class="spacer"></div>
        <h3 class="label">${this._('Privacy')}</h3>
        <grampsjs-form-private
          id="private"
          .appState="${this.appState}"
        ></grampsjs-form-private>
      `
    }

    handleName(e) {
      reportRequiredField(e.target, this._('This field is mandatory'))
      this.checkFormValidity()
      this.data = {
        ...this.data,
        name: {_class: 'PlaceName', value: e.target.value.trim()},
      }
    }

    _handleFormData(e) {
      super._handleFormData(e)
      const originalTarget = e.composedPath()[0]
      if (originalTarget.id === 'select-place-type') {
        this.data = {
          ...this.data,
          place_type: e.detail.data,
        }
      }
      if (originalTarget.id === 'enclosed-list') {
        const handles = e.detail.data
        this.data = {
          ...this.data,
          placeref_list: handles.map(handle => ({
            _class: 'PlaceRef',
            ref: handle,
          })),
        }
      }
      if (['lat', 'long'].includes(originalTarget.id)) {
        this.data = {...this.data, [originalTarget.id]: e.detail.data}
      }
      this.checkFormValidity()
    }

    _openLatLongDialog() {
      this._latLongDialogOpen = true
    }

    // The lat/long events are stopped so that a form embedding this one in a
    // dialog does not mistake them for its own save or cancel.
    _closeLatLongDialog(e) {
      e.stopPropagation()
      this._latLongDialogOpen = false
    }

    _handleLatLongSave(e) {
      e.stopPropagation()
      this.data = {...this.data, ...e.detail.data}
      this._latLongDialogOpen = false
    }

    checkFormValidity() {
      const selectType = this.shadowRoot.querySelector(
        'grampsjs-form-select-type'
      )
      this.isFormValid = selectType === null ? true : selectType.isValid()
      const placeName = this.shadowRoot.getElementById('place-name')
      try {
        this.isFormValid = this.isFormValid && placeName?.validity?.valid
      } catch {
        this.isFormValid = false
      }
    }

    _reset() {
      super._reset()
      this.data = {_class: 'Place'}
      this._latLongDialogOpen = false
    }
  }
