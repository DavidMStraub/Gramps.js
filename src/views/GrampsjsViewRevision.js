import {css, html} from 'lit'
import {classMap} from 'lit/directives/class-map.js'

import '@material/web/list/list'
import '@material/web/list/list-item'
import '@material/web/button/filled-button'
import '@material/web/button/text-button'
import '@material/web/dialog/dialog.js'

import '../components/GrampsjsTimedelta.js'
import '../components/GrampsjsSearchResultList.js'
import '../components/GrampsjsDiffJson.js'
import '../components/GrampsjsRecordChanges.js'
import '../components/GrampsjsObjectActions.js'
import '../components/GrampsjsIcon.js'
import '../components/GrampsjsTaskProgressIndicator.js'

import {
  mdiClose,
  mdiUndo,
  mdiAlertOutline,
  mdiOpenInNew,
  mdiChevronDown,
  mdiChevronUp,
  mdiChevronLeft,
  mdiChevronRight,
} from '@mdi/js'
import {GrampsjsView} from './GrampsjsView.js'

import {recordChange, revisionItem} from '../chatProposal.js'

import {renderIconSvg} from '../icons.js'
import {fireEvent, objectTypeSingular, taskErrorMessage} from '../util.js'

export class GrampsjsViewRevision extends GrampsjsView {
  static get styles() {
    return [
      super.styles,
      css`
        md-list-item {
          --md-list-item-label-text-weight: 350;
          --md-list-item-label-text-size: 17px;
          --md-list-item-supporting-text-color: var(
            --grampsjs-body-font-color-50
          );
          --md-list-item-trailing-supporting-text-color: var(
            --grampsjs-body-font-color
          );
        }

        svg[slot='end'] {
          height: 22px;
          width: 22px;
          opacity: 0.9;
        }

        md-divider {
          --md-divider-thickness: 1px;
          --md-divider-color: var(--grampsjs-body-font-color-10);
        }

        #left {
        }

        .hidden {
          display: none;
        }

        #clear {
          clear: left;
        }

        #detail-buttons {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 15px;
        }

        #json-toggle {
          margin: 24px 0 8px 0;
        }

        @media (min-width: 1200px) {
          .hidden {
            display: block;
          }

          #left {
            width: calc(50% - 20px);
            margin-right: 40px;
            margin-left: 0px;
            float: left;
          }

          #right {
            width: calc(50% - 20px);
            margin: 0;
            float: left;
            margin-top: 0px;
          }
        }

        .revision-header {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          grid-template-areas:
            'title undo'
            'meta nav';
          align-items: center;
          column-gap: 16px;
          row-gap: 12px;
          margin-bottom: 8px;
        }

        .revision-title {
          grid-area: title;
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .revision-header h2 {
          margin: 0;
        }

        .undo-button {
          grid-area: undo;
          justify-self: end;
          --md-filled-button-hover-container-elevation: 0;
        }

        p.user-time {
          grid-area: meta;
          font-size: 0.95em;
          color: var(--grampsjs-text-secondary-color);
          margin: 0;
        }

        span.user {
          font-weight: 440;
        }

        /* The negative margins line the chevrons up with the content edges */
        .revision-nav {
          grid-area: nav;
          justify-self: end;
          display: flex;
          gap: 4px;
          margin: 0 -12px;
        }

        @media (max-width: 768px) {
          .revision-header {
            grid-template-columns: minmax(0, 1fr);
            grid-template-areas:
              'title'
              'meta'
              'undo'
              'nav';
            row-gap: 0;
          }

          p.user-time {
            margin-top: 8px;
          }

          .undo-button {
            justify-self: start;
            margin-top: 16px;
          }

          .revision-nav {
            justify-self: stretch;
            justify-content: space-between;
            margin-top: 12px;
          }
        }

        .dialog-warning {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          padding: 8px 0;
        }

        .dialog-warning svg {
          flex-shrink: 0;
          margin-top: 2px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      transactionId: {type: Number},
      _data: {type: Object},
      _detailId: {type: Number},
      _jsonVisible: {type: Boolean},
      _undoDialogOpen: {type: Boolean},
      _forceRequired: {type: Boolean},
      _undoInProgress: {type: Boolean},
      _undoTaskRunning: {type: Boolean},
      _olderId: {type: Number},
      _newerId: {type: Number},
    }
  }

  constructor() {
    super()
    this.transactionId = -1
    this._data = {}
    this._detailId = -1
    this._jsonVisible = false
    this._records = []
    this._detailChanges = []
    this._undoDialogOpen = false
    this._forceRequired = false
    this._undoInProgress = false
    this._undoTaskRunning = false
    this._olderId = null
    this._newerId = null
  }

  _getDescription() {
    if (this._data.description) return this._(this._data.description)
    const changes = (this._data.changes ?? []).filter(c => c.obj_class !== '7')
    for (const transType of [0, 1, 2]) {
      const change = changes.find(c => c.trans_type === transType)
      if (change) {
        const prefix =
          transType === 0 ? 'New' : transType === 1 ? 'Edit' : 'Delete'
        return this._(`${prefix} ${change.obj_class}`)
      }
    }
    return ''
  }

  // The records the revision changes, which describe references to records
  // no longer in the database, and the readable change of the record shown
  willUpdate(changed) {
    if (changed.has('_data')) {
      this._records = (this._data.changes ?? [])
        .filter(change => change.obj_class !== '7')
        .map(change => change.new_data ?? change.old_data)
    }
    if (changed.has('_data') || changed.has('_detailId')) {
      const change = this._data.changes?.[this._detailId]
      this._detailChanges = change
        ? [recordChange(revisionItem(change), {deletedFields: true})]
        : []
    }
  }

  _getChanges(transType) {
    return (
      this._data.changes?.filter(
        change => change.trans_type === transType && change.obj_class !== '7'
      ) ?? []
    )
  }

  render() {
    if (!this._data.id) {
      return ''
    }
    return html`
      <div class="revision-header">
        <div class="revision-title">
          <h2>${this._getDescription()}</h2>
          <grampsjs-object-actions
            hideLock
            hideBookmark
            .appState="${this.appState}"
          ></grampsjs-object-actions>
        </div>
        <p class="user-time">
          <span class="user">
            ${this._data.connection?.user
              ? this._renderUser(this._data.connection?.user)
              : this._('Unknown')},
          </span>
          <span class="time">
            <grampsjs-timedelta
              timestamp="${this._data.timestamp}"
              locale="${this.appState.i18n.lang}"
            ></grampsjs-timedelta>
          </span>
        </p>
        ${this.appState.permissions.canEdit
          ? html`
              <md-filled-button
                class="undo-button"
                @click="${this._handleUndoClick}"
                ?disabled="${this._undoInProgress}"
              >
                <grampsjs-icon
                  slot="icon"
                  path="${mdiUndo}"
                  color="currentColor"
                ></grampsjs-icon>
                ${this._('Undo')}
              </md-filled-button>
            `
          : ''}
        <div class="revision-nav">
          ${this._renderNavButton(mdiChevronLeft, 'Previous', this._olderId)}
          ${this._renderNavButton(mdiChevronRight, 'Next', this._newerId, {
            trailing: true,
          })}
        </div>
      </div>

      ${this._renderUndoDialog()}

      <div id="left" class="${classMap({hidden: this._detailId > 0})}">
        ${this._getChanges(0).length > 0
          ? html`<h3>${this._('Added')}</h3>
              ${this._renderAdded()}`
          : ''}
        ${this._getChanges(2).length > 0
          ? html`
              <h3>${this._('Deleted')}</h3>
              ${this._renderDeleted()}
            `
          : ''}
        ${this._getChanges(1).length > 0
          ? html`<h3>${this._('Edited')}</h3>
              ${this._renderEdited()} `
          : ''}
      </div>
      <div id="right">${this._renderDetail()}</div>
      <div id="clear"></div>
    `
  }

  // Previous is the older revision and Next the newer one
  _renderNavButton(path, label, transactionId, {trailing = false} = {}) {
    return html`<md-text-button
      ?trailing-icon="${trailing}"
      ?disabled="${transactionId === null}"
      href="${transactionId === null ? '' : `/revision/${transactionId}`}"
    >
      <grampsjs-icon
        slot="icon"
        path="${path}"
        color="currentColor"
      ></grampsjs-icon>
      ${this._(label)}
    </md-text-button>`
  }

  _renderDetail() {
    if (this._detailId < 0) {
      return ''
    }
    const change = this._data.changes?.[this._detailId]
    const objectType = change.obj_class?.toLowerCase()
    const grampsId = change.new_data?.gramps_id
    return html`
      <div id="detail-buttons">
        ${objectType && grampsId
          ? html`
              <md-text-button href="/${objectType}/${grampsId}"
                >${renderIconSvg(
                  mdiOpenInNew,
                  '--md-sys-color-primary',
                  0,
                  'icon'
                )}
                ${this._(objectTypeSingular[objectType] ?? '')}</md-text-button
              >
            `
          : html`<span></span>`}
        <md-text-button @click="${this._handleCloseDetail}"
          >${renderIconSvg(mdiClose, '--md-sys-color-primary', 0, 'icon')}
          ${this._('Close')}</md-text-button
        >
      </div>
      <grampsjs-record-changes
        .changes="${this._detailChanges}"
        .records="${this._records}"
        applied
        .appState="${this.appState}"
      ></grampsjs-record-changes>
      <md-text-button
        id="json-toggle"
        trailing-icon
        aria-expanded="${this._jsonVisible}"
        @click="${this._toggleJson}"
      >
        <grampsjs-icon
          slot="icon"
          path="${this._jsonVisible ? mdiChevronUp : mdiChevronDown}"
          color="currentColor"
        ></grampsjs-icon>
        JSON
      </md-text-button>
      ${this._jsonVisible
        ? html`
            <grampsjs-diff-json
              .left="${change.old_data}"
              .right="${change.new_data}"
              .appState="${this.appState}"
            ></grampsjs-diff-json>
          `
        : ''}
    `
  }

  _toggleJson() {
    this._jsonVisible = !this._jsonVisible
  }

  _handleCloseDetail() {
    this._detailId = -1
  }

  _renderUndoDialog() {
    if (!this._undoDialogOpen) {
      return ''
    }
    return html`
      <md-dialog
        open
        @cancel="${() => {
          this._undoDialogOpen = false
        }}"
        @closed="${() => {
          this._undoDialogOpen = false
          this._undoTaskRunning = false
        }}"
      >
        <div slot="headline">
          ${this._forceRequired
            ? this._('Undo revision (force)')
            : this._('Undo revision')}
        </div>
        <div slot="content">
          ${this._forceRequired
            ? html`
                <div class="dialog-warning">
                  ${renderIconSvg(
                    mdiAlertOutline,
                    'var(--md-sys-color-error)',
                    0
                  )}
                  <span>
                    ${this._(
                      'This revision cannot be cleanly undone because some objects have been modified after this transaction. Forcing the undo may result in data inconsistencies.'
                    )}
                  </span>
                </div>
              `
            : this._('This will revert all changes made in this revision.')}
        </div>
        <div slot="actions">
          ${this._undoTaskRunning
            ? html`<grampsjs-task-progress-indicator
                id="progress-undo"
                taskName="undoTransaction"
                size="32"
                ?open="${true}"
                .appState="${this.appState}"
                @task:complete="${this._handleUndoComplete}"
                @task:error="${this._handleUndoError}"
              ></grampsjs-task-progress-indicator>`
            : html`
                <md-text-button
                  @click="${() => {
                    this._undoDialogOpen = false
                  }}"
                >
                  ${this._('Cancel')}
                </md-text-button>
                ${this._forceRequired
                  ? html`
                      <md-filled-button
                        style="--md-filled-button-container-color: var(--md-sys-color-error); --md-filled-button-label-text-color: var(--md-sys-color-on-error); --md-filled-button-hover-container-elevation: 0;"
                        @click="${() => this._handleUndoConfirm(true)}"
                        ?disabled="${this._undoInProgress}"
                      >
                        ${this._('Force undo')}
                      </md-filled-button>
                    `
                  : html`
                      <md-filled-button
                        @click="${() => this._handleUndoConfirm(false)}"
                        ?disabled="${this._undoInProgress}"
                      >
                        ${this._('Undo')}
                      </md-filled-button>
                    `}
              `}
        </div>
      </md-dialog>
    `
  }

  async _handleUndoClick() {
    this._undoInProgress = true
    const id = this.transactionId
    const result = await this.appState.apiGet(
      `/api/transactions/history/${id}/undo`
    )
    this._undoInProgress = false
    // Previous or Next went to another revision meanwhile, which the
    // dialog would undo with this one's check
    if (id !== this.transactionId) {
      return
    }
    if ('error' in result) {
      fireEvent(this, 'grampsjs:error', {message: result.error})
      return
    }
    this._forceRequired = result.data?.can_undo_without_force === false
    this._undoDialogOpen = true
  }

  async _handleUndoConfirm(force = false) {
    this._undoTaskRunning = true
    const endpoint = `/api/transactions/history/${this.transactionId}/undo${
      force ? '?force=1' : ''
    }`
    const result = await this.appState.apiPost(endpoint, null, {
      saving: false,
      dbChanged: false,
    })
    if ('error' in result) {
      this._undoTaskRunning = false
      this._undoDialogOpen = false
      fireEvent(this, 'grampsjs:error', {message: result.error})
    } else if ('task' in result) {
      const taskId = result.task?.id
      if (!taskId) {
        this._undoTaskRunning = false
        this._undoDialogOpen = false
        fireEvent(this, 'grampsjs:error', {message: this._('Task failed')})
        return
      }
      this.appState.registerTask(taskId, 'Undo', {
        taskName: 'undoTransaction',
      })
      await this.updateComplete
      const prog = this.renderRoot.querySelector('#progress-undo')
      if (prog) {
        prog.taskId = taskId
      }
    } else {
      this._handleUndoComplete()
    }
  }

  _handleUndoComplete() {
    this._undoTaskRunning = false
    this._undoDialogOpen = false
    fireEvent(this, 'db:changed')
    fireEvent(this, 'nav', {path: 'revisions'})
  }

  _handleUndoError(e) {
    this._undoTaskRunning = false
    this._undoDialogOpen = false
    const msg = taskErrorMessage(e.detail?.status) || this._('Task failed')
    fireEvent(this, 'grampsjs:error', {message: msg})
  }

  _renderAdded() {
    return html`<grampsjs-search-result-list
      @search-result:clicked=${this._handleEditedClicked}
      selectable
      showTags
      .data="${this._getChanges(0).map(change => ({
        object_type: change.obj_class?.toLowerCase(),
        object: change.new_data,
      }))}"
      .appState="${this.appState}"
    >
    </grampsjs-search-result-list> `
  }

  _renderDeleted() {
    return html`
      <grampsjs-search-result-list
        @search-result:clicked=${this._handleEditedClicked}
        selectable
        showTags
        .data="${this._getChanges(2).map(change => ({
          object_type: change.obj_class?.toLowerCase(),
          object: change.old_data,
        }))}"
        .appState="${this.appState}"
      >
      </grampsjs-search-result-list>
    `
  }

  _renderEdited() {
    return html`
      <grampsjs-search-result-list
        @search-result:clicked=${this._handleEditedClicked}
        selectable
        showTags
        .data="${this._getChanges(1).map(change => ({
          object_type: change.obj_class?.toLowerCase(),
          object: change.old_data,
        }))}"
        .appState="${this.appState}"
      >
      </grampsjs-search-result-list>
    `
  }

  // eslint-disable-next-line class-methods-use-this
  _renderUser(user) {
    return user.full_name || user.name
  }

  _handleEditedClicked(e) {
    const obj = e.detail
    const index = this._data.changes.findIndex(
      change =>
        change.obj_class.toLowerCase() === obj.object_type &&
        change.obj_handle === obj.object.handle
    )
    this._detailId = index
  }

  async _fetchData() {
    this.loading = true
    this._olderId = null
    this._newerId = null
    this._fetchNeighbours()
    const id = this.transactionId
    const data = await this.appState.apiGet(
      `/api/transactions/history/${id}?old=1&new=1`
    )
    // Previous and Next can switch revisions before this one has loaded
    if (id !== this.transactionId) {
      return
    }
    this.loading = false
    if ('data' in data) {
      this.error = false
      this._data = data.data
    } else if ('error' in data) {
      this.error = true
      this._errorMessage = data.error
    }
  }

  // The ids of the revisions right before and after this one in the tree,
  // or null where there is none
  async _fetchNeighbours() {
    const id = this.transactionId
    const url = '/api/transactions/history/?page=1&pagesize=1'
    const [older, newer] = await Promise.all([
      this.appState.apiGet(`${url}&sort=-id&before_id=${id}`),
      this.appState.apiGet(`${url}&sort=id&after_id=${id}`),
    ])
    // The view has moved on to another revision meanwhile
    if (id !== this.transactionId) {
      return
    }
    this._olderId = older.data?.[0]?.id ?? null
    this._newerId = newer.data?.[0]?.id ?? null
  }

  firstUpdated() {
    this._fetchData()
  }

  update(changed) {
    super.update(changed)
    if (this.active && changed.has('transactionId')) {
      this._data = []
      this._detailId = -1
      this._fetchData()
    }
    if (
      changed.has('active') &&
      this.active &&
      (Object.keys(this._data).length === 0 ||
        this._data.id !== this.transactionId) &&
      !this.loading
    ) {
      this._data = []
      this._detailId = -1
      this._fetchData()
    } else if (changed.has('active') && this.active && !this.loading) {
      // Revisions made while the view was hidden add a newer neighbour
      this._fetchNeighbours()
    }
  }
}

window.customElements.define('grampsjs-view-revision', GrampsjsViewRevision)
