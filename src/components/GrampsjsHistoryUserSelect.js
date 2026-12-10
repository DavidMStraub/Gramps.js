/*
A select for filtering the change history by the user who made the changes.

Lists the users with changes in the tree and fires `history-user:changed`
with the selected user name, or an empty string for all users. It stays
hidden while fewer than two users have made changes, unless a user is
selected. Call `refresh()` to load the users again after the history changed.
*/

import {html, css, LitElement} from 'lit'

import '@material/web/select/outlined-select.js'
import '@material/web/select/select-option.js'

import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {fireEvent} from '../util.js'

export class GrampsjsHistoryUserSelect extends GrampsjsAppStateMixin(
  LitElement
) {
  static get styles() {
    return css`
      md-outlined-select {
        width: 220px;
      }
    `
  }

  static get properties() {
    return {
      value: {type: String},
      _users: {type: Array},
    }
  }

  constructor() {
    super()
    this.value = ''
    this._users = []
  }

  render() {
    if (this._users.length < 2 && !this.value) {
      return ''
    }
    return html`
      <md-outlined-select
        label="${this._('Users')}"
        @change="${this._handleChange}"
      >
        <md-select-option value="" ?selected="${!this.value}">
          <div slot="headline">${this._('All users')}</div>
        </md-select-option>
        ${this._users.map(
          user => html`
            <md-select-option
              value="${user.name}"
              ?selected="${user.name === this.value}"
            >
              <div slot="headline">${user.full_name || user.name}</div>
            </md-select-option>
          `
        )}
      </md-outlined-select>
    `
  }

  async refresh() {
    const data = await this.appState.apiGet('/api/transactions/history/users/')
    if ('data' in data) {
      this._users = data.data
    } else if ('error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
    }
  }

  _handleChange(event) {
    this.value = event.target.value
    fireEvent(this, 'history-user:changed', {value: this.value})
  }

  firstUpdated() {
    this.refresh()
  }
}

window.customElements.define(
  'grampsjs-history-user-select',
  GrampsjsHistoryUserSelect
)
