import {html} from 'lit'
import {classMap} from 'lit/directives/class-map.js'
import {mdiArchive} from '@mdi/js'

import {GrampsjsEditableList} from './GrampsjsEditableList.js'
import {refLists} from './refCounts.js'
import './GrampsjsIcon.js'
import './GrampsjsFormRepoRef.js'
import './GrampsjsRefDetails.js'
import {fireEvent} from '../util.js'
import {renderPrivacyIcon, rowPrivacy} from '../objectRender.js'

export class GrampsjsRepositories extends GrampsjsEditableList {
  static get properties() {
    return {
      extended: {type: Array},
    }
  }

  constructor() {
    super()
    this.extended = []
    this.objType = 'Repository'
    this.hasEdit = true
    this.hasReorder = true
    this.listProp = 'reporef_list'
  }

  row(obj, i) {
    const grampsId = this.extended[i]?.gramps_id
    return html`
      <md-list-item
        type="${this.edit || !grampsId ? 'button' : 'link'}"
        href="${this.edit || !grampsId
          ? ''
          : `/${this._getItemPath(grampsId)}`}"
        class="${classMap({selected: i === this._selectedIndex})}"
        @click="${() => {
          if (this.edit) {
            this._handleSelected(i)
          }
        }}"
      >
        ${this._rowContent(obj, i)} ${this._renderRefCounts(obj, i)}
      </md-list-item>
    `
  }

  _rowContent(obj, i) {
    return html`
      ${this.extended[i]?.name ?? ''}
      ${renderPrivacyIcon(rowPrivacy(this.extended[i], obj), this.appState)}
      ${obj.call_number || obj.media_type
        ? html`<span slot="supporting-text"
            >${[obj.call_number, this._(obj.media_type ?? '')]
              .filter(Boolean)
              .join(' • ')}</span
          >`
        : ''}
      <grampsjs-icon
        slot="start"
        path="${mdiArchive}"
        color="var(--grampsjs-color-icon)"
      ></grampsjs-icon>
    `
  }

  _refDetailsContext(obj, i) {
    return {
      title: this._('Repository'),
      intro: this._(
        'The information below applies to this repository for this source.'
      ),
      summary: this._rowContent(obj, i),
    }
  }

  _handleAdd() {
    this.dialogContent = html`
      <grampsjs-form-reporef
        new
        @object:save="${this._handleRepoRefAdd}"
        @object:cancel="${this._handleDialogCancel}"
        .appState="${this.appState}"
        objType="${this.objType}"
        dialogTitle=${this._('Add an existing repository')}
      >
      </grampsjs-form-reporef>
    `
  }

  _handleEdit() {
    const repoRefData = this.data[this._selectedIndex] || {}
    const repoData = this.extended[this._selectedIndex] || {}
    this.dialogContent = html`
      <grampsjs-form-reporef
        @object:save="${this._handleRepoRefEdit}"
        @object:cancel="${this._handleDialogCancel}"
        .appState="${this.appState}"
        objType="${this.objType}"
        .data="${repoRefData}"
        .repoData="${repoData}"
        dialogTitle=${this._('Edit repository reference')}
      >
      </grampsjs-form-reporef>
    `
  }

  _handleRepoRefAdd(e) {
    if (e.detail.data.ref) {
      fireEvent(this, 'edit:action', {
        action: 'addRepoRef',
        data: e.detail.data,
      })
    }
    e.preventDefault()
    e.stopPropagation()
    this.dialogContent = ''
  }

  _handleRepoRefEdit(e) {
    if (e.detail.data.ref) {
      fireEvent(this, 'edit:action', {
        action: 'updateRepoRef',
        index: this._selectedIndex,
        data: e.detail.data,
      })
    }
    e.preventDefault()
    e.stopPropagation()
    this.dialogContent = ''
  }

  _handleDialogCancel() {
    this.dialogContent = ''
  }

  _removalDetails(i) {
    return refLists(this.data[i])
  }

  _handleDelete() {
    fireEvent(this, 'edit:action', {
      action: 'delRepository',
      handle: this._selectedIndex,
    })
  }

  // eslint-disable-next-line class-methods-use-this
  _getItemPath(grampsId) {
    return `repository/${grampsId}`
  }
}

window.customElements.define('grampsjs-repositories', GrampsjsRepositories)
