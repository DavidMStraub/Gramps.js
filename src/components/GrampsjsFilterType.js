import {LitElement, css, html} from 'lit'

import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import './GrampsjsFormSelectType.js'

import {fireEvent} from '../util.js'
import {indexedRule} from '../filterDefinitions.js'

export class GrampsjsFilterType extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        :host {
          display: block;
          max-width: 400px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      section: {type: Object},
      rules: {type: Array},
    }
  }

  constructor() {
    super()
    this.section = {}
    this.rules = []
  }

  render() {
    return html`
      <grampsjs-form-select-type
        id="type"
        noheading
        nocustom
        label="${this.section.label}"
        .appState="${this.appState}"
        typeName="${this.section.typeName}"
        defaultValue=""
        .value="${this.rules[0]?.values?.[this.section.index] ?? ''}"
        @formdata:changed="${this._handleChange}"
      >
      </grampsjs-form-select-type>
    `
  }

  _handleChange(event) {
    event.stopPropagation()
    const type = event.detail.data
    const rules = type ? [indexedRule(this.section, type)] : []
    fireEvent(this, 'filter-section:change', {rules})
  }
}

window.customElements.define('grampsjs-filter-type', GrampsjsFilterType)
