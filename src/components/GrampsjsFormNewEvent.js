import {html} from 'lit'

import './GrampsjsFormSelectType.js'
import {GrampsjsObjectForm} from './GrampsjsObjectForm.js'
import {GrampsjsNewEventMixin} from '../mixins/GrampsjsNewEventMixin.js'
import {GrampsjsNewObjectTagsMixin} from '../mixins/GrampsjsNewObjectTagsMixin.js'

export class GrampsjsFormNewEvent extends GrampsjsNewObjectTagsMixin(
  GrampsjsNewEventMixin(GrampsjsObjectForm)
) {
  static get properties() {
    return {
      defaultRole: {type: String},
    }
  }

  constructor() {
    super()
    this.data = {_class: 'Event'}
    this.defaultRole = 'Primary'
  }

  _renderCitationForm() {
    return html`
      <h3 class="label">${this._('Citation')}</h3>

      <grampsjs-form-select-object-list
        multiple
        id="object-citation"
        objectType="citation"
        .appState="${this.appState}"
      ></grampsjs-form-select-object-list>
    `
  }

  _renderMediaForm() {
    return html`
      <h3 class="label">${this._('Media')}</h3>

      <grampsjs-form-select-object-list
        multiple
        id="object-media"
        objectType="media"
        .appState="${this.appState}"
      ></grampsjs-form-select-object-list>
    `
  }

  renderForm() {
    return html`
      ${super.renderForm()}

      <grampsjs-form-select-type
        required
        id="event-role-type"
        defaultValue="${this.defaultRole}"
        heading="${this._('Role')}"
        .appState="${this.appState}"
        typeName="event_role_types"
        ?loadingTypes=${this.loadingTypes}
        .types="${this.types}"
      >
      </grampsjs-form-select-type>
    `
  }

  checkFormValidity() {
    const selectType = this.shadowRoot.querySelector(
      'grampsjs-form-select-type'
    )
    let valid = true
    if (selectType !== null && !selectType.isValid()) {
      valid = false
    }
    const selectDate = this.shadowRoot.querySelector(
      'grampsjs-form-select-date'
    )
    if (selectDate !== null && !selectDate.isValid()) {
      valid = false
    }
    this.isFormValid = valid
  }
}

window.customElements.define('grampsjs-form-new-event', GrampsjsFormNewEvent)
