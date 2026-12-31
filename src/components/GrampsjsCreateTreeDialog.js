/*
The dialog that creates a family tree in the server administration
*/

import {html, css, LitElement} from 'lit'

import '@material/web/dialog/dialog.js'
import '@material/web/button/filled-button.js'
import '@material/web/button/text-button.js'
import '@material/web/checkbox/checkbox.js'
import '@material/web/radio/radio.js'
import '@material/web/textfield/filled-text-field.js'

import {sharedStyles} from '../SharedStyles.js'
import {createTree} from '../api.js'
import {fireEvent} from '../util.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'

class GrampsjsCreateTreeDialog extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        md-dialog {
          width: min(480px, calc(100% - 48px));
        }

        md-filled-text-field {
          width: 100%;
        }

        fieldset {
          border: 0;
          margin: 20px 0 0;
          padding: 0;
        }

        legend {
          padding: 0;
          font-size: 15px;
          font-weight: var(--grampsjs-font-weight-medium);
        }

        label {
          display: flex;
          min-height: 48px;
        }

        label.own {
          margin-top: 12px;
        }

        .error {
          color: var(--grampsjs-alert-error-font-color);
          font-size: 15px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      // whether the user can make the tree their own: only without a tree
      canOwn: {type: Boolean},
      // whether the server has no trees yet
      first: {type: Boolean},
      _name: {state: true},
      // null until the user has chosen, which the first tree requires
      _own: {state: true},
      _creating: {state: true},
      _error: {state: true},
    }
  }

  constructor() {
    super()
    this.canOwn = false
    this.first = false
    this._reset()
  }

  _reset() {
    this._name = ''
    this._own = null
    this._creating = false
    this._error = ''
  }

  show() {
    this._reset()
    this.renderRoot.querySelector('md-dialog').show()
  }

  get _isValid() {
    const chosen = !this.canOwn || !this.first || this._own !== null
    return this._name.trim() !== '' && chosen
  }

  render() {
    return html`
      <md-dialog @cancel="${this._handleCancel}">
        <div slot="headline">${this._('Create tree')}</div>
        <div slot="content">
          <md-filled-text-field
            id="tree-name"
            label="${this._('Tree name')}"
            .value="${this._name}"
            ?disabled="${this._creating}"
            @input="${e => {
              this._name = e.target.value
            }}"
            @keydown="${this._handleKeydown}"
          ></md-filled-text-field>
          ${this.canOwn ? this._renderOwn() : ''}
          ${this._error
            ? html`<p class="error" role="alert">${this._error}</p>`
            : ''}
        </div>
        <div slot="actions">
          <md-text-button
            ?disabled="${this._creating}"
            @click="${() => this._close()}"
            >${this._('Cancel')}</md-text-button
          >
          <md-filled-button
            ?disabled="${!this._isValid || this._creating}"
            @click="${this._submit}"
            >${this._('Create tree')}</md-filled-button
          >
        </div>
      </md-dialog>
    `
  }

  // Someone setting up a server for their own tree must not miss the option,
  // as they could not open the tree without it. So the first tree asks.
  _renderOwn() {
    if (!this.first) {
      return html`<label class="own">
        <md-checkbox
          ?checked="${this._own === true}"
          ?disabled="${this._creating}"
          @change="${e => {
            this._own = e.target.checked
          }}"
        ></md-checkbox>
        ${this._('Make it my own tree')}
      </label>`
    }
    return html`<fieldset>
      <legend>${this._('Who is this tree for?')}</legend>
      ${this._renderChoice(true, this._('I will use this tree myself'))}
      ${this._renderChoice(false, this._('It is for someone else'))}
    </fieldset>`
  }

  _renderChoice(own, label) {
    return html`<label>
      <md-radio
        name="own"
        value="${own}"
        ?checked="${this._own === own}"
        ?disabled="${this._creating}"
        @change="${() => {
          this._own = own
        }}"
      ></md-radio>
      ${label}
    </label>`
  }

  // Leaving while the tree is being created would hide the outcome
  _handleCancel(e) {
    if (this._creating) {
      e.preventDefault()
    }
  }

  _handleKeydown(e) {
    if (e.key === 'Enter' && !e.isComposing) {
      this._submit()
    }
  }

  _close() {
    this.renderRoot.querySelector('md-dialog').close()
  }

  async _submit() {
    if (!this._isValid || this._creating) {
      return
    }
    this._creating = true
    this._error = ''
    const own = this.canOwn && this._own === true
    const res = await createTree(this.appState, this._name.trim(), {own})
    this._creating = false
    if ('error' in res) {
      this._error = res.error
      return
    }
    this._close()
    fireEvent(this, 'tree:created', {
      treeId: res.data.id,
      own: own && !res.ownError,
      error: res.ownError,
    })
  }
}

window.customElements.define(
  'grampsjs-create-tree-dialog',
  GrampsjsCreateTreeDialog
)
