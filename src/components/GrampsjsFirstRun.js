import {html, css, LitElement} from 'lit'

import '@material/web/button/filled-button.js'
import '@material/web/textfield/outlined-text-field.js'

import {mdiCheckCircle} from '@mdi/js'
import {sharedStyles} from '../SharedStyles.js'
import {__APIHOST__, apiGetTokens} from '../api.js'
import {fireEvent} from '../util.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {renderIcon} from '../icons.js'
import './GrampsjsProgressIndicator.js'

const STATE_ERROR = -1
const STATE_INITIAL = 0
const STATE_READY = 1
const STATE_PROGRESS = 2
const STATE_DONE = 3

// True once the confirmation has been typed into and differs from the password.
// An empty confirmation reports nothing; `required` already covers it.
export function passwordsMismatch(password, confirmation) {
  return Boolean(confirmation) && confirmation !== password
}

class GrampsjsFirstRun extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        .container {
          margin-left: auto;
          margin-right: auto;
          max-width: 30em;
          overflow-x: hidden;
          word-wrap: break-word;
          padding: 3em 1.5em;
        }

        md-outlined-text-field {
          width: 100%;
          margin-bottom: 0.7em;
        }

        h1,
        h2,
        h3 {
          color: var(--mdc-theme-primary);
        }

        h2 {
          font-size: 32px;
          font-weight: 600;
        }

        h3 {
          font-size: 24px;
        }

        p {
          line-height: 1.6;
        }

        .progress {
          display: flex;
          align-items: center;
          gap: 0.5em;
        }

        .progress grampsjs-progress-indicator {
          display: flex;
        }
      `,
    ]
  }

  static get properties() {
    return {
      token: {type: String},
      stateUser: {type: Number},
      _errorUser: {type: String},
      _signedIn: {type: Boolean},
    }
  }

  constructor() {
    super()
    this.token = ''
    this.stateUser = STATE_INITIAL
    this._errorUser = ''
    // True once the tokens of the new account are stored, so that the app
    // opens signed in
    this._signedIn = false
  }

  // Drives the confirmation field's own validity, so checkValidity() and the
  // Submit button pick up a mismatch with no extra bookkeeping.
  _handlePasswordInput() {
    const password = this.shadowRoot.getElementById('password')
    const confirmation = this.shadowRoot.getElementById('password2')
    if (confirmation) {
      const mismatch = passwordsMismatch(password?.value, confirmation.value)
      confirmation.setCustomValidity(
        mismatch ? this._('Passwords do not match.') : ''
      )
      if (confirmation.value) {
        confirmation.reportValidity()
      }
    }
    this.checkValidity()
  }

  render() {
    return html`
      <div class="container">
        <div class="form">
          <h2>${this._('Welcome to Gramps Web')}</h2>

          <h3>
            ${this._('Create an admin account')}
            ${this.stateUser !== STATE_INITIAL
              ? html`
                  <span class="icon">
                    ${renderIcon(
                      mdiCheckCircle,
                      'var(--grampsjs-alert-success-font-color)'
                    )}
                  </span>
                `
              : ''}
          </h3>

          <p>${this._('Enter the details for the admin user.')}</p>

          <md-outlined-text-field
            @input="${this.checkValidity}"
            required
            autocapitalize="off"
            id="username"
            label="${this._('Username')}"
            type="text"
          ></md-outlined-text-field>
          <md-outlined-text-field
            @input="${this._handlePasswordInput}"
            required
            autocapitalize="off"
            id="password"
            label="${this._('Password')}"
            type="password"
          ></md-outlined-text-field>
          <md-outlined-text-field
            @input="${this._handlePasswordInput}"
            required
            autocapitalize="off"
            id="password2"
            label="${this._('Confirm Password')}"
            type="password"
          ></md-outlined-text-field>
          <md-outlined-text-field
            @input="${this.checkValidity}"
            required
            autocapitalize="off"
            id="email"
            label="${this._('E-mail address')}"
            type="email"
          ></md-outlined-text-field>
          <md-outlined-text-field
            @input="${this.checkValidity}"
            id="full_name"
            label="${this._('Full name')}"
            type="text"
          ></md-outlined-text-field>

          <h3>${this._('Submit')}</h3>

          <md-filled-button
            @click="${this._submit}"
            ?disabled=${this.stateUser !== STATE_READY &&
            this.stateUser !== STATE_ERROR}
          >
            ${this._('Submit')}
          </md-filled-button>

          <p>
            ${this._showProgress(
              this._('Creating owner account'),
              this.stateUser,
              this._errorUser
            )}
          </p>

          <div style="visibility:${this._signedIn ? 'visible' : 'hidden'};">
            <md-filled-button id="start-btn" @click="${this._done}">
              ${this._('Get started')}
            </md-filled-button>
          </div>
        </div>
      </div>
    `
  }

  // eslint-disable-next-line class-methods-use-this
  _showProgress(text, status, message) {
    const progress = status === STATE_DONE ? 1 : -1
    return html`
      <span class="progress">
        ${text}
        <grampsjs-progress-indicator
          ?open="${status !== STATE_INITIAL && status !== STATE_READY}"
          ?error="${status === STATE_ERROR}"
          errorMessage="${status === STATE_ERROR ? message : ''}"
          progress="${progress}"
        ></grampsjs-progress-indicator>
      </span>
    `
  }

  async _submit() {
    const username = this.shadowRoot.querySelector('#username')?.value || ''
    const password = this.shadowRoot.querySelector('#password')?.value || ''
    const email = this.shadowRoot.querySelector('#email')?.value || ''
    const fullName = this.shadowRoot.querySelector('#full_name')?.value || ''
    await this._submitUser(username, password, email, fullName)
    if (this.stateUser === STATE_ERROR) {
      return
    }
    const resp = await apiGetTokens(username, password)
    if ('error' in resp) {
      this.stateUser = STATE_ERROR
      this._errorUser = resp.error || ''
      return
    }
    this._signedIn = true
  }

  async _submitUser(username, password, email, fullName) {
    this.stateUser = STATE_PROGRESS
    try {
      const resp = await fetch(
        `${__APIHOST__}/api/users/${username}/create_owner/`,
        {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${this.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            password,
            email,
            full_name: fullName,
          }),
        }
      )
      if (resp.status === 201) {
        this.stateUser = STATE_DONE
        const btn = this.shadowRoot.querySelector('#start-btn')
        if (btn) {
          btn.scrollIntoView({block: 'start', behavior: 'smooth'})
        }
        return
      }
      const data = await resp.json()
      this.stateUser = STATE_ERROR
      if (resp.status === 409) {
        const msg = data?.error?.message || ''
        if (msg.toLowerCase().includes('mail')) {
          this._errorUser = this._('This e-mail address is already in use')
        } else {
          this._errorUser = this._('This user name is already in use')
        }
      } else {
        this._errorUser = data?.error?.message || ''
      }
    } catch (error) {
      this.stateUser = STATE_ERROR
      this._errorUser = `${error}` || ''
    }
  }

  _done() {
    fireEvent(this, 'firstrun:done')
  }

  checkValidity() {
    if (this.stateUser === STATE_INITIAL && this._checkValidityUser()) {
      this.stateUser = STATE_READY
    } else if (this.stateUser === STATE_READY && !this._checkValidityUser()) {
      this.stateUser = STATE_INITIAL
    }
  }

  _checkValidityUser() {
    const username = this.shadowRoot.getElementById('username')
    const password = this.shadowRoot.getElementById('password')
    const password2 = this.shadowRoot.getElementById('password2')
    const fullName = this.shadowRoot.getElementById('full_name')
    const email = this.shadowRoot.getElementById('email')
    return (
      (username?.validity?.valid &&
        password?.validity?.valid &&
        password2?.validity?.valid &&
        fullName?.validity?.valid &&
        email?.validity?.valid) ||
      false
    )
  }
}

window.customElements.define('grampsjs-first-run', GrampsjsFirstRun)
