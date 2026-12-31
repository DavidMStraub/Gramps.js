import {html, css, LitElement} from 'lit'

import '@material/web/dialog/dialog.js'
import '@material/web/button/text-button.js'
import '@material/web/button/filled-button.js'
import '@material/web/select/filled-select.js'
import '@material/web/select/select-option.js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/button/outlined-button.js'
import '@material/web/menu/menu.js'
import '@material/web/menu/menu-item.js'
import '@material/web/divider/divider.js'

import {
  mdiAccount,
  mdiAccountMultiplePlus,
  mdiAccountPlus,
  mdiCallMerge,
  mdiDeleteForever,
  mdiDotsVertical,
  mdiDownload,
  mdiEmailFastOutline,
  mdiPencil,
} from '@mdi/js'

import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {userRoles} from './GrampsjsFormUser.js'
import {fireEvent, menuSelectionHandler} from '../util.js'
import {personName} from '../personName.js'
import {mergeTargets} from '../userMerge.js'
import {canLinkInTree} from '../userPersonLink.js'
import {userInitials} from '../userInitials.js'
import {linkedProviderNames} from '../userSignIn.js'
import {filterUsers, isPending, userFilterDefinitions} from '../userFilters.js'

import './GrampsjsFilters.js'
import './GrampsjsImg.js'
import './GrampsjsObjectLink.js'
import './GrampsjsTable.js'
import './GrampsjsTooltip.js'
import './GrampsjsIcon.js'
import './GrampsjsHelpButton.js'

// The users shown at once: a server can have thousands of them
const PAGE_SIZE = 50

export class GrampsjsUsers extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        /* the size of the titles of the collapsible sections above, so the
           three sections of the page read as one level */
        h3 {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        /* the size and weight of the titles of the collapsible sections
           above, so the three sections of the page read as one level */
        h3.section-title {
          font-size: 1.5em;
          font-weight: 500;
        }

        .count {
          font-size: 14px;
          font-weight: var(--grampsjs-font-weight-body);
          line-height: 22px;
          padding: 0 9px;
          border-radius: 11px;
          background-color: var(--grampsjs-tonal-color);
          color: var(--grampsjs-on-tonal-color);
        }

        /* the labelled actions of a section, like the backups' */
        .actions {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
        }

        grampsjs-filters {
          display: block;
          margin-top: 20px;
        }

        /* more space after the pending accounts, so that the filters read
           as part of the list below them */
        /* the heading belongs to the table right below it */
        h3.pending {
          margin-bottom: 8px;
        }

        h3.pending + grampsjs-table {
          margin-top: 0;
        }

        h3.pending + grampsjs-table + grampsjs-filters {
          margin-top: 48px;
        }

        /* the space the object lists leave between filters and table */
        grampsjs-table {
          margin-top: 20px;
        }

        md-menu-item.delete {
          --md-menu-item-label-text-color: var(
            --grampsjs-alert-error-font-color
          );
          color: var(--grampsjs-alert-error-font-color);
        }

        #downloadanchor {
          display: none;
        }
      `,
    ]
  }

  static get properties() {
    return {
      data: {type: Array},
      dialogContent: {type: String},
      ismulti: {type: Boolean},
      canmerge: {type: Boolean},
      canwelcome: {type: Boolean},
      ownName: {type: String},
      personlink: {type: Boolean},
      ownTree: {type: String},
      people: {type: Object},
      // the sign-in providers of the server, see linkedProviderNames
      providers: {type: Array},
      // the names of the trees by ID, to show the tree of each user
      trees: {type: Object},
      // hides the buttons that add users
      nocreate: {type: Boolean},
      // hides the import and export of users
      nofiles: {type: Boolean},
      // whether to offer adding users when there are none
      showempty: {type: Boolean},
      // the role a new user has at first
      newRole: {type: Number},
      _downloadUrl: {type: String},
      _userData: {type: Array},
      // the rules of the filters, which all apply here
      _localFilters: {type: Array},
      // the user whose menu is open
      _menuUser: {type: String, state: true},
    }
  }

  constructor() {
    super()
    this.data = []
    this.dialogContent = ''
    this.ismulti = false
    this.canmerge = false
    this.canwelcome = false
    this.ownName = ''
    this.personlink = false
    this.ownTree = ''
    this.people = {}
    this.providers = []
    this.trees = null
    this.nocreate = false
    this.nofiles = false
    this.showempty = false
    this.newRole = 0
    this._mergeTarget = ''
    this._downloadUrl = ''
    this._userData = []
    this._localFilters = []
    this._menuUser = ''
  }

  // The users with a role; the pending ones have a list of their own
  get _filteredData() {
    return filterUsers(
      this.data.filter(user => !isPending(user)),
      this._localFilters,
      user => `${this._linkedPersonName(user)} ${this._treeName(user)}`
    )
  }

  render() {
    if (this.data.length === 0 && !this.showempty) {
      return html``
    }
    return html`
      ${this._renderHeading()} ${this.nocreate ? '' : this._renderButtons()}
      ${this._renderPending()}
      ${this.data.length > 0
        ? html`${this._renderFilters()} ${this._renderTable(this._filteredData)}`
        : ''}
      ${this._renderUserMenu()} ${this.dialogContent}
    `
  }

  // Disabled users wait for an owner to give them a role, and unconfirmed
  // ones may be spam to delete: both are dealt with here, while there are any
  _renderPending() {
    const pending = this.data.filter(isPending)
    if (pending.length === 0) {
      return ''
    }
    return html`<h3 class="pending">
        ${this._('Pending accounts')}
        <span class="count">${pending.length}</span>
        <grampsjs-help-button
          path="user-guide/registration/"
          .appState="${this.appState}"
        ></grampsjs-help-button>
      </h3>
      ${this._renderTable(pending)}`
  }

  _renderTable(users) {
    // the table sorts the rows itself, so each cell holds what it sorts by
    const data = users.map((user, index) => [
      user,
      user.email || '',
      user.role,
      ...(this._showSignIns
        ? [linkedProviderNames(user, this.providers).join(', ')]
        : []),
      ...(this.personlink ? [this._linkedPerson(user)] : []),
      ...(this.trees ? [user] : []),
      {user, index},
    ])
    return html`<grampsjs-table
      .appState="${this.appState}"
      .columns="${this._columns}"
      .data="${data}"
      sortable
      .sort="${0}"
      pageSize="${PAGE_SIZE}"
    ></grampsjs-table>`
  }

  // The name of the user's tree, or its ID until the names have loaded
  _treeName(user) {
    return this.trees && user.tree ? this.trees[user.tree] ?? user.tree : ''
  }

  _renderTree(user) {
    return user.tree
      ? html`<a href="/admin/trees/${user.tree}">${this._treeName(user)}</a>`
      : ''
  }

  // Only servers with sign-in providers can have linked accounts
  get _showSignIns() {
    return (
      this.providers.length > 0 ||
      this.data.some(user => user.oidc_accounts?.length)
    )
  }

  // Cells are rendered inside grampsjs-table, which the styles of this
  // component don't reach, hence the inline styles.
  get _columns() {
    const lower = value => (value || '').toLocaleLowerCase()
    return [
      {
        name: 'Name',
        cardTitle: true,
        format: user => this._renderUser(user),
        sortValue: user => lower(user.full_name || user.name),
      },
      {
        name: 'E-mail',
        // a link that opens the mail program, as in the researcher details
        format: email =>
          email ? html`<a href="mailto:${email}">${email}</a>` : '',
        sortValue: lower,
        hideWhenEmpty: true,
      },
      {
        name: 'Role',
        format: role => this._renderRole(role),
      },
      ...(this._showSignIns
        ? [
            {
              name: 'Linked sign-in methods',
              sortValue: lower,
              hideWhenEmpty: true,
            },
          ]
        : []),
      ...(this.personlink
        ? [
            {
              name: 'Person',
              format: person => this._renderPerson(person),
              sortValue: person => lower(person ? personName(person) : ''),
              hideWhenEmpty: true,
            },
          ]
        : []),
      ...(this.trees
        ? [
            {
              name: 'Family Tree',
              format: user => this._renderTree(user),
              sortValue: user => lower(this._treeName(user)),
            },
          ]
        : []),
      {
        name: '',
        sortable: false,
        cardActions: true,
        format: ({user, index}) => this._renderActions(user, index),
      },
    ]
  }

  // The picture and name of the user, with the username below
  _renderUser(user) {
    const isOwn = !!this.ownName && user.name === this.ownName
    return html`<span
      style="display:inline-flex;align-items:center;gap:12px;max-width:100%;"
    >
      ${this._renderAvatar(user)}
      <span style="display:flex;flex-direction:column;min-width:0;">
        <span style="font-weight:500;"
          >${user.full_name || user.name}${isOwn
            ? html` <span
                style="font-weight:400;color:var(--grampsjs-text-secondary-color);"
                >${this._('(you)')}</span
              >`
            : ''}</span
        >
        ${user.full_name
          ? html`<span
              style="font-size:13px;color:var(--grampsjs-text-secondary-color);"
              >${user.name}</span
            >`
          : ''}
      </span>
    </span>`
  }

  // The picture of the linked person, or the initials of the user. The
  // classes come from the shared styles of grampsjs-table, which renders it.
  _renderAvatar(user) {
    const media = this._linkedPerson(user)?.media_list?.[0]
    if (media?.ref) {
      return html`<grampsjs-img
        handle="${media.ref}"
        .rect="${media.rect || []}"
        circle
        square
        size="40"
        mime=""
        fallbackIcon="${mdiAccount}"
        style="flex:none;width:40px;height:40px;"
      ></grampsjs-img>`
    }
    return html`<span class="text-avatar" aria-hidden="true"
      >${userInitials(user)}</span
    >`
  }

  // Disabled and unconfirmed accounts are greyed out
  _renderRole(role) {
    const label = this._(userRoles[role])
    if (role < 0) {
      return html`<span style="color:var(--grampsjs-text-secondary-color);"
        >${label}</span
      >`
    }
    return label
  }

  // Editing changes the user's details; the other actions, which act on the
  // account itself, are in the menu
  _renderActions(user, index) {
    return html`<span style="display:inline-flex;white-space:nowrap;">
      <md-icon-button
        class="edit"
        aria-label="${this._('Edit user')}"
        @click="${e => this._handleEditClick(e, user.name)}"
        id="button-edit-${index}"
      >
        <grampsjs-icon
          path="${mdiPencil}"
          height="20"
          width="20"
          color="var(--mdc-theme-secondary)"
        ></grampsjs-icon>
      </md-icon-button>
      <grampsjs-tooltip for="button-edit-${index}" .appState="${this.appState}">
        ${this._('Edit user')}
      </grampsjs-tooltip>
      <md-icon-button
        class="more"
        aria-label="${this._('More options')}"
        @click="${e => this._openUserMenu(e, user.name)}"
        id="button-more-${index}"
      >
        <grampsjs-icon
          path="${mdiDotsVertical}"
          height="20"
          width="20"
          color="var(--mdc-theme-secondary)"
        ></grampsjs-icon>
      </md-icon-button>
      <grampsjs-tooltip for="button-more-${index}" .appState="${this.appState}">
        ${this._('More options')}
      </grampsjs-tooltip>
    </span>`
  }

  // One menu for all rows, shown at the button of the row it was opened from
  _renderUserMenu() {
    const user = this.data.find(el => el.name === this._menuUser)
    const items = [
      ...(this._canWelcome(user)
        ? [
            html`<md-menu-item data-action="welcome">
              <grampsjs-icon
                slot="start"
                path="${mdiEmailFastOutline}"
                color="currentColor"
              ></grampsjs-icon>
              <div slot="headline">${this._('Send welcome e-mail')}</div>
            </md-menu-item>`,
          ]
        : []),
      ...(this._canMerge(user)
        ? [
            html`<md-menu-item data-action="merge">
              <grampsjs-icon
                slot="start"
                path="${mdiCallMerge}"
                color="currentColor"
              ></grampsjs-icon>
              <div slot="headline">${this._('Merge into…')}</div>
            </md-menu-item>`,
          ]
        : []),
    ]
    return html`<md-menu
      id="user-menu"
      positioning="fixed"
      @close-menu="${menuSelectionHandler(item =>
        this._selectUserMenuItem(item)
      )}"
    >
      ${items}
      ${items.length > 0
        ? html`<md-divider role="separator"></md-divider>`
        : ''}
      <md-menu-item data-action="delete" class="delete">
        <grampsjs-icon
          slot="start"
          path="${mdiDeleteForever}"
          color="currentColor"
        ></grampsjs-icon>
        <div slot="headline">${this._('Delete user')}</div>
      </md-menu-item>
    </md-menu>`
  }

  _openUserMenu(e, username) {
    const menu = this.renderRoot.querySelector('#user-menu')
    if (menu.open && menu.anchorElement === e.currentTarget) {
      menu.close()
      return
    }
    this._menuUser = username
    menu.anchorElement = e.currentTarget
    menu.show()
  }

  _selectUserMenuItem(item) {
    const username = this._menuUser
    switch (item.dataset?.action) {
      case 'welcome':
        this._handleWelcomeClick(username)
        break
      case 'merge':
        this._handleMergeClick(username)
        break
      case 'delete':
        this._handleDeleteClick(null, username)
        break
      default:
    }
  }

  _canLinkPerson(user) {
    return this.personlink && canLinkInTree(user, this.ownTree, this.ismulti)
  }

  _linkedPerson(user) {
    return this._canLinkPerson(user)
      ? this.people[user.person_handle] ?? null
      : null
  }

  _linkedPersonName(user) {
    const person = this._linkedPerson(user)
    return person ? personName(person) : ''
  }

  _renderPerson(person) {
    if (!person) {
      return ''
    }
    // the link of the other lists, with the hover preview of the person
    return html`<grampsjs-object-link
      object-type="person"
      gramps-id="${person.gramps_id}"
      >${personName(person)}</grampsjs-object-link
    >`
  }

  // The number of users and the help next to the heading, as in the other
  // settings sections
  _renderHeading() {
    return html`<h3 class="section-title">
      ${this._('Users')}
      <span class="count">${this.data.length}</span>
      <grampsjs-help-button
        path="administration/users/"
        .appState="${this.appState}"
      ></grampsjs-help-button>
    </h3>`
  }

  _renderButtons() {
    return html`
      <div class="actions">
        <md-outlined-button @click="${this._handleAddClick}">
          <grampsjs-icon
            slot="icon"
            path="${mdiAccountPlus}"
            color="currentColor"
          ></grampsjs-icon>
          ${this._('Add a new user')}
        </md-outlined-button>
        ${this.nofiles ? '' : this._renderFileButtons()}
      </div>
    `
  }

  _renderFileButtons() {
    return html`
      <md-outlined-button @click="${this._handleImportClick}">
        <grampsjs-icon
          slot="icon"
          path="${mdiAccountMultiplePlus}"
          color="currentColor"
        ></grampsjs-icon>
        ${this._('Import')}
      </md-outlined-button>
      <md-outlined-button @click="${this._handleExportClick}">
        <grampsjs-icon
          slot="icon"
          path="${mdiDownload}"
          color="currentColor"
        ></grampsjs-icon>
        ${this._('Export')}
      </md-outlined-button>
      <a
        download="grampsweb-export-users.json"
        href="${this._downloadUrl}"
        id="downloadanchor"
        aria-hidden="true"
      ></a>
    `
  }

  _renderFilters() {
    return html`
      <grampsjs-filters
        .appState="${this.appState}"
        nogoql
        .definitions="${userFilterDefinitions(str => this._(str))}"
        @filters:changed="${e => {
          this._localFilters = e.detail.localFilters ?? []
        }}"
      ></grampsjs-filters>
    `
  }

  _handleEditClick(e, username) {
    this.dialogContent = this._editUserDialog(username)
    this._openDialog()
  }

  _handleDeleteClick(e, username) {
    this.dialogContent = this._deleteUserDialog(username)
    this._openDialog()
  }

  _handleAddClick() {
    this.dialogContent = this._addUserDialog()
    this._openDialog()
  }

  _openDialog() {
    const dialog = this.shadowRoot.querySelector('md-dialog')
    if (dialog !== null) {
      dialog.show()
    }
  }

  _handleImportClick() {
    this._userData = []
    this.dialogContent = this._importUsersDialog()
    this._openDialog()
  }

  async _handleExportClick() {
    this._downloadUrl = ''
    const blob = new Blob([JSON.stringify(this.data)], {
      type: 'application/json',
    })
    this._downloadUrl = URL.createObjectURL(blob)
  }

  _importUsersDialog() {
    return html`
      <md-dialog open @cancel="${e => e.preventDefault()}">
        <span slot="headline">${this._('Import user accounts')}</span>
        <div slot="content">
          <grampsjs-form-upload
            accept=".json"
            filename
            @formdata:changed="${this._handleUploadChanged}"
          ></grampsjs-form-upload>
        </div>
        <div slot="actions">
          <md-text-button @click="${this._handleDialogCancel}">
            ${this._('Cancel')}
          </md-text-button>
          <md-filled-button
            ?disabled="${this._userData.length === 0}"
            @click="${this._handleUpload}"
          >
            ${this._('Import')}
          </md-filled-button>
        </div>
      </md-dialog>
    `
  }

  async _handleUploadChanged() {
    const uploadForm = this.shadowRoot.querySelector('grampsjs-form-upload')
    try {
      const data = await uploadForm.readAsJson()
      this._processUserData(data)
    } catch {
      uploadForm.reset()
      fireEvent(this, 'grampsjs:error', {
        message: this._('Error parsing JSON file'),
      })
      return
    }
    this.dialogContent = this._importUsersDialog()
  }

  _processUserData(data) {
    const processedData = data
      .map(user => ({
        name: user.name,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
      }))
      .filter(user => !!user.name)
    this._userData = processedData
  }

  async _handleUpload() {
    const uploadForm = this.shadowRoot.querySelector('grampsjs-form-upload')
    fireEvent(this, 'user:added-multiple', this._userData)
    uploadForm.reset()
    this.dialogContent = ''
  }

  _handleDialogCancel() {
    const uploadForm = this.shadowRoot.querySelector('grampsjs-form-upload')
    uploadForm.reset()
    this.dialogContent = ''
  }

  _startDownload() {
    this.shadowRoot.querySelector('#downloadanchor').click()
    URL.revokeObjectURL(this._downloadUrl)
    this._downloadUrl = ''
  }

  _editUserDialog(username) {
    const [user] = this.data.filter(el => el.name === username)
    return html`
      <md-dialog open @cancel="${e => e.preventDefault()}">
        <span slot="headline">${this._('Edit user')} &ndash; ${username}</span>
        <div slot="content">
          <grampsjs-form-user
            .data="${user}"
            .appState="${this.appState}"
            ?ismulti="${this.ismulti}"
            ?personLink="${this._canLinkPerson(user)}"
          ></grampsjs-form-user>
        </div>
        <div slot="actions">
          <md-text-button
            @click="${() => {
              this.dialogContent = ''
            }}"
          >
            ${this._('Cancel')}
          </md-text-button>
          <md-filled-button @click="${this._handleSave}">
            ${this._('_Save')}
          </md-filled-button>
        </div>
      </md-dialog>
    `
  }

  // A new link, e.g. after the first one expired. The API refuses users
  // with a higher role than the own one.
  _canWelcome(user) {
    if (!this.canwelcome || !user?.email || user.name === this.ownName) {
      return false
    }
    const ownUser = this.data.find(el => el.name === this.ownName)
    return !ownUser || user.role <= ownUser.role
  }

  _handleWelcomeClick(username) {
    fireEvent(this, 'user:welcome', username)
    this.dialogContent = ''
  }

  // Not for the own user, whom the API refuses to merge away.
  _canMerge(user) {
    return (
      this.canmerge &&
      !!user &&
      user.name !== this.ownName &&
      mergeTargets(this.data, user, this.ismulti).length > 0
    )
  }

  _handleMergeClick(username) {
    this.showMergeDialog(username, '')
  }

  // Also used to confirm a merge again after signing in through a provider.
  showMergeDialog(source, target) {
    const [user] = this.data.filter(el => el.name === source)
    if (!this._canMerge(user)) {
      return
    }
    const targets = mergeTargets(this.data, user, this.ismulti)
    this._mergeTarget = targets.some(t => t.name === target) ? target : ''
    this.dialogContent = this._mergeUserDialog(source)
  }

  _mergeUserDialog(username) {
    const [user] = this.data.filter(el => el.name === username)
    const targets = mergeTargets(this.data, user, this.ismulti)
    return html`
      <md-dialog open @cancel="${e => e.preventDefault()}">
        <span slot="headline"
          >${this._('Merge into…')} &ndash; ${username}</span
        >
        <div slot="content">
          <p>
            <md-filled-select
              label="${this._('Username: ').replace(':', '')}"
              style="width: 100%;"
              positioning="fixed"
              .value="${this._mergeTarget}"
              @change="${e => {
                this._mergeTarget = e.target.value
                this.dialogContent = this._mergeUserDialog(username)
              }}"
            >
              ${targets.map(
                target => html`
                  <md-select-option value="${target.name}">
                    <div slot="headline">${target.name}</div>
                    ${target.full_name
                      ? html`<div slot="supporting-text">
                          ${target.full_name}
                        </div>`
                      : ''}
                  </md-select-option>
                `
              )}
            </md-filled-select>
          </p>
          <p>
            ${this._(
              'User "%s" will be deleted. Their linked sign-in methods, access tokens and edit history move to the selected user, who keeps their own calendar link if they have one.',
              username
            )}
          </p>
          <p>${this._('This action cannot be undone.')}</p>
        </div>
        <div slot="actions">
          <md-text-button
            @click="${() => {
              this.dialogContent = ''
            }}"
          >
            ${this._('Cancel')}
          </md-text-button>
          <md-filled-button
            ?disabled="${!this._mergeTarget}"
            @click="${() => this._handleMerge(username)}"
          >
            ${this._('Merge')}
          </md-filled-button>
        </div>
      </md-dialog>
    `
  }

  _handleMerge(source) {
    fireEvent(this, 'user:merge', {source, target: this._mergeTarget})
    this.dialogContent = ''
  }

  _deleteUserDialog(username) {
    return html`
      <md-dialog open @cancel="${e => e.preventDefault()}">
        <div slot="content">
          <div>
            ${this._('Do you really want to delete user "%s"?', username)}
          </div>
          <div>${this._('This action cannot be undone.')}</div>
        </div>
        <div slot="actions">
          <md-text-button
            @click="${() => {
              this.dialogContent = ''
            }}"
          >
            ${this._('Cancel')}
          </md-text-button>
          <md-text-button @click="${() => this._handleDelete(username)}">
            ${this._('_Delete')}
          </md-text-button>
        </div>
      </md-dialog>
    `
  }

  _addUserDialog() {
    return html`
      <md-dialog open @cancel="${e => e.preventDefault()}">
        <span slot="headline">${this._('Add a new user')}</span>
        <div slot="content">
          <grampsjs-form-user
            newUser
            .data="${{role: this.newRole}}"
            .appState="${this.appState}"
            ?ismulti="${this.ismulti}"
            ?canwelcome="${this.canwelcome}"
            ?personLink="${this.personlink}"
          ></grampsjs-form-user>
        </div>
        <div slot="actions">
          <md-text-button
            @click="${() => {
              this.dialogContent = ''
            }}"
          >
            ${this._('Cancel')}
          </md-text-button>
          <md-filled-button @click="${this._handleSave}">
            ${this._('_Save')}
          </md-filled-button>
        </div>
      </md-dialog>
    `
  }

  _handleSave() {
    const form = this.shadowRoot.querySelector('grampsjs-form-user')
    if (form !== null) {
      const existingUser = this.data
        .map(user => user.name)
        .includes(form.data.name)
      // the API would create the user, but nobody could sign in as them
      if (
        !existingUser &&
        form.welcome &&
        (!form.data.email || !form.isEmailValid())
      ) {
        fireEvent(this, 'grampsjs:error', {
          message: this._('Invalid E-mail address'),
        })
        return
      }
      fireEvent(
        this,
        existingUser ? 'user:updated' : 'user:added',
        existingUser ? form.data : {...form.data, welcome: form.welcome}
      )
      this.dialogContent = ''
    }
  }

  _handleDelete(username) {
    fireEvent(this, 'user:deleted', username)
    this.dialogContent = ''
  }

  updated(changed) {
    if (changed.has('_downloadUrl') && this._downloadUrl) {
      this._startDownload()
    }
  }
}

window.customElements.define('grampsjs-users', GrampsjsUsers)
