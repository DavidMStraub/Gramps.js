/*
Form for edit the repository type
*/

import {html} from 'lit'

import './GrampsjsFormSelectType.js'
import {GrampsjsObjectForm} from './GrampsjsObjectForm.js'

class GrampsjsFormEditRepositoryType extends GrampsjsObjectForm {
  constructor() {
    super()
    this.isFormValid = true
  }

  renderForm() {
    return html`
      <div>
        <grampsjs-form-select-type
          @formdata:changed="${this._handleSelectNewValue}"
          required
          id="repository-type"
          .appState="${this.appState}"
          ?loadingTypes="${this.loadingTypes}"
          typeName="repository_types"
          value=${this.data.type}
          .types="${this.types}"
        >
        </grampsjs-form-select-type>
      </div>
    `
  }

  _handleSelectNewValue(e) {
    if (e.target.value !== '') {
      this.isFormValid = true
      this.data.type = e.target.value
    } else this.isFormValid = false
  }

  get isValid() {
    return this.isFormValid
  }
}

window.customElements.define(
  'grampsjs-form-edit-repository-type',
  GrampsjsFormEditRepositoryType
)
