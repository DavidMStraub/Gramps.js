import {LitElement, css, html} from 'lit'
import {classMap} from 'lit/directives/class-map.js'

import '@material/web/iconbutton/icon-button.js'
import './GrampsjsIcon.js'
import '@material/web/list/list.js'
import '@material/web/list/list-item.js'
import '@material/web/divider/divider.js'

import {objectDescription, fireEvent, objectDetail} from '../util.js'
import {renderIcon} from '../objectRender.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {fetchAllTags} from '../tags.js'
import './GrampsjsImg.js'
import './GrampsjsTagChips.js'
import {sharedStyles, listAvatarStyles} from '../SharedStyles.js'

export class GrampsjsSearchResultList extends GrampsjsAppStateMixin(
  LitElement
) {
  static get styles() {
    return [
      sharedStyles,
      listAvatarStyles,
      css`
        md-icon-button {
          --md-icon-button-icon-size: 20px;
        }

        /* Shared styles hide trailing supporting text on narrow screens;
           tag chips stay, and collapse to a count by themselves */
        grampsjs-tag-chips[slot='trailing-supporting-text'] {
          display: inline-flex;
        }

        md-list.activatable md-list-item:hover {
          background-color: var(
            --grampsjs-editable-list-hover-background-color,
            color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)
          );
        }

        md-list.activatable md-list-item.selected {
          background-color: var(
            --grampsjs-editable-list-selected-background-color,
            color-mix(in srgb, var(--md-sys-color-primary) 12%, transparent)
          );
        }
      `,
    ]
  }

  static get properties() {
    return {
      data: {type: Array},
      textEmpty: {type: String},
      activatable: {type: Boolean},
      _selectedIndex: {type: Number},
      selectable: {type: Boolean},
      linked: {type: Boolean},
      metaIcon: {type: String},
      date: {type: Boolean},
      noSep: {type: Boolean},
      loading: {type: Boolean},
      numberLoading: {type: Number},
      large: {type: Boolean},
      showTags: {type: Boolean},
      _tagsByHandle: {type: Object, state: true},
      _listWidth: {type: Number, state: true},
    }
  }

  constructor() {
    super()
    this.data = []
    this.textEmpty = ''
    this.activatable = false
    this._selectedIndex = -1
    this.selectable = false
    this.linked = false
    this.metaIcon = ''
    this.date = false
    this.noSep = false
    this.loading = false
    this.numberLoading = 2
    this.large = false
    this.showTags = false
    this._tagsByHandle = {}
    this._listWidth = 0
    this._observedList = null
    this._resizeObserver = new ResizeObserver(entries => {
      this._listWidth = entries[entries.length - 1].contentRect.width
    })
    this._boundHandleDbChanged = this._handleDbChanged.bind(this)
  }

  connectedCallback() {
    super.connectedCallback()
    window.addEventListener('db:changed', this._boundHandleDbChanged)
    if (this.hasUpdated) {
      this._observeList()
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    window.removeEventListener('db:changed', this._boundHandleDbChanged)
    this._resizeObserver.disconnect()
    this._observedList = null
  }

  updated() {
    this._observeList()
  }

  // The tag chips may take at most part of the row, so the object's name
  // keeps its room; for that, the width of the list is watched
  _observeList() {
    const list = this.showTags
      ? this.renderRoot.querySelector('#search-results')
      : null
    if (list !== this._observedList) {
      this._resizeObserver.disconnect()
      if (list) {
        this._resizeObserver.observe(list)
      }
      this._observedList = list
    }
  }

  get _needsTags() {
    return this.showTags && this.data.some(obj => obj.object?.tag_list?.length)
  }

  willUpdate(changed) {
    if ((changed.has('data') || changed.has('showTags')) && this._needsTags) {
      this._loadTags()
    }
  }

  // tags may have been renamed or recoloured while the data stayed the same
  _handleDbChanged() {
    if (this._needsTags) {
      this._loadTags()
    }
  }

  async _loadTags() {
    const res = await fetchAllTags(this.appState)
    this._tagsByHandle = Object.fromEntries(
      (res.data ?? []).map(tag => [tag.handle, tag])
    )
  }

  _renderTags(obj) {
    if (!this.showTags) {
      return ''
    }
    const tags = (obj.object?.tag_list ?? [])
      .map(handle => this._tagsByHandle[handle])
      .filter(Boolean)
    if (tags.length === 0) {
      return ''
    }
    return html`<grampsjs-tag-chips
      slot="trailing-supporting-text"
      .data="${tags}"
      .maxWidth="${Math.floor(0.4 * this._listWidth)}"
    ></grampsjs-tag-chips>`
  }

  render() {
    if (this.loading) {
      return this.renderLoading()
    }
    return html`
      <md-list
        id="search-results"
        class="${classMap({activatable: this.activatable, large: this.large})}"
      >
        ${this.data.length === 0 && this.textEmpty
          ? html`
              <md-list-item type="text">
                <span>${this.textEmpty}</span>
              </md-list-item>
            `
          : ''}
        ${this.data.map((obj, i, arr) => {
          const desc = objectDescription(
            obj.object_type,
            obj.object,
            this.appState.i18n.strings
          )
          const path = this._getPath(obj)
          return html`
            <md-list-item
              type="${this._itemType}"
              href="${path ? `/${path}` : ''}"
              class="${classMap({
                selected: this.activatable && i === this._selectedIndex,
              })}"
              @click="${() => this._handleClick(obj, i)}"
              @keydown="${this._handleKeyDown}"
            >
              ${renderIcon(obj, 'start')}
              ${this.metaIcon
                ? html`
                    <md-icon-button
                      @click="${e => this._handleMetaClick(e, obj)}"
                      slot="end"
                    >
                      <grampsjs-icon path="${this.metaIcon}"></grampsjs-icon>
                    </md-icon-button>
                  `
                : ''}
              ${obj.loading
                ? html`<span style="width:10em;" class="skeleton">&nbsp;</span>`
                : html`<span class="one-line">${desc}</span>`}
              ${obj.loading
                ? html`<span
                    slot="supporting-text"
                    style="width:10em;"
                    class="skeleton"
                    >&nbsp;</span
                  >`
                : html`<span slot="supporting-text"
                      >${this._renderSecondary(obj)}</span
                    >${this._renderTags(obj)}`}
            </md-list-item>
            ${!this.noSep && arr.length - 1 !== i
              ? html`<md-divider></md-divider>`
              : ''}
          `
        }, this)}
      </md-list>
    `
  }

  renderLoading() {
    return html`
      <md-list>
        ${Array(this.numberLoading).fill(
          html`
            <md-list-item type="${this._itemType}">
              <span class="skeleton" style="width:15em;">&nbsp;</span>
              <span slot="supporting-text" class="skeleton" style="width:10em;"
                >&nbsp;</span
              >
              <span slot="start" class="skeleton avatar">&nbsp;</span>
            </md-list-item>
          `
        )}
      </md-list>
    `
  }

  _renderSecondary(obj) {
    if (obj.secondary) {
      return obj.secondary
    }
    if (this.date && obj.object?.change) {
      return html`<grampsjs-timedelta
        timestamp="${obj.object.change}"
        locale="${this.appState.i18n.lang}"
      ></grampsjs-timedelta>`
    }
    const detail = objectDetail(
      obj.object_type,
      obj.object,
      this.appState.i18n.strings,
      this.appState.settings
    ).trim()
    if (detail?.length) {
      return detail
    }
    return obj.object_type === 'tag'
      ? this._('Tag')
      : obj.object?.gramps_id || '...'
  }

  clearSelection() {
    this._selectedIndex = -1
  }

  _handleMetaClick(e, obj) {
    e.preventDefault()
    e.stopPropagation()
    fireEvent(this, 'search-result:metaClicked', {
      ...obj,
      sourceElement: e.currentTarget,
    })
  }

  // The type of all items of the list
  get _itemType() {
    if (this.linked) {
      return 'link'
    }
    return this.selectable ? 'button' : 'text'
  }

  // The path of the page of the object, if the list links to it. An item can
  // set the path itself with `path`.
  _getPath(obj) {
    if (!this.linked) {
      return ''
    }
    if (obj.path) {
      return obj.path
    }
    return obj.object_type && obj.object?.gramps_id
      ? `${obj.object_type}/${obj.object.gramps_id}`
      : ''
  }

  _handleClick(obj, i) {
    if (this.activatable) {
      this._selectedIndex = i
      fireEvent(this, 'action', {index: i})
    }
    fireEvent(this, 'search-result:clicked', obj)
  }

  // eslint-disable-next-line class-methods-use-this
  _handleKeyDown(event) {
    if (event.code === 'Enter') {
      event.target.click()
      event.preventDefault()
      event.stopPropagation()
    }
  }
}

window.customElements.define(
  'grampsjs-search-result-list',
  GrampsjsSearchResultList
)
