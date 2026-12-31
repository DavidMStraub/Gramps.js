/*
The users in the server administration: those of the tree with the ID `tree`,
or without one, all users of the server with their trees.

Unlike the settings of a tree, it shows no data of the tree, such as the people
the users are linked to, not even that of the user's own tree.
*/

import {html} from 'lit'

import {ROLE_OWNER, adminUsersUrl, isOwner} from '../adminConsole.js'
import {GrampsjsViewUserManagement} from './GrampsjsViewUserManagement.js'

export class GrampsjsViewAdminUsers extends GrampsjsViewUserManagement {
  static get properties() {
    return {
      tree: {type: String},
      _treeNames: {state: true},
    }
  }

  constructor() {
    super()
    this.tree = ''
    this._treeNames = {}
  }

  // Known from the start, unlike the own tree of the settings
  // eslint-disable-next-line class-methods-use-this
  get _canFetchUsers() {
    return true
  }

  get _usersUrl() {
    return adminUsersUrl(this.dbInfo, this.tree ? {tree: this.tree} : {})
  }

  get _registrationTree() {
    return this.tree
  }

  // eslint-disable-next-line class-methods-use-this
  get _personLink() {
    return false
  }

  // Without a tree, the API would add users to the own one
  get _newUserTree() {
    return {tree: this.tree}
  }

  get _lacksOwner() {
    return !!this.tree && this._loaded && !this.userData.some(isOwner)
  }

  get _listOptions() {
    return this.tree
      ? {
          nofiles: true,
          showempty: this._loaded,
          newRole: this._lacksOwner ? ROLE_OWNER : 0,
        }
      : {nocreate: true, trees: this._treeNames}
  }

  renderContent() {
    return html`
      ${this._renderRegistration()}
      ${this._lacksOwner
        ? html`<p style="max-width:40em;">
            ${this._(
              'This tree has no owner yet. Add a user with the role "Owner", who can then manage the tree and its users.'
            )}
          </p>`
        : ''}
      ${this._renderUsers()}
    `
  }

  updated(changed) {
    super.updated(changed)
    if (!this.tree && changed.has('active')) {
      this._fetchTreeNames()
    }
  }

  // Trees can be renamed or created between two visits of the page
  async _fetchTreeNames() {
    const res = await this.appState.apiGet('/api/trees/')
    if ('data' in res) {
      this._treeNames = Object.fromEntries(
        res.data.map(({id, name}) => [id, name])
      )
    }
  }
}

window.customElements.define(
  'grampsjs-view-admin-users',
  GrampsjsViewAdminUsers
)
