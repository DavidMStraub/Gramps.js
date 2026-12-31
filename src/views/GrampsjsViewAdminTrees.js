/*
The list of all family trees of a multi-tree server, for site admins
*/

import {css, html} from 'lit'

import '@material/web/button/filled-button.js'
import '@material/web/button/text-button.js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/menu/menu.js'
import '@material/web/menu/menu-item.js'
import '@material/web/textfield/filled-text-field.js'

import {
  mdiDotsVertical,
  mdiLock,
  mdiLockOpen,
  mdiPencil,
  mdiPlus,
} from '@mdi/js'

import {GrampsjsView} from './GrampsjsView.js'
import {getTreeId} from '../api.js'
import {
  adminUsersUrl,
  isDisabled,
  treeActions,
  treesWithOwners,
} from '../adminConsole.js'
import {
  STATUS_RULE,
  filterTrees,
  statusRule,
  treeFilterDefinitions,
} from '../treeFilters.js'
import {
  fireEvent,
  formatBytes,
  intlLocale,
  menuSelectionHandler,
} from '../util.js'
import '../components/GrampsjsCreateTreeDialog.js'
import '../components/GrampsjsFilters.js'
import '../components/GrampsjsIcon.js'
import '../components/GrampsjsTreeActions.js'
import '../components/GrampsjsTable.js'

const PAGE_SIZE = 20

// Trees with unknown usage come first
const usageSortValue = ({usage}) => usage ?? -1

const secondary = 'color:var(--grampsjs-text-secondary-color);'

export class GrampsjsViewAdminTrees extends GrampsjsView {
  static get styles() {
    return [
      super.styles,
      css`
        md-filled-text-field {
          width: 320px;
          max-width: 100%;
          margin-right: 8px;
        }

        .hidden-trees {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 4px;
          margin-top: 12px;
          font-size: 14px;
          color: var(--grampsjs-text-secondary-color);
        }

        grampsjs-table {
          margin-top: 20px;
        }

        .empty {
          margin: 15vh auto 0;
          max-width: 30em;
          text-align: center;
        }

        .empty p {
          margin-bottom: 24px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      // undefined until loaded; the users only name the owners
      _trees: {state: true},
      _users: {state: true},
      _search: {state: true},
      _rules: {state: true},
      // the tree whose menu is open
      _menuTree: {state: true},
    }
  }

  constructor() {
    super()
    this._trees = undefined
    this._users = undefined
    this._search = ''
    this._rules = []
    this._menuTree = null
    this._request = 0
  }

  firstUpdated() {
    super.firstUpdated()
    this._fetchData()
  }

  // Shows the trees as they are now whenever the page is opened again
  updated(changed) {
    super.updated(changed)
    if (changed.get('active') === false && this._trees) {
      this._fetchData()
    }
  }

  // The trees are shown as soon as they arrive, since a server with many trees
  // can take long to list the owners
  async _fetchData() {
    this._request += 1
    const request = this._request
    this.loading = true
    this.error = false
    await Promise.all([
      this._fetch('/api/trees/', request, data => {
        this._trees = data
      }),
      // owners, and admins who belong to a tree
      this._fetch(
        adminUsersUrl(this.appState.dbInfo, {role: '4,5'}),
        request,
        data => {
          this._users = data
        }
      ),
    ])
    if (request === this._request) {
      this.loading = false
    }
  }

  async _fetch(url, request, setData) {
    const res = await this.appState.apiGet(url)
    // a later request has the newer data
    if (request !== this._request) {
      return
    }
    if ('error' in res) {
      this.error = true
      this._errorMessage = res.error
    } else {
      setData(res.data)
    }
  }

  renderContent() {
    if (!this._trees) {
      return ''
    }
    return html`
      ${this._trees.length === 0 ? this._renderEmpty() : this._renderTrees()}
      <grampsjs-create-tree-dialog
        .appState="${this.appState}"
        ?canOwn="${!getTreeId()}"
        ?first="${this._trees.length === 0}"
        @tree:created="${this._handleCreated}"
      ></grampsjs-create-tree-dialog>
      <grampsjs-tree-actions
        .appState="${this.appState}"
        @tree:changed="${this._fetchData}"
      ></grampsjs-tree-actions>
    `
  }

  _renderCreateButton() {
    return html`<md-filled-button @click="${this._openDialog}">
      <grampsjs-icon
        slot="icon"
        path="${mdiPlus}"
        color="currentColor"
      ></grampsjs-icon>
      ${this._('Create tree')}
    </md-filled-button>`
  }

  _renderEmpty() {
    return html`<div class="empty">
      <p>
        ${this._(
          'There are no family trees on this server yet. Create the first one to get started.'
        )}
      </p>
      ${this._renderCreateButton()}
    </div>`
  }

  _renderTrees() {
    const trees = this._users
      ? treesWithOwners(this._trees, this._users)
      : this._trees
    const {shown, hidden} = filterTrees(trees, this._search, this._rules)
    return html`
      <grampsjs-filters
        .appState="${this.appState}"
        nogoql
        .definitions="${treeFilterDefinitions(s => this._(s))}"
        @filters:changed="${e => {
          this._rules = e.detail.localFilters
        }}"
      >
        <md-filled-text-field
          slot="leading"
          type="search"
          label="${this._('Search')}"
          .value="${this._search}"
          @input="${e => {
            this._search = e.target.value
          }}"
        ></md-filled-text-field>
        <span slot="trailing">${this._renderCreateButton()}</span>
      </grampsjs-filters>
      ${hidden > 0
        ? html`<div class="hidden-trees">
            ${this._('Disabled trees not shown: %s', this._format(hidden))}
            <md-text-button @click="${this._showDisabled}"
              >${this._('Show disabled trees')}</md-text-button
            >
          </div>`
        : ''}
      ${shown.length === 0 ? this._renderNoMatch() : this._renderTable(shown)}
    `
  }

  // While the owners are loading, a tree could still turn out to match
  _renderNoMatch() {
    return this.loading && !this._users
      ? ''
      : html`<p>${this._('No matching family trees.')}</p>`
  }

  _renderTable(trees) {
    const showStatus = trees.some(isDisabled)
    // equal values keep this order when the table sorts by another column
    const byName = [...trees].sort((a, b) => a.name.localeCompare(b.name))
    const rows = byName.map((tree, position) => [
      {tree, position},
      tree.owners,
      {usage: tree.usage_people, quota: tree.quota_people},
      {usage: tree.usage_media, quota: tree.quota_media},
      ...(showStatus ? [isDisabled(tree) ? 'Disabled' : ''] : []),
      tree,
    ])
    return html`<grampsjs-table
        .appState="${this.appState}"
        .columns="${this._columns(showStatus)}"
        .data="${rows}"
        sortable
        .sort="${0}"
        pageSize="${PAGE_SIZE}"
      ></grampsjs-table>
      ${this._renderMenu()}`
  }

  // One menu for all rows, shown at the button of the row it was opened from
  _renderMenu() {
    const actions = this._menuTree ? treeActions(this._menuTree) : []
    return html`<md-menu
      positioning="fixed"
      @close-menu="${menuSelectionHandler(item =>
        this._actions[item.dataset.action](this._menuTree)
      )}"
    >
      ${this._menuItems
        .filter(([action]) => actions.includes(action))
        .map(item => this._renderMenuItem(...item))}
    </md-menu>`
  }

  // Joining a tree is offered on its page only
  get _menuItems() {
    return [
      ['edit', this._('Edit tree'), mdiPencil],
      ['enable', this._('Enable tree'), mdiLockOpen],
      ['disable', this._('Disable tree'), mdiLock],
    ]
  }

  // eslint-disable-next-line class-methods-use-this
  _renderMenuItem(action, label, icon) {
    return html`<md-menu-item data-action="${action}">
      <grampsjs-icon
        slot="start"
        path="${icon}"
        color="currentColor"
      ></grampsjs-icon>
      <div slot="headline">${label}</div>
    </md-menu-item>`
  }

  _openMenu(e, tree) {
    const menu = this.renderRoot.querySelector('md-menu')
    if (menu.open && menu.anchorElement === e.currentTarget) {
      menu.close()
      return
    }
    this._menuTree = tree
    menu.anchorElement = e.currentTarget
    menu.show()
  }

  get _actions() {
    return this.renderRoot.querySelector('grampsjs-tree-actions')
  }

  // Both statuses, so that the trees shown so far stay
  _showDisabled() {
    this.renderRoot
      .querySelector('grampsjs-filters')
      .setRules(STATUS_RULE, [statusRule('enabled'), statusRule('disabled')])
  }

  _format(number) {
    return new Intl.NumberFormat(intlLocale(this.appState.i18n.lang)).format(
      number
    )
  }

  // Cells are rendered inside grampsjs-table, which the styles of this
  // component don't reach, hence the inline styles.
  _columns(showStatus) {
    return [
      {
        name: 'Name',
        sortValue: ({position}) => position,
        cardTitle: true,
        format: ({tree}) => this._renderName(tree),
      },
      {
        name: 'Owner',
        sortValue: owners => (owners?.[0] ?? '').toLocaleLowerCase(),
        format: owners => this._renderOwners(owners),
      },
      {
        name: 'Number of people',
        sortValue: usageSortValue,
        format: value => this._renderUsage(value, n => this._format(n)),
      },
      {
        name: 'Total size of media objects',
        sortValue: usageSortValue,
        format: value => this._renderUsage(value, formatBytes),
      },
      ...(showStatus
        ? [
            {
              name: 'Status',
              hideWhenEmpty: true,
              // enabled is the normal state, so only the exception is named
              format: status =>
                status
                  ? html`<span
                      style="color:var(--grampsjs-alert-error-font-color);"
                      >${this._(status)}</span
                    >`
                  : '',
            },
          ]
        : []),
      {
        name: '',
        sortable: false,
        cardActions: true,
        format: tree => this._renderMenuButton(tree),
      },
    ]
  }

  _renderMenuButton(tree) {
    return html`<md-icon-button
      aria-label="${this._('More options')}"
      @click="${e => this._openMenu(e, tree)}"
    >
      <grampsjs-icon
        path="${mdiDotsVertical}"
        height="20"
        width="20"
        color="var(--mdc-theme-secondary)"
      ></grampsjs-icon>
    </md-icon-button>`
  }

  _renderName(tree) {
    const small = `font-size:13px;font-weight:400;${secondary}`
    return html`<span style="display:flex;flex-direction:column;">
      <span style="font-weight:500;"
        ><a href="/admin/trees/${tree.id}">${tree.name}</a> ${tree.id ===
        getTreeId()
          ? html`<span style="${small}">${this._('Your tree')}</span>`
          : ''}</span
      >
      <span style="${small}overflow-wrap:anywhere;">${tree.id}</span>
    </span>`
  }

  // Without a list, the owners could not be loaded
  _renderOwners(owners) {
    if (!owners) {
      return ''
    }
    return owners.length > 0
      ? owners.join(', ')
      : html`<span style="${secondary}">${this._('No owner')}</span>`
  }

  // The usage is unknown until the server has first counted it
  // eslint-disable-next-line class-methods-use-this
  _renderUsage({usage, quota}, format) {
    const used =
      usage === null || usage === undefined
        ? html`<span style="${secondary}">–</span>`
        : format(usage)
    return quota === null || quota === undefined
      ? used
      : html`${used} <span style="${secondary}">/&nbsp;${format(quota)}</span>`
  }

  _openDialog() {
    this.renderRoot.querySelector('grampsjs-create-tree-dialog').show()
  }

  _handleCreated(e) {
    const {own, error, treeId} = e.detail
    if (own) {
      fireEvent(this, 'tree:joined')
      return
    }
    if (error) {
      // the tree exists, but is not the user's own
      fireEvent(this, 'grampsjs:error', {message: error})
    } else {
      fireEvent(this, 'grampsjs:notification', {
        message: this._('Tree created'),
      })
    }
    // where it can get an owner
    fireEvent(this, 'nav', {path: `admin/trees/${treeId}`})
  }
}

window.customElements.define(
  'grampsjs-view-admin-trees',
  GrampsjsViewAdminTrees
)
