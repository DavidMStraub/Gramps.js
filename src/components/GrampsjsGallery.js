import {LitElement, css, html} from 'lit'
import {classMap} from 'lit/directives/class-map.js'
import {
  mdiDelete,
  mdiLinkPlus,
  mdiLock,
  mdiLockOpenVariantOutline,
  mdiLockOutline,
  mdiPencil,
  mdiPlus,
} from '@mdi/js'

import {reorderableStyles, sharedStyles} from '../SharedStyles.js'
import './GrampsjsImg.js'
import './GrampsjsIcon.js'
import '../views/GrampsjsViewMediaLightbox.js'
import './GrampsjsFormMediaRef.js'
import './GrampsjsRefDetails.js'
import {
  refCounts,
  refCountsStyles,
  refLists,
  renderRefCounts,
  renderRemovalDialog,
} from './refCounts.js'
import './GrampsjsFormNewMedia.js'
import '@material/web/iconbutton/icon-button.js'
import {fireEvent} from '../util.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {DragReorderController} from '../dragReorderController.js'
import {renderIcon, renderPrivacyIcon, rowPrivacy} from '../objectRender.js'

// what a media link applies to, by the endpoint of the object it is on
const mediaRefSentences = {
  people: 'The information below applies to this media object for this person.',
  families:
    'The information below applies to this media object for this family.',
  events: 'The information below applies to this media object for this event.',
  places: 'The information below applies to this media object for this place.',
  sources:
    'The information below applies to this media object for this source.',
  citations:
    'The information below applies to this media object for this citation.',
}

// the citations, notes and attributes of a media link as stored on it
function refListData(mediaRef) {
  return {
    citation_list: mediaRef?.citation_list ?? [],
    note_list: mediaRef?.note_list ?? [],
    attribute_list: mediaRef?.attribute_list ?? [],
  }
}

export class GrampsjsGallery extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      reorderableStyles,
      refCountsStyles,
      css`
        .gallery {
          display: grid;
          grid-template-columns: repeat(
            auto-fill,
            minmax(max(100px, 15%), 1fr)
          );
          gap: 4px;
          margin-top: 8px;
        }

        .tile {
          cursor: pointer;
          border-radius: 6px;
          overflow: hidden;
          aspect-ratio: 1;
          position: relative;
        }

        .reorderable > .tile:not([dragging]) {
          cursor: grab;
        }

        .tile grampsjs-img {
          position: absolute;
          inset: 0;
        }

        .first-tile-badge {
          position: absolute;
          top: 4px;
          left: 4px;
          right: 40px;
          width: fit-content;
          max-width: calc(100% - 44px);
          box-sizing: border-box;
          padding: 4px 8px;
          border-radius: var(--md-sys-shape-corner-small, 8px);
          background: var(--md-sys-color-secondary-container);
          color: var(--md-sys-color-on-secondary-container);
          font-size: var(--md-sys-typescale-label-medium-size, 12px);
          line-height: var(--md-sys-typescale-label-medium-line-height, 16px);
          font-weight: var(--md-sys-typescale-label-medium-weight, 500);
          letter-spacing: 0.5px;
          overflow-wrap: anywhere;
          pointer-events: none;
        }

        .privacy-badge {
          position: absolute;
          top: 4px;
          right: 4px;
          display: flex;
          padding: 4px;
          border-radius: 50%;
          background: var(--md-sys-color-surface-container-highest);
          pointer-events: none;
        }

        .privacy-button {
          position: absolute;
          top: 4px;
          right: 4px;
        }

        .tile-overlay {
          position: absolute;
          bottom: 4px;
          right: 4px;
          display: flex;
          gap: 2px;
        }

        .tile-overlay md-icon-button,
        .privacy-button {
          --md-icon-button-container-width: 32px;
          --md-icon-button-container-height: 32px;
          --md-icon-button-icon-size: 18px;
          background: rgba(255, 255, 255, 0.5);
          border-radius: 50%;
        }

        .tile button.ref-counts {
          position: absolute;
          bottom: 4px;
          left: 4px;
          background: var(--md-sys-color-surface-container-highest);
        }

        .edit-actions {
          margin-top: 8px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      mediaRef: {type: Array},
      media: {type: Array},
      dialogContent: {type: String},
      edit: {type: Boolean},
      // the label of the first tile in edit mode, such as "Profile picture"
      firstTileLabel: {type: String},
      // endpoint of the object the gallery belongs to, e.g. 'people'
      linkedTo: {type: String},
      _lightboxSelected: {type: Number},
    }
  }

  constructor() {
    super()
    this.mediaRef = []
    this.media = []
    this.edit = false
    this.firstTileLabel = ''
    this.linkedTo = ''
    this.dialogContent = ''
    this._lightboxSelected = 0
    this._dragReorder = new DragReorderController(this, {
      grid: true,
      getContainer: () =>
        this.edit ? this.renderRoot.querySelector('.gallery') : null,
      getCount: () => this.media.length,
      onMove: (from, to) => this._handleMediaRefMove(from, to),
    })
  }

  updated(changed) {
    if (changed.has('edit') || changed.has('media')) {
      // the tiles under an ongoing drag may have changed
      this._dragReorder.end()
    }
  }

  render() {
    const firstTileIndex = this._firstTileIndex()
    return html`
      <div
        class="${classMap({gallery: true, reorderable: this.edit})}"
        @pointerdown="${this._dragReorder.handlePointerDown}"
        @dragstart="${this._dragReorder.handleDragStart}"
      >
        ${this.media.map((mediaObj, i) =>
          this._renderThumbnail(i, firstTileIndex)
        )}
      </div>

      ${this.edit
        ? html`
            <div class="edit-actions">
              <md-icon-button
                aria-label="${this._('Select an existing media object')}"
                @click="${this.openMediaRef}"
              >
                <grampsjs-icon
                  path="${mdiLinkPlus}"
                  color="var(--mdc-theme-secondary)"
                ></grampsjs-icon>
              </md-icon-button>
              <md-icon-button
                aria-label="${this._('Add a new media object')}"
                @click="${this.openNewMedia}"
              >
                <grampsjs-icon
                  path="${mdiPlus}"
                  color="var(--mdc-theme-secondary)"
                ></grampsjs-icon>
              </md-icon-button>
            </div>
          `
        : ''}

      <grampsjs-view-media-lightbox
        active
        id="gallery-lightbox-view"
        @lightbox:left="${this._handleLeft}"
        @lightbox:right="${this._handleRight}"
        @rect:clicked="${this._handleRectClick}"
        handle="${this.media[this._lightboxSelected]?.handle}"
        ?hideLeftArrow="${this._lightboxSelected === 0}"
        ?hideRightArrow="${this._lightboxSelected === this.media.length - 1}"
        .appState="${this.appState}"
      ></grampsjs-view-media-lightbox>

      ${this.dialogContent}
    `
  }

  // the tile that is first once the ongoing drag, if any, is dropped
  _firstTileIndex() {
    const {target} = this._dragReorder
    if (!target) {
      return 0
    }
    if (target.to === 0) {
      return target.from
    }
    // the second tile moves up when the first one is dragged away
    return target.from === 0 ? 1 : 0
  }

  _renderThumbnail(i, firstTileIndex) {
    const {handle, mime, checksum} = this.media[i]
    const {rect} = this.mediaRef[i]
    const privacyIcon = renderPrivacyIcon(
      rowPrivacy(this.media[i], this.mediaRef[i]),
      this.appState,
      {inline: false}
    )
    return html`
      <div class="tile">
        <grampsjs-img
          square
          cover
          handle="${handle}"
          size="300"
          .rect="${rect || []}"
          mime="${mime}"
          checksum="${checksum}"
          @click="${() => this._handleClick(i)}"
        ></grampsjs-img>
        ${this.edit && this.firstTileLabel && i === firstTileIndex
          ? html`<span class="first-tile-badge">${this.firstTileLabel}</span>`
          : ''}
        ${this.edit
          ? this._renderPrivacyButton(i)
          : privacyIcon
          ? html`<span class="privacy-badge">${privacyIcon}</span>`
          : ''}
        ${this.edit
          ? ''
          : renderRefCounts(
              refLists(this.mediaRef[i]),
              this._('Details'),
              e => this._handleRefCountsClick(e, i),
              ''
            )}
        ${this.edit
          ? html`
              <div class="tile-overlay">
                <md-icon-button
                  aria-label="${this._('Edit')}"
                  @click="${e => {
                    e.stopPropagation()
                    this._handleMediaRefEdit(i)
                  }}"
                >
                  <grampsjs-icon
                    path="${mdiPencil}"
                    color="var(--mdc-theme-secondary)"
                  ></grampsjs-icon>
                </md-icon-button>
                <md-icon-button
                  aria-label="${this._('Remove')}"
                  @click="${e => {
                    e.stopPropagation()
                    this._handleMediaRefDel(i)
                  }}"
                >
                  <grampsjs-icon
                    path="${mdiDelete}"
                    color="var(--mdc-theme-secondary)"
                  ></grampsjs-icon>
                </md-icon-button>
              </div>
            `
          : ''}
      </div>
    `
  }

  /*
  Toggles the privacy of the media object, for every object it is linked
  to. The icon also shows a private link, which is set elsewhere.
  */
  _renderPrivacyButton(i) {
    const media = this.media[i]
    const privacy = rowPrivacy(media, this.mediaRef[i])
    const paths = {private: mdiLock, link: mdiLockOutline}
    return html`
      <md-icon-button
        class="privacy-button"
        aria-label="${media.private
          ? this._('Record is private')
          : this._('Record is public')}"
        @click="${e => {
          e.stopPropagation()
          this._handleMediaPrivacy(i)
        }}"
      >
        <grampsjs-icon
          path="${paths[privacy] ?? mdiLockOpenVariantOutline}"
          color="var(--mdc-theme-secondary)"
        ></grampsjs-icon>
      </md-icon-button>
    `
  }

  _handleMediaPrivacy(index) {
    const media = this.media[index]
    fireEvent(this, 'edit:action', {
      action: 'updateLinkedMedia',
      media,
      data: {private: !media.private},
    })
  }

  _handleRectClick(event) {
    this.dispatchEvent(
      new CustomEvent('nav', {
        bubbles: true,
        composed: true,
        detail: {path: event.detail.target},
      })
    )
  }

  _handleClick(i) {
    if (!this.edit) {
      const lightBoxView = this.shadowRoot.getElementById(
        'gallery-lightbox-view'
      )
      if (lightBoxView) {
        this._lightboxSelected = i
        lightBoxView.open()
      }
    }
  }

  _handleLeft(event) {
    if (event.detail?.id === 'gallery-lightbox') {
      if (this._lightboxSelected > 0) {
        this._lightboxSelected -= 1
      }
    }
  }

  _handleRight(event) {
    if (event.detail?.id === 'gallery-lightbox') {
      if (this._lightboxSelected < this.media.length - 1) {
        this._lightboxSelected += 1
      }
    }
  }

  _handleMediaRefMove(from, to) {
    fireEvent(this, 'edit:action', {
      action: 'moveListItem',
      prop: 'media_list',
      index: from,
      to,
    })
  }

  // removes media link after checking if it has its own data
  _handleMediaRefDel(index) {
    const remove = () => {
      this.dialogContent = ''
      fireEvent(this, 'edit:action', {action: 'delMediaRef', index})
    }
    const lists = refLists(this.mediaRef[index])
    if (refCounts(lists).length === 0) {
      remove()
      return
    }
    this.dialogContent = renderRemovalDialog(
      this.appState,
      this._('Are you sure?'),
      this._mediaRowContent(index),
      lists,
      remove,
      () => this._handleMediaRefCancel()
    )
  }

  _handleRefCountsClick(e, index) {
    e.stopPropagation()
    const {citations, notes, attributes} = refLists(this.mediaRef[index])
    this.dialogContent = html`
      <grampsjs-ref-details
        .appState="${this.appState}"
        dialogTitle="${this._('Media')}"
        intro="${this._mediaRefIntro()}"
        .summary="${this._mediaRowContent(index)}"
        .citations="${citations}"
        .notes="${notes}"
        .attributes="${attributes}"
        @object:cancel="${this._handleMediaRefCancel}"
      ></grampsjs-ref-details>
    `
  }

  _mediaRowContent(index) {
    const media = this.media[index]
    return html`
      ${media?.desc ?? ''}
      ${renderIcon({object_type: 'media', object: media ?? {}}, 'start')}
    `
  }

  _mediaRefIntro() {
    const sentence = mediaRefSentences[this.linkedTo]
    return sentence ? this._(sentence) : ''
  }

  _handleMediaRefEdit(index) {
    const mediaRef = this.mediaRef[index]
    this.dialogContent = html`
      <grampsjs-form-mediaref
        @object:save="${e => this._handleMediaRefSaveEdit(e, index)}"
        @object:cancel="${this._handleMediaRefCancel}"
        .appState="${this.appState}"
        .data="${{ref: mediaRef.ref, ...refListData(mediaRef)}}"
        dialogTitle="${this._('Media')}"
        intro="${this._mediaRefIntro()}"
        .summary="${this._mediaRowContent(index)}"
      ></grampsjs-form-mediaref>
    `
  }

  _handleMediaRefSaveEdit(e, index) {
    const {ref, ...data} = e.detail.data
    fireEvent(this, 'edit:action', {action: 'updateMediaRef', index, data})
    e.preventDefault()
    e.stopPropagation()
    this.dialogContent = ''
  }

  openNewMedia() {
    if (!this.edit) return
    this.dialogContent = html`
      <grampsjs-form-new-media
        @object:save="${this._handleNewMediaSave}"
        @object:cancel="${this._handleMediaRefCancel}"
        .appState="${this.appState}"
        dialogTitle="${this._('Add a new media object')}"
      ></grampsjs-form-new-media>
    `
  }

  openMediaRef() {
    if (!this.edit) return
    this.dialogContent = html`
      <grampsjs-form-mediaref
        new
        @object:save="${this._handleMediaRefSave}"
        @object:cancel="${this._handleMediaRefCancel}"
        .appState="${this.appState}"
        objType="${this.objType}"
        dialogTitle=${this._('Select an existing media object')}
      ></grampsjs-form-mediaref>
    `
  }

  _handleNewMediaSave(e) {
    e.preventDefault()
    e.stopPropagation()
    const uploadForm = this.renderRoot.querySelector('grampsjs-form-new-media')
    uploadForm.upload(e.detail.data).then(data => {
      if ('data' in data) {
        fireEvent(this, 'edit:action', {
          action: 'addMediaRef',
          data: {ref: data.data.handle},
        })
      }
    })
    this.dialogContent = ''
  }

  _handleMediaRefSave(e) {
    fireEvent(this, 'edit:action', {action: 'addMediaRef', data: e.detail.data})
    e.preventDefault()
    e.stopPropagation()
    this.dialogContent = ''
  }

  _handleMediaRefCancel() {
    this.dialogContent = ''
  }
}

window.customElements.define('grampsjs-gallery', GrampsjsGallery)
