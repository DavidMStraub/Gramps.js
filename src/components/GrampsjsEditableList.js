/* eslint-disable no-unused-vars */
/* eslint-disable class-methods-use-this */
import {css, html, LitElement} from 'lit'
import {classMap} from 'lit/directives/class-map.js'

import {fireEvent} from '../util.js'
import {
  mdiArrowDown,
  mdiArrowUp,
  mdiDelete,
  mdiLinkPlus,
  mdiPencil,
  mdiPlus,
} from '@mdi/js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/list/list.js'
import '@material/web/list/list-item.js'

import {
  personListItemStyles,
  reorderableStyles,
  sharedStyles,
} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {DragReorderController} from '../dragReorderController.js'
import {
  refCounts,
  refCountsStyles,
  refLists,
  renderRefCounts,
  renderRemovalDialog,
} from './refCounts.js'
import './GrampsjsTooltip.js'

export class GrampsjsEditableList extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      personListItemStyles,
      reorderableStyles,
      refCountsStyles,
      css`
        md-list.activatable,
        md-list.activatable > * {
          --md-ripple-hover-opacity: 0;
          --md-ripple-pressed-opacity: 0;
        }

        md-list.activatable > * {
          transition: background-color 0.1s, color 0.1s;
        }

        md-list.activatable md-list-item.selected {
          background-color: var(
            --grampsjs-editable-list-selected-background-color,
            color-mix(in srgb, var(--md-sys-color-primary) 12%, transparent)
          );
        }

        md-list.activatable md-list-item:not(.selected):hover,
        md-list.activatable md-list-item:not(.selected):focus {
          background-color: var(
            --grampsjs-editable-list-hover-background-color,
            color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)
          );
        }

        md-list.activatable md-list-item:not(.selected):active {
          background-color: var(
            --grampsjs-editable-list-active-background-color,
            color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent)
          );
        }

        md-list.activatable md-list-item.selected:hover,
        md-list.activatable md-list-item.selected:focus {
          background-color: var(
            --grampsjs-editable-list-selected-hover-background-color,
            color-mix(in srgb, var(--md-sys-color-primary) 16%, transparent)
          );
          color: var(--grampsjs-body-font-color-90);
        }

        md-list.activatable md-list-item.selected:active {
          background-color: var(
            --grampsjs-editable-list-selected-active-background-color,
            color-mix(in srgb, var(--md-sys-color-primary) 20%, transparent)
          );
        }

        md-icon-button[disabled] {
          color: var(--grampsjs-body-font-color-25);
        }

        md-list.reorderable > [dragging] {
          background-color: var(--md-sys-color-surface-container-high);
        }
      `,
    ]
  }

  static get properties() {
    return {
      data: {type: Array},
      edit: {type: Boolean},
      objType: {type: String},
      dialogContent: {type: String},
      dialogTitle: {type: String},
      hasAdd: {type: Boolean},
      hasShare: {type: Boolean},
      hasEdit: {type: Boolean},
      hasReorder: {type: Boolean},
      _selectedIndex: {type: Number},
    }
  }

  constructor() {
    super()
    this.data = []
    this.edit = false
    this.objType = ''
    this.dialogContent = ''
    this.dialogTitle = ''
    this.hasAdd = true
    this.hasShare = false
    this.shareTitle = ''
    this.hasEdit = false
    this.hasReorder = false
    // the property of the edited object holding the list, for reordering
    this.listProp = ''
    this._selectedIndex = -1
    this._pendingSelection = null
    this._dragReorder = new DragReorderController(this, {
      getContainer: () =>
        this.edit && this.hasReorder
          ? this.renderRoot.querySelector('md-list')
          : null,
      getCount: () => this.data.length,
      onMove: (from, to) => this._moveItem(from, to),
    })
  }

  render() {
    return html`
      ${Object.keys(this.data).length === 0 && !this.edit
        ? ''
        : html`
            ${this.edit ? this._renderActionBtns() : ''}
            <md-list
              class="${classMap({
                activatable: this.edit,
                reorderable: this.edit && this.hasReorder,
              })}"
              @pointerdown="${this._dragReorder.handlePointerDown}"
              @dragstart="${this._dragReorder.handleDragStart}"
            >
              ${this.sortData([...this.data]).map((obj, i, arr) =>
                this.row(obj, i, arr)
              )}
            </md-list>
          `}
      ${this.dialogContent}
    `
  }

  _handleSelected(i) {
    this._selectedIndex = i
  }

  // function to sort the data, if necessary
  sortData(dataCopy) {
    return dataCopy
  }

  row(obj, i, arr) {
    return ''
  }

  // count of citations, notes, attributes of the secondary object
  _renderRefCounts(obj, i) {
    return renderRefCounts(refLists(obj), this._('Details'), e =>
      this._handleRefCountsClick(e, obj, i)
    )
  }

  _handleRefCountsClick(e, obj, i) {
    // the row might be a link
    e.preventDefault()
    e.stopPropagation()
    if (this.edit) {
      this._selectedIndex = i
      this._handleEdit()
      return
    }
    const {citations, notes, attributes} = refLists(obj)
    const {title, intro = '', summary = ''} = this._refDetailsContext(obj, i)
    this.dialogContent = html`
      <grampsjs-ref-details
        .appState="${this.appState}"
        dialogTitle="${title}"
        intro="${intro}"
        .summary="${summary}"
        .citations="${citations}"
        .notes="${notes}"
        .attributes="${attributes}"
        @object:cancel="${() => {
          this.dialogContent = ''
        }}"
      ></grampsjs-ref-details>
    `
  }

  // headline, sentence and row content of the details dialog of a row
  _refDetailsContext(obj, i) {
    return {title: '', intro: '', summary: ''}
  }

  _handleEdit() {}

  // removes selected row
  _handleRemove(e) {
    const details = this._removalDetails(this._selectedIndex)
    if (!details || refCounts(details).length === 0) {
      this._handleDelete(e)
      return
    }
    this.dialogContent = renderRemovalDialog(
      this.appState,
      this._('Are you sure?'),
      this._removalSummary(this._selectedIndex),
      details,
      () => {
        this.dialogContent = ''
        this._handleDelete(e)
      },
      () => {
        this.dialogContent = ''
      }
    )
  }

  // citations, notes, attributes removed with the row at index i
  // in list of objects that have their own
  _removalDetails(i) {
    return null
  }

  _removalSummary(i) {
    return this._refDetailsContext(this.data[i], i).summary
  }

  _handleDelete(e) {}

  _renderActionBtns() {
    const noneSelected = this._selectedIndex === -1
    return html`
      ${this.hasShare
        ? this._renderActionBtn(
            'share',
            mdiLinkPlus,
            this._(this.shareTitle),
            this._handleShare
          )
        : ''}
      ${this.hasAdd
        ? this._renderActionBtn('add', mdiPlus, this._('Add'), this._handleAdd)
        : ''}
      ${this.hasEdit
        ? this._renderActionBtn(
            'edit',
            mdiPencil,
            this._('Edit'),
            this._handleEdit,
            noneSelected
          )
        : ''}
      ${this.hasReorder
        ? html`
            ${this._renderActionBtn(
              'up',
              mdiArrowUp,
              this._('Move Up'),
              this._handleUp,
              noneSelected || this._selectedIndex === 0
            )}
            ${this._renderActionBtn(
              'down',
              mdiArrowDown,
              this._('Move Down'),
              this._handleDown,
              noneSelected || this._selectedIndex === this.data.length - 1
            )}
          `
        : ''}
      ${this._renderActionBtn(
        'remove',
        mdiDelete,
        this._('Remove'),
        this._handleRemove,
        noneSelected
      )}
    `
  }

  // The tooltip is on a wrapper, since a disabled button gets no mouse events
  _renderActionBtn(name, path, label, handleClick, disabled = false) {
    return html`
      <span id="wrap-btn-${name}">
        <md-icon-button
          ?disabled="${disabled}"
          class="edit"
          aria-label="${label}"
          @click="${handleClick}"
        >
          <grampsjs-icon
            path="${path}"
            color="var(--mdc-theme-secondary)"
          ></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip
          for="wrap-btn-${name}"
          content="${label}"
        ></grampsjs-tooltip>
      </span>
    `
  }

  updated(changed) {
    if (changed.has('edit') || changed.has('data')) {
      // the rows under an ongoing drag may have changed
      this._dragReorder.end()
    }
    if (changed.has('edit')) {
      this._selectedIndex = -1
      this._pendingSelection = null
      this.dialogContent = ''
    } else if (changed.has('data') && this._pendingSelection) {
      // Select the moved item again at its new position once the reordered
      // data has arrived. If the move failed, another item is there.
      const {index, item} = this._pendingSelection
      if (JSON.stringify(this.data?.[index]) === item) {
        this._selectedIndex = index
      }
      this._pendingSelection = null
    }
  }

  _handleUp() {
    this._moveItem(this._selectedIndex, this._selectedIndex - 1)
  }

  _handleDown() {
    this._moveItem(this._selectedIndex, this._selectedIndex + 1)
  }

  _moveItem(from, to) {
    const n = this.data?.length ?? 0
    if (from < 0 || from >= n || to < 0 || to >= n || from === to) {
      return
    }
    // Clear selection to avoid highlighting the wrong item while the API
    // call completes, and remember the moved item and its new position to
    // select it again afterwards.
    this._pendingSelection = {index: to, item: JSON.stringify(this.data[from])}
    this._selectedIndex = -1
    this._handleMove(from, to)
  }

  // fires the edit action that moves the item at index `from` to index `to`
  _handleMove(from, to) {
    fireEvent(this, 'edit:action', {
      action: 'moveListItem',
      prop: this.listProp,
      index: from,
      to,
    })
  }

  _handleActionClick(e, action, handle) {
    fireEvent(this, 'edit:action', {action, handle})
    e.preventDefault()
    e.stopPropagation()
  }
}
