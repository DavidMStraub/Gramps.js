import {html} from 'lit'
import {classMap} from 'lit/directives/class-map.js'

import {GrampsjsEditableList} from './GrampsjsEditableList.js'
import './GrampsjsFormPlaceRef.js'
import {fireEvent, placeTypeIconPath} from '../util.js'
import {renderIcon} from '../objectRender.js'

export class GrampsjsPlaceRefs extends GrampsjsEditableList {
  static get properties() {
    return {
      profile: {type: Array},
      dialogContent: {type: String},
      _places: {type: Array},
    }
  }

  constructor() {
    super()
    this.profile = []
    this.dialogContent = ''
    this.objType = 'Place'
    this.hasAdd = false
    this.hasShare = true
    this.shareTitle = 'Link to enclosing place'
    this.hasEdit = true
    this.hasReorder = true
    this.listProp = 'placeref_list'
    this._places = []
  }

  row(obj, i) {
    const place = this._places[i] || null
    const name = place?.profile?.name || ''
    const type = place?.place_type
    const dateStr = this.profile[i]?.date_str || ''
    return html`
      <md-list-item
        type="${this.edit || !place?.gramps_id ? 'button' : 'link'}"
        href="${this.edit || !place?.gramps_id
          ? ''
          : `/place/${place.gramps_id}`}"
        class="${classMap({selected: i === this._selectedIndex})}"
        @click="${() => {
          if (this.edit) {
            this._handleSelected(i)
          }
        }}"
      >
        ${name}
        <span slot="supporting-text">
          ${type ? this._(type) : ''}${type && dateStr ? ' · ' : ''}${dateStr}
        </span>
        ${place
          ? renderIcon(
              {object: place, object_type: 'place'},
              'start',
              placeTypeIconPath[type] || null
            )
          : ''}
      </md-list-item>
    `
  }

  update(changed) {
    super.update(changed)
    if (changed.has('data')) {
      this._updateData()
    }
  }

  async _updateData() {
    this._places = []
    if (this.data.length === 0) {
      return
    }
    const places = []
    const handles = this.data.map(obj => obj.ref)
    for (let i = 0; i < handles.length; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const data = await this.appState.apiGet(this._getUrl(handles[i]))
      places.push(data?.data || {})
    }
    this._places = places
  }

  _getUrl(handle) {
    return `/api/places/${handle}?locale=${
      this.appState.i18n.lang || 'en'
    }&profile=self`
  }

  _handleShare() {
    this.dialogContent = html`
      <grampsjs-form-placeref
        new
        @object:save="${this._handlePlaceRefAdd}"
        @object:cancel="${this._handlePlaceRefCancel}"
        .appState="${this.appState}"
        dialogTitle=${this._(this.shareTitle)}
      ></grampsjs-form-placeref>
    `
  }

  _handleEdit() {
    if (this._selectedIndex === -1) return
    const placeRef = this.data[this._selectedIndex]
    const place = this._places[this._selectedIndex] || {}
    this.dialogContent = html`
      <grampsjs-form-placeref
        @object:save="${e => this._handlePlaceRefEdit(e, this._selectedIndex)}"
        @object:cancel="${this._handlePlaceRefCancel}"
        .appState="${this.appState}"
        .data="${placeRef}"
        .place="${place}"
        dialogTitle=${this._('Edit enclosing place')}
      ></grampsjs-form-placeref>
    `
  }

  _handleDelete() {
    if (this._selectedIndex === -1) return
    fireEvent(this, 'edit:action', {
      action: 'delPlace',
      index: this._selectedIndex,
    })
  }

  _handlePlaceRefAdd(e) {
    fireEvent(this, 'edit:action', {action: 'addPlaceRef', data: e.detail.data})
    e.preventDefault()
    e.stopPropagation()
    this.dialogContent = ''
  }

  _handlePlaceRefEdit(e, index) {
    if (e.detail.data.ref) {
      fireEvent(this, 'edit:action', {
        action: 'updatePlaceRef',
        index,
        data: e.detail.data,
      })
    }
    e.preventDefault()
    e.stopPropagation()
    this.dialogContent = ''
  }

  _handlePlaceRefCancel() {
    this.dialogContent = ''
  }
}

window.customElements.define('grampsjs-place-refs', GrampsjsPlaceRefs)
