import {css, html} from 'lit'
import {keyed} from 'lit/directives/keyed.js'

import {GrampsjsView} from './GrampsjsView.js'
import {buttonColorStyles} from '../SharedStyles.js'
import '../components/GrampsjsCollapsibleSection.js'
import '../components/GrampsjsBackups.js'
import '../components/GrampsjsResearcher.js'
import '../components/GrampsjsMediaFileStatus.js'
import '../components/GrampsjsMediaStatus.js'
import '../components/GrampsjsDeleteAll.js'
import '../components/GrampsjsRelogin.js'
import '../components/GrampsjsTaskProgressIndicator.js'
import '../components/GrampsjsTreeQuotas.js'
import '../components/GrampsjsHelpButton.js'

import {fireEvent, makeHandle} from '../util.js'
import {dispatchErrorMessage} from '../taskResponse.js'
import {isTaskActive} from '../appState.js'
import {
  TREE_CONFIG_APP_TITLE,
  TREE_CONFIG_PRIMARY_COLOR,
  TREE_CONFIG_SECONDARY_COLOR,
  TREE_CONFIG_HOME_PAGE_NOTE,
  TREE_CONFIG_HOME_PAGE_IMAGE,
} from '../api.js'
import {DEFAULT_PRIMARY, DEFAULT_SECONDARY} from '../theme.js'
import {
  mdiAlertCircle,
  mdiAlertOutline,
  mdiCheckCircle,
  mdiDeleteForever,
  mdiDownload,
  mdiPlus,
  mdiUpload,
} from '@mdi/js'
import '../components/GrampsjsIcon.js'
import '../components/GrampsjsFormUpload.js'
import '../components/GrampsjsFormSelectObject.js'
import '../components/GrampsjsTagsManager.js'
import '../components/GrampsjsObjectLink.js'
import '../components/GrampsjsTable.js'
import '@material/web/dialog/dialog.js'
import '@material/web/button/text-button.js'
import '@material/web/button/filled-button.js'
import '@awesome.me/webawesome/dist/components/color-picker/color-picker.js'
import '@material/web/button/outlined-button.js'
import '@material/web/textfield/filled-text-field.js'
import '@material/web/switch/switch.js'
import {
  verifyOptionsFromSettings,
  verifyOptionsToSettings,
} from '../verifyOptions.js'

export class GrampsjsViewAdminSettings extends GrampsjsView {
  static get styles() {
    return [
      super.styles,
      buttonColorStyles,
      css`
        .pre {
          white-space: pre-line;
        }

        .danger-zone {
          font-size: 16px;
          padding: 0 1.4em;
          border: 1px solid var(--grampsjs-alert-error-font-color);
          border-radius: 8px;
        }

        .danger-zone-row {
          padding: 0.8em 0;
        }

        .danger-zone-row + .danger-zone-row {
          border-top: 1px solid var(--grampsjs-alert-error-font-color);
        }

        .danger-zone-row p.first-control {
          margin-top: 0;
          padding-top: 1.6em;
        }

        .danger-button {
          --grampsjs-button-color: var(--grampsjs-alert-error-font-color);
        }

        .danger-zone p {
          margin: 0.4em 0;
        }

        .settings-text-field {
          width: 100%;
          max-width: 30em;
        }

        h3 {
          font-size: 1.1em;
          font-weight: 500;
          margin: 2em 0 0.5em;
        }

        h4 {
          font-size: 1em;
          font-weight: 500;
          margin: 1.5em 0 0.5em;
        }

        .bold {
          font-weight: 500;
        }

        grampsjs-icon.status {
          width: 18px;
          height: 18px;
          margin-right: 5px;
        }

        .small {
          font-size: 16px;
        }

        .color-pickers {
          display: flex;
          flex-wrap: wrap;
          gap: 1.5em;
          margin-bottom: 0.5em;
        }

        .color-row {
          display: flex;
          align-items: center;
          gap: 1em;
        }

        .color-label {
          font-size: 14px;
          min-width: 8em;
        }

        @media (max-width: 600px) {
          wa-color-picker {
            --grid-width: min(200px, 60vw);
            --grid-height: min(140px, 42vw);
          }
        }

        .verify-options {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(18em, 1fr));
          gap: 0.75em 1.5em;
          margin: 0.5em 0 1.5em;
        }

        .verify-option-field {
          width: 100%;
        }

        .verify-bool-options {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5em 2em;
          margin: 0.75em 0 1.5em;
        }

        .verify-option-bool {
          display: flex;
          align-items: center;
          gap: 0.6em;
        }

        .verify-option-bool md-switch {
          --md-switch-track-height: 22px;
          --md-switch-track-width: 38px;
          --md-switch-handle-height: 16px;
          --md-switch-handle-width: 16px;
          --md-switch-selected-handle-height: 16px;
          --md-switch-selected-handle-width: 16px;
          --md-switch-pressed-handle-height: 18px;
          --md-switch-pressed-handle-width: 18px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      _userInfo: {type: Object},
      _repairResults: {type: Object},
      _verifyResults: {type: Array},
      _verifyLoading: {type: Boolean},
      _verifyOptionsResets: {type: Number},
      _buttonUpdateSearchDisabled: {type: Boolean},
      _treeName: {type: String},
      _primaryColor: {type: String},
      _secondaryColor: {type: String},
      _importDialogOpen: {type: Boolean},
      _importFileReady: {type: Boolean},
      _homePageNoteGrampsId: {},
      _homePageImageGrampsId: {},
      _tags: {type: Array},
    }
  }

  constructor() {
    super()
    this._userInfo = {}
    // Non-reactive: the action to retry after a successful relogin.
    this._pendingAction = null
    this._repairResults = {}
    this._verifyResults = null
    this._verifyLoading = false
    this._verifyOptionsResets = 0
    this._buttonUpdateSearchDisabled = false
    this._treeName = ''
    this._primaryColor = DEFAULT_PRIMARY
    this._secondaryColor = DEFAULT_SECONDARY
    this._importDialogOpen = false
    this._importFileReady = false
    // null while loading, false if the object could not be loaded
    this._homePageNoteGrampsId = null
    this._homePageImageGrampsId = null
    this._tags = []
    this._boundHandleTasksChanged = () => this.requestUpdate()
  }

  connectedCallback() {
    super.connectedCallback()
    window.addEventListener('tasks:changed', this._boundHandleTasksChanged)
  }

  disconnectedCallback() {
    window.removeEventListener('tasks:changed', this._boundHandleTasksChanged)
    super.disconnectedCallback()
  }

  // Whether a search index build runs, started here or by the API
  _searchReindexRunning() {
    return (this.appState?.getActiveTasks?.() ?? []).some(
      task => task.taskName === 'searchReindexFull' && isTaskActive(task)
    )
  }

  renderContent() {
    return html`
      <p style="margin-top: 2.5em;">
        ${this._('Changes here affect all users of this tree.')}
      </p>

      <grampsjs-collapsible-section
        heading="${this._('Data')}"
        description="${this._(
          'Quotas, imports, media, and storage management'
        )}"
      >
        <grampsjs-tree-quotas
          .appState="${this.appState}"
        ></grampsjs-tree-quotas>
        ${this.appState.permissions.canImport
          ? html`
              <h3>${this._('Import')}</h3>
              <p>
                <a href="/import">${this._('Import Family Tree')}</a>
              </p>
            `
          : ''}

        <grampsjs-media-status
          .appState="${this.appState}"
        ></grampsjs-media-status>
        ${this.appState.dbInfo?.object_counts?.media
          ? html`<grampsjs-media-file-status
              .appState="${this.appState}"
            ></grampsjs-media-file-status>`
          : ''}
      </grampsjs-collapsible-section>

      <grampsjs-collapsible-section
        heading="${this._('Search index')}"
        description="${this._('Manage and rebuild the search index')}"
      >
        <h3>
          ${this._('Manage search index')}
          <grampsjs-help-button
            path="administration/search-index/"
            .appState="${this.appState}"
          ></grampsjs-help-button>
        </h3>

        ${this._renderSearchStatus()}

        <p>
          ${this._(
            'Manually updating the search index is usually unnecessary, but it may become necessary after an upgrade.'
          )}
        </p>
        <div class="button-row">
          <md-outlined-button
            ?disabled=${this._buttonUpdateSearchDisabled ||
            this._searchReindexRunning()}
            @click="${() => this._updateSearch()}"
            >${this._('Update search index')}</md-outlined-button
          >
          <grampsjs-task-progress-indicator
            id="progress-update-search"
            taskName="searchReindexFull"
            size="20"
            .appState="${this.appState}"
            @task:complete="${() => this._handleSuccessUpdateSearch()}"
          ></grampsjs-task-progress-indicator>
        </div>
      </grampsjs-collapsible-section>

      <grampsjs-collapsible-section
        heading="${this._('Tree settings')}"
        description="${this._('Tree name and researcher information')}"
      >
        <h3>${this._('Family Tree name')}</h3>
        <p>
          <md-filled-text-field
            class="settings-text-field"
            id="tree-name-field"
            label="${this._('Family Tree name')}"
            .value="${this._treeName}"
            @input="${e => {
              this._treeName = e.target.value
            }}"
          ></md-filled-text-field>
        </p>
        <p>
          <md-outlined-button @click="${this._renameTree}"
            >${this._('_Rename')}</md-outlined-button
          >
        </p>

        <h3>${this._('Researcher Information')}</h3>
        <grampsjs-researcher .appState="${this.appState}"></grampsjs-researcher>
      </grampsjs-collapsible-section>

      <grampsjs-collapsible-section
        heading="${this._('Customization')}"
        description="${this._('Colors, branding, and visual appearance')}"
      >
        <h3>${this._('Theme colors')}</h3>
        <div class="color-pickers">
          <div class="color-row">
            <span class="color-label">${this._('Primary color')}</span>
            <wa-color-picker
              format="hex"
              .value="${this._primaryColor}"
              @change="${e => {
                this._primaryColor = e.target.value
              }}"
            ></wa-color-picker>
          </div>
          <div class="color-row">
            <span class="color-label">${this._('Accent color')}</span>
            <wa-color-picker
              format="hex"
              .value="${this._secondaryColor}"
              @change="${e => {
                this._secondaryColor = e.target.value
              }}"
            ></wa-color-picker>
          </div>
        </div>
        <p style="display: flex; gap: 0.75em;">
          <md-outlined-button @click="${this._saveColors}"
            >${this._('_Save')}</md-outlined-button
          >
          <md-outlined-button @click="${this._resetColors}"
            >${this._('Reset')}</md-outlined-button
          >
        </p>

        <h3>${this._('App title')}</h3>
        <p>
          <md-filled-text-field
            class="settings-text-field"
            id="app-title-field"
            label="${this._('App title')}"
            .supportingText="${this._(
              'If set, overrides the family tree name in the title bar'
            )}"
            .value="${this.appState.treeConfig?.[TREE_CONFIG_APP_TITLE] ?? ''}"
          ></md-filled-text-field>
        </p>
        <p>
          <md-outlined-button @click="${this._saveAppTitle}"
            >${this._('_Save')}</md-outlined-button
          >
        </p>

        <h3>${this._('Home page note')}</h3>
        ${this.appState.treeConfig?.[TREE_CONFIG_HOME_PAGE_NOTE]
          ? html`
              <p style="display:flex; align-items:center; gap:0.75em;">
                ${this._homePageNoteGrampsId === null
                  ? html`<span class="skeleton" style="width:4em;"
                      >&nbsp;</span
                    >`
                  : html`<span
                      >${this._homePageNoteGrampsId === false
                        ? this._('The note could not be loaded.')
                        : this._homePageNoteGrampsId}</span
                    >`}
                <md-outlined-button @click="${this._clearHomePageNote}"
                  >${this._('Remove')}</md-outlined-button
                >
              </p>
            `
          : ''}
        <p>
          <grampsjs-form-select-object
            objectType="note"
            .appState="${this.appState}"
            @select-object:changed="${this._handleHomePageNoteSelected}"
          ></grampsjs-form-select-object>
        </p>

        <h3>${this._('Home page image')}</h3>
        ${this.appState.treeConfig?.[TREE_CONFIG_HOME_PAGE_IMAGE]
          ? html`
              <p style="display:flex; align-items:center; gap:0.75em;">
                ${this._homePageImageGrampsId === null
                  ? html`<span class="skeleton" style="width:4em;"
                      >&nbsp;</span
                    >`
                  : html`<span
                      >${this._homePageImageGrampsId === false
                        ? this._('The image could not be loaded.')
                        : this._homePageImageGrampsId}</span
                    >`}
                <md-outlined-button @click="${this._clearHomePageImage}"
                  >${this._('Remove')}</md-outlined-button
                >
              </p>
            `
          : ''}
        <p>
          <grampsjs-form-select-object
            objectType="media"
            .appState="${this.appState}"
            @select-object:changed="${this._handleHomePageImageSelected}"
          ></grampsjs-form-select-object>
        </p>

        <h3>${this._('Export/Import settings')}</h3>
        <p style="display: flex; gap: 0.75em; flex-wrap: wrap;">
          <md-outlined-button @click="${this._handleExportTreeConfig}">
            <grampsjs-icon
              slot="icon"
              path="${mdiDownload}"
              color="currentColor"
            ></grampsjs-icon>
            ${this._('Export')}
          </md-outlined-button>
          <md-outlined-button @click="${this._handleImportClick}">
            <grampsjs-icon
              slot="icon"
              path="${mdiUpload}"
              color="currentColor"
            ></grampsjs-icon>
            ${this._('Import')}
          </md-outlined-button>
        </p>
        <a
          id="treeconfig-download"
          aria-hidden="true"
          href="#"
          style="display:none"
          download="grampsweb-tree-config.json"
        ></a>

        ${this._importDialogOpen
          ? html`
              <md-dialog open @cancel="${e => e.preventDefault()}">
                <span slot="headline">${this._('Import tree settings')}</span>
                <div slot="content">
                  <grampsjs-form-upload
                    id="treeconfig-upload"
                    accept=".json"
                    filename
                    .appState="${this.appState}"
                    @formdata:changed="${this._handleUploadChanged}"
                  ></grampsjs-form-upload>
                </div>
                <div slot="actions">
                  <md-text-button @click="${this._handleImportCancel}">
                    ${this._('Cancel')}
                  </md-text-button>
                  <md-filled-button
                    ?disabled="${!this._importFileReady}"
                    @click="${this._handleImportTreeConfig}"
                  >
                    ${this._('Import')}
                  </md-filled-button>
                </div>
              </md-dialog>
            `
          : ''}
      </grampsjs-collapsible-section>

      <grampsjs-collapsible-section
        heading="${this._('Family Tree Processing')}"
        description="${this._(
          'Database checks, repairs, and other operations'
        )}"
      >
        <h3>
          ${this._('Check and Repair')}
          <grampsjs-help-button
            path="administration/check-repair/"
            .appState="${this.appState}"
          ></grampsjs-help-button>
        </h3>
        <p>
          ${this._(
            'This tool checks the database for integrity problems, fixing the problems it can.'
          )}
        </p>
        <div class="button-row">
          <md-outlined-button @click="${this._checkRepair}"
            >${this._('Check and Repair')}</md-outlined-button
          >
          <grampsjs-task-progress-indicator
            id="progress-repair"
            taskName="repairDb"
            size="20"
            .appState="${this.appState}"
            @task:complete="${this._handleRepairComplete}"
          ></grampsjs-task-progress-indicator>
        </div>

        ${this._repairResults?.num_errors !== undefined
          ? html`<p class="card">
              ${this._repairResults.num_errors === 0
                ? this._(
                    'No errors were found: the database has passed internal checks.'
                  )
                : html`<span class="pre">${this._repairResults.message}</span>`}
            </p>`
          : ''}

        <h3>
          ${this._('Verify the Data')}
          <grampsjs-help-button
            path="administration/check-repair/"
            .appState="${this.appState}"
          ></grampsjs-help-button>
        </h3>
        <p>${this._('Verifies the data against user-defined tests')}</p>
        ${keyed(this._verifyOptionsResets, this._renderVerifyOptions())}
        <div class="button-row">
          <md-outlined-button
            ?disabled="${this._verifyLoading}"
            @click="${this._runVerify}"
          >
            ${this._('Verify the Data')}
          </md-outlined-button>
          <md-outlined-button @click="${this._resetVerifyOptions}">
            ${this._('Reset')}
          </md-outlined-button>
          <grampsjs-task-progress-indicator
            id="progress-verify"
            taskName="verifyDb"
            size="20"
            .appState="${this.appState}"
            @task:complete="${this._handleVerifyComplete}"
          ></grampsjs-task-progress-indicator>
        </div>
        ${this._renderVerifyResults()}
      </grampsjs-collapsible-section>

      <grampsjs-collapsible-section
        heading="${this._('Tags')}"
        description="${this._('Organize Tags')}"
      >
        <p>
          <md-outlined-button @click="${this._openCreateTag}">
            <grampsjs-icon
              slot="icon"
              path="${mdiPlus}"
              color="currentColor"
            ></grampsjs-icon>
            ${this._('New Tag')}
          </md-outlined-button>
        </p>
        <grampsjs-tags-manager
          .data="${this._tags}"
          .appState="${this.appState}"
          @tag:save="${this._handleTagSave}"
          @tag:delete="${this._handleTagDelete}"
        ></grampsjs-tags-manager>
      </grampsjs-collapsible-section>

      <grampsjs-collapsible-section
        heading="${this._('Backups')}"
        description="${this._(
          'Create, download, and restore backups of the tree'
        )}"
      >
        <grampsjs-backups
          .appState="${this.appState}"
          username="${this._userInfo?.name || ''}"
        ></grampsjs-backups>
      </grampsjs-collapsible-section>

      <grampsjs-collapsible-section
        heading="${this._('Danger Zone')}"
        description="${this._('Irreversible operations on tree data')}"
      >
        <div class="danger-zone">
          <div class="danger-zone-row">
            <p class="bold">${this._('Delete all objects')}</p>
            <p>
              ${this._(
                'Clear the family tree by removing all existing objects. Optionally, select specific types of objects for deletion.'
              )}
            </p>
            <p class="button-row first-control">
              <md-outlined-button
                class="danger-button"
                @click="${this._openDeleteAll}"
              >
                <grampsjs-icon
                  slot="icon"
                  path="${mdiDeleteForever}"
                  color="currentColor"
                ></grampsjs-icon>
                ${this._('Delete')}
              </md-outlined-button>
              <grampsjs-task-progress-indicator
                id="progress-delete-all"
                taskName="deleteObjects"
                size="20"
                .appState="${this.appState}"
                @task:complete="${this._handleDeleteAllComplete}"
              ></grampsjs-task-progress-indicator>
            </p>
          </div>
        </div>
      </grampsjs-collapsible-section>

      <grampsjs-delete-all
        .appState="${this.appState}"
        @delete-objects="${this._handleDeleteAll}"
      ></grampsjs-delete-all>
      <grampsjs-relogin
        .appState="${this.appState}"
        @relogin="${this._handleRelogin}"
        username="${this._userInfo?.name || ''}"
      ></grampsjs-relogin>
    `
  }

  _renderSearchStatus() {
    const count = this.appState.dbInfo?.search?.sifts?.count ?? -1
    const objCounts = this.appState.dbInfo?.object_counts ?? {}
    const objCount = Object.values(objCounts).reduce(
      (sum, value) => sum + value,
      0
    )
    const iconError = html`<grampsjs-icon
      class="error status"
      path="${mdiAlertCircle}"
      color="currentColor"
    ></grampsjs-icon>`
    const iconOk = html`<grampsjs-icon
      class="success status"
      path="${mdiCheckCircle}"
      color="currentColor"
    ></grampsjs-icon>`
    const icon = objCount === 0 || count / objCount > 0.98 ? iconOk : iconError
    return html`<p class="small">
      ${icon} ${this._('Status')}:
      ${count === -1 ? this._('Unknown') : count}/${objCount}
    </p>`
  }

  _openDeleteAll() {
    if (this.appState.auth.isTokenFresh()) {
      this.renderRoot.querySelector('grampsjs-delete-all').show()
    } else {
      this._pendingAction = () => this._openDeleteAll()
      this.renderRoot.querySelector('grampsjs-relogin').show()
    }
  }

  // Retries the danger-zone action that requested relogin once a fresh token
  // is obtained.
  _handleRelogin() {
    const action = this._pendingAction
    this._pendingAction = null
    action?.()
  }

  async _handleDeleteAll(e) {
    const prog = this.renderRoot.querySelector('#progress-delete-all')
    prog.reset()
    prog.open = true
    const querypar = e.detail.namespaces
      ? `?namespaces=${e.detail.namespaces}`
      : ''
    const url = `/api/objects/delete/${querypar}`
    const data = await this.appState.apiPost(url, null, {
      requireFresh: true,
      dbChanged: false,
    })
    if ('error' in data) {
      prog.setError()
      prog.errorMessage = dispatchErrorMessage(this.appState, data)
    } else if ('task' in data) {
      const taskId = data.task?.id || ''
      if (taskId)
        this.appState.registerTask(taskId, 'Delete all objects', {
          taskName: 'deleteObjects',
        })
      prog.taskId = taskId
    } else {
      prog.setComplete()
    }
  }

  _handleDeleteAllComplete() {
    fireEvent(this, 'db:changed')
  }

  async _updateSearch() {
    const prog = this.renderRoot.querySelector('#progress-update-search')
    prog.reset()
    prog.open = true
    const url = '/api/search/index/?full=1'
    this._buttonUpdateSearchDisabled = true
    // Search reindex doesn't mutate database records, and the index update
    // happens asynchronously — suppress the automatic db:changed so stale-data
    // refreshes don't fire before the task completes.
    const data = await this.appState.apiPost(url, undefined, {dbChanged: false})
    if ('error' in data) {
      prog.setError()
      prog.errorMessage = dispatchErrorMessage(this.appState, data)
      this._buttonUpdateSearchDisabled = false
    } else if ('task' in data) {
      const taskId = data.task?.id || ''
      if (taskId) {
        this.appState.registerTask(taskId, 'Update search index', {
          taskName: 'searchReindexFull',
        })
      }
      prog.taskId = taskId
    } else {
      prog.setComplete()
      this._handleSuccessUpdateSearch()
    }
  }

  _handleSuccessUpdateSearch() {
    this._buttonUpdateSearchDisabled = false
    fireEvent(this, 'db:changed')
  }

  async _checkRepair() {
    this._repairResults = {}
    const prog = this.renderRoot.querySelector('#progress-repair')
    prog.reset()
    prog.open = true
    const data = await this.appState.apiPost('/api/trees/-/repair', null, {
      dbChanged: false,
    })
    if ('error' in data) {
      prog.setError()
      prog.errorMessage = dispatchErrorMessage(this.appState, data)
    } else if ('task' in data) {
      const taskId = data.task?.id || ''
      if (taskId)
        this.appState.registerTask(taskId, 'Check and Repair Database', {
          taskName: 'repairDb',
        })
      prog.taskId = taskId
    } else {
      prog.setComplete()
    }
  }

  _handleRepairComplete(e) {
    const info = e.detail?.status?.info
    if (info !== undefined) {
      this._repairResults = JSON.parse(info)
    }
    fireEvent(this, 'db:changed')
  }

  async _runVerify() {
    this._verifyLoading = true
    this._verifyResults = null
    const prog = this.renderRoot.querySelector('#progress-verify')
    prog.reset()
    prog.open = true
    const params = new URLSearchParams()
    params.append('locale', this.appState.i18n.lang || 'en')
    for (const [key, val] of Object.entries(this._verifyOptions)) {
      params.append(key, val)
    }
    const data = await this.appState.apiPost(
      `/api/trees/-/verify?${params.toString()}`,
      null,
      {dbChanged: false}
    )
    this._verifyLoading = false
    if ('error' in data) {
      prog.setError()
      prog.errorMessage = data.error
    } else if ('task' in data) {
      const taskId = data.task?.id || ''
      if (taskId)
        this.appState.registerTask(taskId, 'Verify the Data', {
          taskName: 'verifyDb',
        })
      prog.taskId = taskId
    } else {
      prog.setComplete()
      this._verifyResults = data.data ?? []
    }
  }

  // The options are kept in the settings, so they persist between runs.
  get _verifyOptions() {
    return verifyOptionsFromSettings(this.appState?.settings?.verifyOptions)
  }

  _setVerifyOption(key, value) {
    this.appState.updateSettings({
      verifyOptions: verifyOptionsToSettings({
        ...this._verifyOptions,
        [key]: value,
      }),
    })
  }

  // Restores the defaults. The fields are rendered anew, so that a field
  // holding an entry that was never applied shows its default again.
  _resetVerifyOptions() {
    this.appState.updateSettings({verifyOptions: {}})
    this._verifyOptionsResets += 1
  }

  _handleVerifyComplete(e) {
    const info = e.detail?.status?.info
    if (info !== undefined) {
      try {
        this._verifyResults = JSON.parse(info)
      } catch {
        this._verifyResults = []
      }
    }
  }

  _renderVerifyOptions() {
    const intOptions = [
      ['oldage', this._('Maximum _age')],
      ['hwdif', this._('Maximum husband-wife age _difference')],
      ['cspace', this._('Maximum number of years _between children')],
      ['cbspan', this._('Maximum _span of years for all children')],
      ['yngmar', this._('Mi_nimum age to marry')],
      ['oldmar', this._('Ma_ximum age to marry')],
      ['oldmom', this._('Ma_ximum age to bear a child')],
      ['yngmom', this._('Mi_nimum age to bear a child')],
      ['yngdad', this._('Mi_nimum age to father a child')],
      ['olddad', this._('Ma_ximum age to father a child')],
      ['wedder', this._('Maximum number of _spouses for a person')],
      [
        'mxchildmom',
        `${this._('Maximum number of chil_dren')} (${this._('Women')})`,
      ],
      [
        'mxchilddad',
        `${this._('Maximum number of chil_dren')} (${this._('Men')})`,
      ],
      [
        'lngwdw',
        this._(
          'Maximum number of consecutive years of _widowhood before next marriage'
        ),
      ],
      ['oldunm', this._('Maximum age for an _unmarried person')],
    ]
    const boolOptions = [
      ['estimate_age', this._('_Estimate missing or inexact dates')],
      ['invdate', this._('_Identify invalid dates')],
    ]
    return html`
      <h4>${this._('Options')}</h4>
      <div class="verify-options">
        ${intOptions.map(
          ([key, label]) => html`
            <div class="verify-option">
              <md-filled-text-field
                class="verify-option-field"
                type="number"
                label="${label}"
                .value="${String(this._verifyOptions[key])}"
                @change="${e => {
                  const v = parseInt(e.target.value, 10)
                  if (!Number.isNaN(v)) this._setVerifyOption(key, v)
                }}"
              ></md-filled-text-field>
            </div>
          `
        )}
      </div>
      <div class="verify-bool-options">
        ${boolOptions.map(
          ([key, label]) => html`
            <label class="verify-option-bool">
              <md-switch
                ?selected="${this._verifyOptions[key]}"
                @change="${e => this._setVerifyOption(key, e.target.selected)}"
              ></md-switch>
              ${label}
            </label>
          `
        )}
      </div>
    `
  }

  _renderVerifyResults() {
    if (this._verifyResults === null) return ''
    if (this._verifyResults.length === 0) {
      return html`<p class="card">${this._('No issues found')}</p>`
    }
    const columns = [
      {
        name: 'Severity',
        format: severity => html`
          <span
            style="display:flex;align-items:center;gap:4px;white-space:nowrap;"
          >
            <grampsjs-icon
              path="${severity === 'error' ? mdiAlertCircle : mdiAlertOutline}"
              color="${severity === 'error'
                ? 'var(--grampsjs-alert-error-font-color)'
                : 'var(--md-sys-color-tertiary)'}"
              height="18"
              width="18"
            ></grampsjs-icon>
            ${severity === 'error' ? this._('Error') : this._('Warning')}
          </span>
        `,
      },
      {
        name: 'Object',
        format: ([name, type, id]) => html`
          <grampsjs-object-link object-type="${type}" gramps-id="${id}"
            >${name}</grampsjs-object-link
          >
        `,
      },
      {name: 'Message'},
    ]
    const data = this._verifyResults.map(r => [
      r.severity,
      [r.name || r.object_id, r.object_type.toLowerCase(), r.object_id],
      r.message,
    ])
    return html`
      <h3>${this._('Data Verification Results')}</h3>
      <grampsjs-table
        .appState="${this.appState}"
        .columns="${columns}"
        .data="${data}"
        naturalWidth
        sortable
      ></grampsjs-table>
    `
  }

  async _fetchTreeInfo() {
    const data = await this.appState.apiGet('/api/trees/-')
    if (!('error' in data)) {
      this._treeName = data?.data?.name ?? ''
    }
  }

  async _renameTree() {
    const data = await this.appState.apiPut('/api/trees/-', {
      name: this._treeName,
    })
    if ('error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
    }
  }

  async _saveColors() {
    const data = await this.appState.updateTreeConfig({
      [TREE_CONFIG_PRIMARY_COLOR]: this._primaryColor,
      [TREE_CONFIG_SECONDARY_COLOR]: this._secondaryColor,
    })
    if (data && 'error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
    }
  }

  async _resetColors() {
    const data = await this.appState.updateTreeConfig({
      [TREE_CONFIG_PRIMARY_COLOR]: '',
      [TREE_CONFIG_SECONDARY_COLOR]: '',
    })
    if (data && 'error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
    } else {
      this._primaryColor = DEFAULT_PRIMARY
      this._secondaryColor = DEFAULT_SECONDARY
    }
  }

  async _saveAppTitle() {
    const field = this.renderRoot.querySelector('#app-title-field')
    const data = await this.appState.updateTreeConfig({
      [TREE_CONFIG_APP_TITLE]: field.value,
    })
    if (data && 'error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
    }
  }

  async _handleHomePageNoteSelected(e) {
    const obj = e.detail.objects?.[0]
    if (!obj) return
    this._homePageNoteGrampsId = null
    const data = await this.appState.updateTreeConfig({
      [TREE_CONFIG_HOME_PAGE_NOTE]: obj.handle,
    })
    if (data && 'error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
    }
  }

  async _handleHomePageImageSelected(e) {
    const obj = e.detail.objects?.[0]
    if (!obj) return
    this._homePageImageGrampsId = null
    const data = await this.appState.updateTreeConfig({
      [TREE_CONFIG_HOME_PAGE_IMAGE]: obj.handle,
    })
    if (data && 'error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
    }
  }

  async _clearHomePageNote() {
    const data = await this.appState.updateTreeConfig({
      [TREE_CONFIG_HOME_PAGE_NOTE]: '',
    })
    if (data && 'error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
    }
  }

  async _clearHomePageImage() {
    const data = await this.appState.updateTreeConfig({
      [TREE_CONFIG_HOME_PAGE_IMAGE]: '',
    })
    if (data && 'error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
    }
  }

  async _fetchHomePageGrampsIds() {
    await Promise.all([
      this._fetchHomePageGrampsId(
        TREE_CONFIG_HOME_PAGE_NOTE,
        'notes',
        '_homePageNoteGrampsId'
      ),
      this._fetchHomePageGrampsId(
        TREE_CONFIG_HOME_PAGE_IMAGE,
        'media',
        '_homePageImageGrampsId'
      ),
    ])
  }

  async _fetchHomePageGrampsId(configKey, endpoint, property) {
    const handle = this.appState.treeConfig?.[configKey]
    if (!handle) return
    const data = await this.appState.apiGet(
      `/api/${endpoint}/${handle}?profile=self`
    )
    // another object was selected in the meantime
    if (this.appState.treeConfig?.[configKey] !== handle) return
    this[property] = 'error' in data ? false : data.data?.gramps_id || ''
  }

  _handleExportTreeConfig() {
    const blob = new Blob([JSON.stringify(this.appState.treeConfig, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const anchor = this.renderRoot.querySelector('#treeconfig-download')
    anchor.href = url
    anchor.click()
    URL.revokeObjectURL(url)
  }

  _handleImportClick() {
    this._importFileReady = false
    this._importDialogOpen = true
  }

  _handleImportCancel() {
    this._importDialogOpen = false
    this._importFileReady = false
  }

  _handleUploadChanged() {
    this._importFileReady = true
  }

  async _handleImportTreeConfig() {
    const uploadForm = this.renderRoot.querySelector('#treeconfig-upload')
    let data
    try {
      data = await uploadForm.readAsJson()
    } catch {
      fireEvent(this, 'grampsjs:error', {
        message: this._('Error parsing JSON file'),
      })
      return
    }
    if (
      typeof data !== 'object' ||
      Array.isArray(data) ||
      data === null ||
      Object.keys(data).length === 0
    ) {
      fireEvent(this, 'grampsjs:error', {
        message: this._('Error parsing JSON file'),
      })
      return
    }
    const res = await this.appState.replaceTreeConfig(data)
    if (res?.error) {
      fireEvent(this, 'grampsjs:error', {message: res.error})
    } else {
      this._importDialogOpen = false
      fireEvent(this, 'grampsjs:notification', {
        message: this._('Settings successfully imported'),
      })
    }
  }

  _openCreateTag() {
    this.renderRoot.querySelector('grampsjs-tags-manager').openCreate()
  }

  async _handleTagSave(e) {
    const {tag, isNew} = e.detail
    let data
    if (isNew) {
      data = await this.appState.apiPost(
        '/api/tags/',
        {...tag, handle: makeHandle()},
        {dbChanged: false}
      )
    } else {
      data = await this.appState.apiPut(`/api/tags/${tag.handle}`, tag, {
        dbChanged: false,
      })
    }
    if (data && 'error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
      return
    }
    fireEvent(this, 'db:changed')
    this._fetchTagData()
  }

  async _handleTagDelete(e) {
    const data = await this.appState.apiDelete(`/api/tags/${e.detail.handle}`, {
      dbChanged: false,
    })
    if (data && 'error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
      return
    }
    fireEvent(this, 'db:changed')
    this._fetchTagData()
  }

  async _fetchTagData() {
    const data = await this.appState.apiGet(
      `/api/tags/?locale=${this.appState.i18n.lang || 'en'}&pagesize=500`
    )
    if ('data' in data) {
      this._tags = data.data
    } else if ('error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
    }
  }

  async _fetchOwnUserDetails() {
    const data = await this.appState.apiGet('/api/users/-/')
    if ('error' in data) {
      this.error = true
      this._errorMessage = data.error
    } else {
      this.error = false
      this._userInfo = data.data
    }
  }

  updated(changed) {
    super.updated(changed)
    if (changed.has('appState')) {
      const prev = changed.get('appState')
      if (
        prev?.treeConfig?.[TREE_CONFIG_PRIMARY_COLOR] !==
          this.appState.treeConfig?.[TREE_CONFIG_PRIMARY_COLOR] ||
        prev?.treeConfig?.[TREE_CONFIG_SECONDARY_COLOR] !==
          this.appState.treeConfig?.[TREE_CONFIG_SECONDARY_COLOR]
      ) {
        this._primaryColor =
          this.appState.treeConfig?.[TREE_CONFIG_PRIMARY_COLOR] ||
          DEFAULT_PRIMARY
        this._secondaryColor =
          this.appState.treeConfig?.[TREE_CONFIG_SECONDARY_COLOR] ||
          DEFAULT_SECONDARY
      }
      if (
        prev?.treeConfig?.[TREE_CONFIG_HOME_PAGE_NOTE] !==
          this.appState.treeConfig?.[TREE_CONFIG_HOME_PAGE_NOTE] ||
        prev?.treeConfig?.[TREE_CONFIG_HOME_PAGE_IMAGE] !==
          this.appState.treeConfig?.[TREE_CONFIG_HOME_PAGE_IMAGE]
      ) {
        this._fetchHomePageGrampsIds()
      }
    }
  }

  firstUpdated() {
    super.firstUpdated()
    this._fetchOwnUserDetails()
    this._fetchTreeInfo()
    this._fetchHomePageGrampsIds()
    this._fetchTagData()
  }
}

window.customElements.define(
  'grampsjs-view-admin-settings',
  GrampsjsViewAdminSettings
)
