import {css, html} from 'lit'

import '@material/web/select/filled-select'
import '@material/web/select/select-option'

import {GrampsjsView} from './GrampsjsView.js'
import {GrampsjsStaleDataMixin} from '../mixins/GrampsjsStaleDataMixin.js'
import {apiVersionAtLeast, fireEvent} from '../util.js'
import {apiGetOIDCConfig, apiGetRegistrationEnabled} from '../api.js'
import {saveMergeResume, takeMergeResume} from '../userMerge.js'
import {
  canLinkInTree,
  fetchLinkedPeople,
  personHandleChange,
  supportsPersonLink,
} from '../userPersonLink.js'
import '../components/GrampsjsCollapsibleSection.js'
import '../components/GrampsjsUsers.js'
import '../components/GrampsjsShareUrl.js'
import '../components/GrampsjsChatPermissions.js'
import '../components/GrampsjsRelogin.js'

export class GrampsjsViewUserManagement extends GrampsjsStaleDataMixin(
  GrampsjsView
) {
  static get styles() {
    return [
      super.styles,
      css`
        grampsjs-share-url {
          --md-icon-button-icon-size: 18px;
          --md-icon-button-state-layer-width: 32px;
          --md-icon-button-state-layer-height: 32px;
          display: flex;
          color: var(--grampsjs-body-font-color-40);
        }

        p.register-link {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 6px;
        }

        span.url {
          border-radius: 5px;
          border: 1px solid var(--grampsjs-body-font-color-15);
          font-size: 13px;
          padding: 6px 6px;
          color: var(--grampsjs-text-secondary-color);
        }
      `,
    ]
  }

  static get properties() {
    return {
      userData: {type: Array},
      dbInfo: {type: Object},
      _ownName: {type: String},
      _people: {type: Object},
      _localAuth: {type: Boolean},
      _registrationEnabled: {type: Boolean},
      _oidcProviders: {type: Array},
    }
  }

  constructor() {
    super()
    this.userData = []
    this.dbInfo = {}
    this._ownName = ''
    this._people = {}
    this._peopleRequest = 0
    this._usersRequest = 0
    // known once the authentication config has loaded
    this._localAuth = false
    // false once the server says nobody can register in this tree
    this._registrationEnabled = null
    // the sign-in providers of the server, which name the linked accounts
    this._oidcProviders = []
    // retried after signing in again
    this._pendingMerge = null
  }

  // The merge endpoint is new in API 3.26.0.
  get _canMerge() {
    return (
      !!this.appState?.permissions?.canMergeUsers &&
      apiVersionAtLeast(this.dbInfo, 3, 26)
    )
  }

  get _personLink() {
    return supportsPersonLink(this.dbInfo)
  }

  get _isMulti() {
    return !!this.dbInfo?.server?.multi_tree
  }

  get _ownTree() {
    return this.appState?.auth?.claims?.tree ?? ''
  }

  // The welcome endpoint is new in API 3.27.0. Its link sets a password,
  // which servers with only OIDC sign-in refuse.
  get _canWelcome() {
    return (
      apiVersionAtLeast(this.dbInfo, 3, 27) &&
      !!this.dbInfo?.server?.email &&
      this._localAuth
    )
  }

  // eslint-disable-next-line class-methods-use-this
  get _registerUrl() {
    const url = new URL(document.URL)
    const {tree} = this.appState.auth.claims
    return `${url.origin}/register/${tree}`
  }

  // The link leads to the registration of this tree, which only multi-tree
  // servers need: single-tree servers offer it on the login page.
  get _showRegisterLink() {
    return (
      !!this.dbInfo?.server?.multi_tree && this._registrationEnabled !== false
    )
  }

  renderContent() {
    return html`
      ${this._showRegisterLink
        ? html`<grampsjs-collapsible-section
            heading="${this._('Registration')}"
            description="${this._(
              'How people can get an account in this tree'
            )}"
          >
            <p>
              ${this._(
                'People who register with this link can sign in once you have given them a role.'
              )}
            </p>
            <p class="register-link">
              <span class="url">${this._registerUrl}</span>
              <grampsjs-share-url
                href="${this._registerUrl}"
                .appState="${this.appState}"
              ></grampsjs-share-url>
            </p>
          </grampsjs-collapsible-section>`
        : ''}
      ${this.dbInfo?.server?.chat
        ? html`<grampsjs-collapsible-section
            heading="${this._('Assistant')}"
            description="${this._('Who may use AI features')}"
          >
            <grampsjs-chat-permissions
              .appState="${this.appState}"
            ></grampsjs-chat-permissions>
          </grampsjs-collapsible-section>`
        : ''}
      <grampsjs-users
        .appState="${this.appState}"
        .data="${this.userData}"
        ?ismulti="${this._isMulti}"
        ?canmerge="${this._canMerge}"
        ?canwelcome="${this._canWelcome}"
        ownName="${this._ownName}"
        ?personlink="${this._personLink}"
        ownTree="${this._ownTree}"
        .people="${this._people}"
        .providers="${this._oidcProviders}"
        @user:updated="${this._handleUserChanged}"
        @user:added="${this._handleUserAdded}"
        @user:deleted="${this._handleUserDeleted}"
        @user:added-multiple="${this._handleUsersAdded}"
        @user:merge="${this._handleUserMerge}"
        @user:welcome="${this._handleUserWelcome}"
      >
      </grampsjs-users>
      <grampsjs-relogin
        .appState="${this.appState}"
        username="${this._ownName}"
        @relogin="${this._handleRelogin}"
        @relogin-redirect="${this._saveMerge}"
      ></grampsjs-relogin>
    `
  }

  firstUpdated() {
    this._fetchUserData()
    this._fetchOwnName()
    this._fetchAuthConfig()
    this._fetchRegistrationEnabled()
  }

  async _fetchRegistrationEnabled() {
    this._registrationEnabled = await apiGetRegistrationEnabled(this._ownTree)
  }

  async _fetchAuthConfig() {
    const config = await apiGetOIDCConfig()
    this._localAuth =
      !('error' in config) && !(config.enabled && config.disable_local_auth)
    this._oidcProviders =
      !('error' in config) && config.enabled ? config.providers ?? [] : []
  }

  async _fetchOwnName() {
    const res = await this.appState.apiGet('/api/users/-/')
    this._ownName = res?.data?.name ?? ''
  }

  // Merging needs a fresh token.
  _handleUserMerge(e) {
    const {source, target} = e.detail
    if (this.appState.auth.isTokenFresh()) {
      this._mergeUser(source, target)
      return
    }
    this._pendingMerge = {source, target}
    this.renderRoot.querySelector('grampsjs-relogin').show()
  }

  // Signing in again through a provider leaves the page.
  _saveMerge() {
    if (this._pendingMerge) {
      saveMergeResume(this._pendingMerge)
    }
  }

  // Shows the confirmation of an interrupted merge again.
  _resumeMerge() {
    const merge = takeMergeResume()
    if (merge && this._canMerge) {
      this.renderRoot
        .querySelector('grampsjs-users')
        ?.showMergeDialog(merge.source, merge.target)
    }
  }

  _handleRelogin() {
    const merge = this._pendingMerge
    this._pendingMerge = null
    if (merge) {
      this._mergeUser(merge.source, merge.target)
    }
  }

  async _mergeUser(source, target) {
    const res = await this.appState.apiPost(
      `/api/users/${encodeURIComponent(target)}/merge/`,
      {source},
      {dbChanged: false, requireFresh: true}
    )
    if ('error' in res) {
      fireEvent(this, 'grampsjs:error', {message: res.error})
    } else {
      fireEvent(this, 'grampsjs:notification', {
        message: this._('Users merged'),
      })
    }
    // the list may be out of date, e.g. if a user was deleted meanwhile
    this._fetchUserData()
  }

  // users can be added elsewhere, e.g. by restoring a backup
  handleUpdateStaleData() {
    this._fetchUserData()
  }

  _handleUserChanged(e) {
    const data = e.detail
    // the API refuses null, e.g. the e-mail of a user who has none
    const payload = Object.fromEntries(
      ['role', 'email', 'full_name']
        .map(key => [key, data[key]])
        .filter(([, value]) => value !== null && value !== undefined)
    )
    const user = this.userData.find(u => u.name === data.name)
    const personHandle = personHandleChange(
      user?.person_handle,
      data.person_handle
    )
    if (personHandle !== undefined) {
      payload.person_handle = personHandle
    }
    this._updateUser(data.name, payload)
  }

  _handleUserAdded(e) {
    const data = e.detail
    if (data.welcome) {
      this._addUserWithWelcome(data)
      return
    }
    this._addUser(
      e.detail.name,
      {
        role: data.role,
        email: data.email,
        full_name: data.full_name,
        password: data.password,
      },
      data.person_handle
    )
  }

  // The API creates users without a person, so the link is a second request.
  // If it fails, the user exists without the link, which Edit can add.
  async _linkNewUser(username, personHandle) {
    if (!personHandle) {
      return
    }
    const res = await this.appState.apiPut(
      `/api/users/${encodeURIComponent(username)}/`,
      {person_handle: personHandle}
    )
    if ('error' in res) {
      fireEvent(this, 'grampsjs:error', {message: res.error})
    }
  }

  _handleUserWelcome(e) {
    this._sendWelcome(e.detail)
  }

  // The user chooses their password with the link in the welcome e-mail.
  // Only the endpoint for several users creates a user without one; it sets
  // a random password nobody knows.
  async _addUserWithWelcome(data) {
    const res = await this.appState.apiPost('/api/users/', [
      {
        name: data.name,
        role: data.role,
        email: data.email,
        full_name: data.full_name,
      },
    ])
    if ('error' in res) {
      fireEvent(this, 'grampsjs:error', {message: res.error})
      return
    }
    await this._linkNewUser(data.name, data.person_handle)
    this._fetchUserData()
    await this._sendWelcome(data.name)
  }

  async _sendWelcome(username) {
    const query = new URLSearchParams({locale: this.appState.i18n.lang || 'en'})
    const res = await this.appState.apiPost(
      `/api/users/${encodeURIComponent(username)}/welcome/?${query}`,
      {},
      {dbChanged: false}
    )
    if ('error' in res) {
      fireEvent(this, 'grampsjs:error', {message: res.error})
    } else {
      fireEvent(this, 'grampsjs:notification', {
        message: this._('Welcome e-mail sent'),
      })
    }
  }

  _handleUserDeleted(e) {
    this._deleteUser(e.detail)
  }

  async _handleUsersAdded(e) {
    const res = await this.appState.apiPost('/api/users/', e.detail)
    if ('error' in res) {
      this.error = true
      this._errorMessage = res.error
    } else {
      this.error = false
      this._fetchUserData()
    }
  }

  _updateUser(username, payload) {
    this.appState.apiPut(`/api/users/${username}/`, payload).then(data => {
      if ('error' in data) {
        this.error = true
        this._errorMessage = data.error
      } else {
        this.error = false
        this._fetchUserData()
      }
    })
  }

  async _addUser(username, payload, personHandle) {
    const data = await this.appState.apiPost(`/api/users/${username}/`, payload)
    if ('error' in data) {
      this.error = true
      this._errorMessage = data.error
      return
    }
    this.error = false
    await this._linkNewUser(username, personHandle)
    this._fetchUserData()
  }

  _deleteUser(username) {
    this.appState.apiDelete(`/api/users/${username}/`).then(data => {
      if ('error' in data) {
        this.error = true
        this._errorMessage = data.error
      } else {
        this.error = false
        this._fetchUserData()
      }
    })
  }

  updated(changed) {
    super.updated(changed)
    if (changed.has('userData') || changed.has('dbInfo')) {
      this._fetchPeople()
    }
  }

  // The people the users of this tree are linked to
  async _fetchPeople() {
    this._peopleRequest += 1
    const request = this._peopleRequest
    if (!this._personLink) {
      this._people = {}
      return
    }
    const handles = this.userData
      .filter(user => canLinkInTree(user, this._ownTree, this._isMulti))
      .map(user => user.person_handle)
    // the media list holds their picture
    const people = await fetchLinkedPeople(
      this.appState,
      handles,
      'handle,gramps_id,primary_name,media_list'
    )
    if (request === this._peopleRequest) {
      this._people = people
    }
  }

  // Changes in a row, such as creating a user and linking a person, reload
  // the list several times: only the last reload may show it, as an earlier
  // one can answer last with the list before the later changes.
  _fetchUserData() {
    this._usersRequest += 1
    const request = this._usersRequest
    this.loading = true
    this.appState.apiGet('/api/users/').then(data => {
      if (request !== this._usersRequest) {
        return
      }
      if ('data' in data) {
        this.error = false
        this.userData = data.data
        this.updateComplete.then(() => this._resumeMerge())
      } else if ('error' in data) {
        this.error = true
        this._errorMessage = data.error
      }
      this.loading = false
    })
  }
}

window.customElements.define(
  'grampsjs-view-user-management',
  GrampsjsViewUserManagement
)
