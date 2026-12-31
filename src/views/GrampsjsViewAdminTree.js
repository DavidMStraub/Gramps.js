/*
The page of a single family tree in the server administration: its limits,
its users, and whether they can sign in. It does not open the tree itself.
*/

import {css, html} from 'lit'
import {keyed} from 'lit/directives/keyed.js'

import '@material/web/button/filled-button.js'
import '@material/web/button/outlined-button.js'
import {mdiAccountCheckOutline, mdiPencil} from '@mdi/js'

import {GrampsjsView} from './GrampsjsView.js'
import './GrampsjsViewAdminUsers.js'
import '../components/GrampsjsIcon.js'
import '../components/GrampsjsTreeActions.js'
import '../components/GrampsjsTreeQuotas.js'
import {isDisabled, treeActions} from '../adminConsole.js'
import {getTreeId} from '../api.js'
import {fireEvent} from '../util.js'

export class GrampsjsViewAdminTree extends GrampsjsView {
  static get styles() {
    return [
      super.styles,
      css`
        h2 {
          margin: 0 0 4px;
          overflow-wrap: anywhere;
        }

        .secondary {
          font-size: 14px;
          color: var(--grampsjs-text-secondary-color);
          overflow-wrap: anywhere;
        }

        .disabled {
          color: var(--grampsjs-alert-error-font-color);
        }

        .actions {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin: 20px 0;
        }

        grampsjs-view-admin-users {
          margin: 24px 0 0;
        }
      `,
    ]
  }

  static get properties() {
    return {
      treeId: {type: String},
      _tree: {state: true},
    }
  }

  constructor() {
    super()
    this.treeId = ''
    this._tree = null
    this._request = 0
  }

  // Renders once more when left, without the parts that load data
  shouldUpdate(changed) {
    return this.active || changed.has('active')
  }

  updated(changed) {
    super.updated(changed)
    if (this.active && (changed.has('active') || changed.has('treeId'))) {
      this._fetchData()
    }
  }

  async _fetchData() {
    this._request += 1
    const request = this._request
    if (this._tree?.id !== this.treeId) {
      this._tree = null
    }
    this._fireTitle()
    this.error = false
    const res = await this.appState.apiGet(
      `/api/trees/${encodeURIComponent(this.treeId)}`
    )
    if (request !== this._request) {
      return
    }
    if ('error' in res) {
      this.error = true
      this._errorMessage = res.error
      return
    }
    this._tree = res.data
    this._fireTitle()
  }

  // The app bar names the tree
  _fireTitle() {
    fireEvent(this, 'page-title:changed', {
      page: 'admin',
      pageId: 'trees',
      title: this._tree?.name ?? '',
    })
  }

  renderContent() {
    if (!this.active || !this._tree) {
      return ''
    }
    const tree = this._tree
    return html`
      <h2>${tree.name}</h2>
      <div class="secondary">${tree.id}</div>
      ${tree.id === getTreeId()
        ? html`<div class="secondary">${this._('Your tree')}</div>`
        : ''}
      ${isDisabled(tree)
        ? html`<p class="disabled">
            ${this._('This tree is disabled. Its users cannot sign in.')}
          </p>`
        : ''}
      <div class="actions">${this._renderButtons(tree)}</div>
      ${
        // new once the tree has loaded again, as its limits may have changed
        keyed(
          tree,
          html`<grampsjs-tree-quotas
            .appState="${this.appState}"
            treeId="${tree.id}"
          ></grampsjs-tree-quotas>`
        )
      }
      ${keyed(
        tree.id,
        html`<grampsjs-view-admin-users
          active
          tree="${tree.id}"
          .appState="${this.appState}"
          .dbInfo="${this.appState.dbInfo}"
        ></grampsjs-view-admin-users>`
      )}
      <grampsjs-tree-actions
        .appState="${this.appState}"
        @tree:changed="${this._fetchData}"
      ></grampsjs-tree-actions>
    `
  }

  _renderButtons(tree) {
    const actions = treeActions(tree)
    return html`
      <md-outlined-button @click="${() => this._actions.edit(tree)}">
        <grampsjs-icon
          slot="icon"
          path="${mdiPencil}"
          color="currentColor"
        ></grampsjs-icon>
        ${this._('Edit tree')}
      </md-outlined-button>
      ${actions.includes('own')
        ? html`<md-outlined-button
            id="own"
            @click="${() => this._actions.own(tree)}"
          >
            <grampsjs-icon
              slot="icon"
              path="${mdiAccountCheckOutline}"
              color="currentColor"
            ></grampsjs-icon>
            ${this._('Make it my own tree')}
          </md-outlined-button>`
        : ''}
      ${actions.includes('enable')
        ? html`<md-filled-button
            id="enable"
            @click="${() => this._actions.enable(tree)}"
            >${this._('Enable tree')}</md-filled-button
          >`
        : ''}
      ${actions.includes('disable')
        ? html`<md-outlined-button
            id="disable"
            @click="${() => this._actions.disable(tree)}"
            >${this._('Disable tree')}</md-outlined-button
          >`
        : ''}
    `
  }

  get _actions() {
    return this.renderRoot.querySelector('grampsjs-tree-actions')
  }
}

window.customElements.define('grampsjs-view-admin-tree', GrampsjsViewAdminTree)
