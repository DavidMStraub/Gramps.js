import {html, css, LitElement} from 'lit'
import {live} from 'lit/directives/live.js'

import '@material/web/dialog/dialog.js'
import '@material/web/button/filled-button.js'
import '@material/web/textfield/filled-text-field.js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/button/text-button.js'
import {
  mdiFormatBold,
  mdiFormatColorHighlight,
  mdiFormatItalic,
  mdiFormatStrikethrough,
  mdiFormatUnderline,
  mdiFile,
  mdiImage,
  mdiInformation,
  mdiClose,
  mdiLink,
  mdiUndo,
  mdiRedo,
} from '@mdi/js'

import {
  sharedStyles,
  iconButtonColorStyles,
  buttonColorStyles,
} from '../SharedStyles.js'
import {fireEvent, hasThumbnail} from '../util.js'
import {
  charLength,
  charSlice,
  domOffsetToChar,
  charToDomOffset,
} from '../charUtils.js'
import {parseHtmlToStyledText} from './styledTextPaste.js'
import {HIGHLIGHT_COLOR, matchInputRule} from './styledTextInputRules.js'
import {
  listBullets,
  listEnter,
  listIndentEdits,
  mapPosition,
} from './styledTextLists.js'
import {listStyles} from './noteLists.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {
  saveDraft,
  getDraft,
  clearDraft,
  clearDraftsWithPrefix,
  getThumbnailUrl,
} from '../api.js'
import {
  IMAGE_PLACEHOLDER,
  inlineImageHandles,
  mediaHandleFromLink,
  mediaLink,
} from '../inlineImages.js'
import './GrampsjsFormSelectObject.js'
import './GrampsjsTimedelta.js'
import './GrampsjsIcon.js'

function capitalize(string) {
  return `${string.charAt(0).toUpperCase()}${string.slice(1)}`
}

/** Escape plain text for safe embedding inside an HTML attribute or element. */
function _escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Sanitize a value for safe interpolation into a CSS style attribute.
 * Applies HTML-attribute escaping (prevents `"` breaking out of style="…")
 * and strips CSS property-injection sequences (`;`, `url(`).
 */
function _safeCssValue(value) {
  return _escapeHtml(String(value ?? '')).replace(/;|url\s*\(/gi, '')
}

function _applyTag(str, tag) {
  const [name, value] = tag
  if (name === 'bold') {
    return `<b>${str}</b>`
  }
  if (name === 'italic') {
    return `<i>${str}</i>`
  }
  if (name === 'underline') {
    return `<u>${str}</u>`
  }
  if (name === 'fontface') {
    return `<span style="font-family:${_safeCssValue(value)}">${str}</span>`
  }
  if (name === 'fontsize') {
    const size = parseFloat(value)
    return Number.isFinite(size)
      ? `<span style="font-size:${size}px;">${str}</span>`
      : str
  }
  if (name === 'fontcolor') {
    return `<span style="color:${_safeCssValue(value)}">${str}</span>`
  }
  if (name === 'highlight') {
    return `<span class="note-highlight" style="--note-highlight-color:${_safeCssValue(
      value
    )}">${str}</span>`
  }
  if (name === 'strikethrough') {
    return `<s>${str}</s>`
  }
  if (name === 'superscript') {
    return `<sup>${str}</sup>`
  }
  if (name === 'subscript') {
    return `<sub>${str}</sub>`
  }
  if (name === 'link') {
    if (!value) return str
    return `<a href="${_escapeHtml(value)}">${str}</a>`
  }
  // not a StyledText tag: the bullet of a list marker, see _getHtml
  if (name === 'list-marker') {
    return `<span class="list-marker" data-bullet="${_escapeHtml(
      value
    )}">${str}</span>`
  }
  const eName = _escapeHtml(String(name ?? ''))
  const eValue = _escapeHtml(String(value ?? ''))
  return `[${eName} ${eValue}]${str}[/${eName}]`
}

// check if tag name is a boolean tag
function isBooleanTag(tagName) {
  const namesBool = [
    'bold',
    'italic',
    'underline',
    'strikethrough',
    'superscript',
    'subscript',
  ]
  if (namesBool.includes(tagName)) {
    return true
  }
  return false
}

// The thumbnail of an inline image, as in GrampsjsNoteContent, so that both
// share the cached file
function _inlineImageUrl(handle, checksum) {
  return getThumbnailUrl(handle, 1000, false, checksum || null)
}

// An image placeholder covered by a media link renders as the image. The
// placeholder stays in the DOM so that character offsets match data.string.
// The thumbnail URL includes the media checksum, so an image whose checksum
// (handle to checksum in `checksums`) is not known yet has no source.
function _inlineImageHtml(str, tags, checksums) {
  if (str !== IMAGE_PLACEHOLDER) return null
  const link = tags.find(([name]) => name === 'link')
  const handle = mediaHandleFromLink(link?.[1])
  if (!handle) return null
  const src = checksums.has(handle)
    ? ` src="${_escapeHtml(_inlineImageUrl(handle, checksums.get(handle)))}"`
    : ''
  return `<span class="inline-image" contenteditable="false"><img data-handle="${_escapeHtml(
    handle
  )}" alt=""${src}>${IMAGE_PLACEHOLDER}</span>`
}

// An inline image whose thumbnail fails to load shows a file icon. The
// placeholder character stays, so character offsets are unaffected.
function _replaceFailedInlineImage(e) {
  const img = e.target
  if (img.tagName !== 'IMG' || !img.closest('.inline-image')) return
  const icon = document.createElement('grampsjs-icon')
  icon.path = mdiFile
  icon.color = 'var(--grampsjs-body-font-color-50)'
  img.replaceWith(icon)
}

// The error event does not bubble, so it is caught in the capture phase
const inlineImageErrorListener = {
  handleEvent: _replaceFailedInlineImage,
  capture: true,
}

function _applyTags(str, tags, checksums) {
  const image = _inlineImageHtml(str, tags, checksums)
  if (image !== null) return image
  // Escape the raw text slice first so that any '<', '>', '&', '"' in
  // data.string are never interpreted as HTML markup when assigned to innerHTML.
  // Subsequent _applyTag calls wrap already-safe content in known-good tags.
  let tstr = _escapeHtml(str)
  tags.forEach(tag => {
    tstr = _applyTag(tstr, tag)
  })
  return tstr
}

// get the number of text characters before a node in a parent
// (returns a Unicode code-point count; see charUtils.js)
function getNumCharBeforeNode(node, parent) {
  let n = 0
  let found = false
  parent.childNodes.forEach(childNode => {
    if (childNode === node) {
      found = true
    }
    if (!found) {
      if (childNode.hasChildNodes()) {
        const [nChild, foundChild] = getNumCharBeforeNode(node, childNode)
        n += nChild
        found = foundChild
      } else if (childNode.nodeType !== Node.COMMENT_NODE) {
        n += charLength(childNode.textContent)
      }
    }
  })
  return [n, found]
}

// get the node at the number of characters in a parent
function getNodeAtNumChar(parent, num) {
  let n = 0
  let found = false
  let node = null
  let nodeLen = 0 // code-point length of the found node (avoids recomputing it)
  parent.childNodes.forEach(childNode => {
    if (!found) {
      if (childNode.nodeType !== Node.COMMENT_NODE) {
        const len = charLength(childNode.textContent)
        n += len
        if (n >= num) {
          found = true
          node = childNode
          nodeLen = len
        }
      }
    }
  })
  if (node !== null && node.hasChildNodes()) {
    return getNodeAtNumChar(node, num - (n - nodeLen))
  }
  return node
}

// Return the Unicode code-point offset of a DOM Range endpoint
// (container + domOffset) measured from the start of root.
function rangeCharPos(container, domOffset, root) {
  const before =
    container === root ? 0 : getNumCharBeforeNode(container, root)[0]
  if (container.nodeType === Node.ELEMENT_NODE) {
    // element endpoints count child nodes, e.g. next to an inline image
    let n = 0
    Array.from(container.childNodes)
      .slice(0, domOffset)
      .forEach(childNode => {
        if (childNode.nodeType !== Node.COMMENT_NODE) {
          n += charLength(childNode.textContent)
        }
      })
    return before + n
  }
  const text = container.nodeValue ?? ''
  return before + domOffsetToChar(text, domOffset)
}

class GrampsjsEditor extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      iconButtonColorStyles,
      buttonColorStyles,
      listStyles,
      css`
        .note {
          font-family: var(
            --grampsjs-note-font-family,
            var(--grampsjs-body-font-family)
          );
          font-size: var(--grampsjs-note-font-size, 17px);
          line-height: var(--grampsjs-note-line-height, 1.5em);
          color: var(--grampsjs-note-color);
          white-space: pre-wrap;
        }

        .framed {
          border: 1px solid var(--mdc-theme-secondary);
          border-radius: 8px;
          padding: 20px 25px;
        }

        #controls {
          margin: 0.7em 0;
          --grampsjs-icon-button-color: var(--grampsjs-body-font-color-50);
        }

        a {
          pointer-events: none;
        }

        .inline-image {
          display: inline-block;
          max-width: 100%;
          margin: 0.5rem 0;
          font-size: 0;
          line-height: 0;
          vertical-align: bottom;
          position: relative;
        }

        /* images are not painted with the text selection */
        .inline-image.selected::after {
          content: '';
          position: absolute;
          inset: 0;
          border-radius: 4px;
          background-color: Highlight;
          opacity: 0.4;
          pointer-events: none;
        }

        .inline-image img {
          display: block;
          max-width: 100%;
          max-height: 20rem;
          border-radius: 4px;
        }

        .inline-image grampsjs-icon {
          display: block;
        }

        .draft-banner {
          background-color: var(--grampsjs-color-shade-230);
          border-radius: 8px;
          padding: 10px 14px;
          margin-bottom: 1em;
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 13px;
          color: var(--grampsjs-text-secondary-color);
        }

        .draft-banner-content {
          flex: 1;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .draft-banner-content grampsjs-icon {
          --grampsjs-icon-size: 18px;
          color: var(--grampsjs-text-secondary-color);
        }

        .draft-banner-actions {
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .draft-banner md-text-button {
          --md-text-button-label-text-size: 13px;
          --grampsjs-button-color: var(--mdc-theme-secondary);
        }

        .draft-banner md-icon-button {
          --md-icon-button-icon-size: 18px;
          --grampsjs-icon-button-color: var(--grampsjs-body-font-color-40);
        }
      `,
    ]
  }

  static get properties() {
    return {
      // The text as last saved, not the text being edited: a draft records
      // it as its base, so that a draft of an older text is not restored,
      // and discarding a draft returns to it. Hosts must not pass the edited
      // text back in while the user types.
      initialData: {type: Object},
      allowImages: {type: Boolean},
      // the form containing the editor saves its text, so the editor ignores
      // the save button of edit mode
      savedByForm: {type: Boolean},
      data: {type: Object},
      cursorPosition: {type: Array},
      _dialogContent: {type: String},
      _showDraftBanner: {type: Boolean},
      _draftTimestamp: {type: Number},
      _canUndo: {type: Boolean},
      _canRedo: {type: Boolean},
    }
  }

  constructor() {
    super()
    this.initialData = {_class: 'StyledText', string: '', tags: []}
    this.data = {_class: 'StyledText', string: '', tags: []}
    this.allowImages = false
    this.savedByForm = false
    this.cursorPosition = [0]
    this._imagePosition = null
    this._dialogContent = null
    // the HTML of the text, made from data before each render
    this._html = ''
    // checksums of the media of inline images by handle, '' when the media
    // object cannot be fetched
    this._checksums = new Map()
    this._checksumRequests = new Set()
    this._showDraftBanner = false
    this._draftTimestamp = 0
    this._canUndo = false
    this._canRedo = false
    this._undoStack = []
    this._redoStack = []
    this._suppressUndo = false
    // Position where tags ending there do not grow when text is typed
    this._tagBoundary = null
    // Debounce timer for draft saving
    this._draftSaveTimer = null
    // Bind methods that need to be added/removed as event listeners
    this._boundHandleSaveButton = this._handleSaveButton.bind(this)
    this._boundHandleBeforeUnload = this._handleBeforeUnload.bind(this)
    this._boundHandleCancel = this._handleCancel.bind(this)
    this._markSelectedImages = this._markSelectedImages.bind(this)
    this._undo = this._undo.bind(this)
    this._redo = this._redo.bind(this)
  }

  _getStorageKey() {
    // Create unique key from page routing + element ID
    const {page, pageId} = this.appState?.path || {page: '', pageId: ''}
    const elementId = this.id || ''
    return `${page}:${pageId}:${elementId}`
  }

  _getStorageKeyPrefix() {
    // Get prefix for clearing all drafts for this page/context
    const {page, pageId} = this.appState?.path || {page: '', pageId: ''}
    return `${page}:${pageId}:`
  }

  reset() {
    this.data = this.initialData
    this.cursorPosition = [0]
    this._undoStack = []
    this._redoStack = []
    this._canUndo = false
    this._canRedo = false
  }

  render() {
    return html`
      ${this._showDraftBanner
        ? html`
            <div class="draft-banner">
              <div class="draft-banner-content">
                <grampsjs-icon
                  path="${mdiInformation}"
                  color="var(--grampsjs-body-font-color-50)"
                ></grampsjs-icon>
                <span>
                  ${this._('Unsaved changes restored')} (<grampsjs-timedelta
                    timestamp="${Math.floor(this._draftTimestamp / 1000)}"
                    locale="${this.appState?.i18n?.lang || 'en'}"
                  ></grampsjs-timedelta
                  >)
                </span>
              </div>
              <div class="draft-banner-actions">
                <md-text-button @click="${this._handleDiscardDraft}">
                  ${this._('Discard')}
                </md-text-button>
                <md-icon-button
                  aria-label="${this._('Close')}"
                  @click="${this._handleDismissBanner}"
                >
                  <grampsjs-icon
                    path="${mdiClose}"
                    color="currentColor"
                  ></grampsjs-icon>
                </md-icon-button>
              </div>
            </div>
          `
        : ''}
      <div id="controls">
        <md-icon-button
          id="btn-bold"
          aria-label="${this._('Bold')}"
          @click="${() => this._handleFormat('bold')}"
        >
          <grampsjs-icon
            path="${mdiFormatBold}"
            color="currentColor"
          ></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="btn-bold" .appState="${this.appState}"
          >${this._('Bold')}</grampsjs-tooltip
        >
        <md-icon-button
          id="btn-italic"
          aria-label="${this._('Italic')}"
          @click="${() => this._handleFormat('italic')}"
        >
          <grampsjs-icon
            path="${mdiFormatItalic}"
            color="currentColor"
          ></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="btn-italic" .appState="${this.appState}"
          >${this._('Italic')}</grampsjs-tooltip
        >
        <md-icon-button
          id="btn-underline"
          aria-label="${this._('Underline')}"
          @click="${() => this._handleFormat('underline')}"
        >
          <grampsjs-icon
            path="${mdiFormatUnderline}"
            color="currentColor"
          ></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="btn-underline" .appState="${this.appState}"
          >${this._('Underline')}</grampsjs-tooltip
        >
        <md-icon-button
          id="btn-strikethrough"
          aria-label="${this._('Strikethrough')}"
          @click="${() => this._handleFormat('strikethrough')}"
        >
          <grampsjs-icon
            path="${mdiFormatStrikethrough}"
            color="currentColor"
          ></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="btn-strikethrough" .appState="${this.appState}"
          >${this._('Strikethrough')}</grampsjs-tooltip
        >
        <md-icon-button
          id="btn-highlight"
          aria-label="${this._('Highlight')}"
          @click="${() => this._handleFormat('highlight')}"
        >
          <grampsjs-icon
            path="${mdiFormatColorHighlight}"
            color="currentColor"
          ></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="btn-highlight" .appState="${this.appState}"
          >${this._('Highlight')}</grampsjs-tooltip
        >
        <md-icon-button
          id="btn-link"
          aria-label="${this._('Link')}"
          @click="${() => this._handleFormat('link')}"
        >
          <grampsjs-icon path="${mdiLink}" color="currentColor"></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="btn-link" .appState="${this.appState}"
          >${this._('Link')}</grampsjs-tooltip
        >
        ${this.allowImages
          ? html`
              <md-icon-button
                id="btn-image"
                aria-label="${this._('Insert image')}"
                @click="${this._handleImageButton}"
              >
                <grampsjs-icon
                  path="${mdiImage}"
                  color="currentColor"
                ></grampsjs-icon>
              </md-icon-button>
              <grampsjs-tooltip for="btn-image" .appState="${this.appState}"
                >${this._('Insert image')}</grampsjs-tooltip
              >
            `
          : ''}
        <md-icon-button
          id="btn-undo"
          aria-label="${this._('Undo')}"
          ?disabled="${!this._canUndo}"
          @click="${this._undo}"
        >
          <grampsjs-icon path="${mdiUndo}" color="currentColor"></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="btn-undo" .appState="${this.appState}"
          >${this._('Undo')}</grampsjs-tooltip
        >
        <md-icon-button
          id="btn-redo"
          aria-label="${this._('Redo')}"
          ?disabled="${!this._canRedo}"
          @click="${this._redo}"
        >
          <grampsjs-icon path="${mdiRedo}" color="currentColor"></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="btn-redo" .appState="${this.appState}"
          >${this._('Redo')}</grampsjs-tooltip
        >
      </div>
      <!-- display: inline -->
      <div
        id="editor-content"
        class="note framed"
        contenteditable="true"
        @beforeinput="${this._handleBeforeInput}"
        @paste="${this._handlePaste}"
        @compositionend="${this._handleCompositionEnd}"
        @keydown="${this._handleKeydown}"
        @mousedown="${this._handleMouseDown}"
        @error="${inlineImageErrorListener}"
        .innerHTML="${live(this._html)}"
      ></div>
      ${this._renderLinkDialog()}
      ${this.allowImages
        ? html`<grampsjs-form-select-object
            hideButton
            objectType="media"
            id="image-select"
            .filter="${obj => hasThumbnail(obj.object?.mime)}"
            .appState="${this.appState}"
            @select-object:changed="${this._handleImageSelected}"
          ></grampsjs-form-select-object>`
        : ''}
    `
  }

  firstUpdated() {
    this._restoreDraft()
  }

  _restoreDraft() {
    const draft = getDraft(this._getStorageKey())
    const initialString = JSON.stringify(this.initialData)
    // A draft is restored only if it differs from the initial data and was
    // started from it; otherwise the text has been saved or changed since.
    if (
      !draft?.data ||
      JSON.stringify(draft.data) === initialString ||
      (draft.base !== undefined && JSON.stringify(draft.base) !== initialString)
    ) {
      if (draft) {
        clearDraft(this._getStorageKey())
      }
      this.reset()
      return
    }

    this.data = draft.data

    // Show banner only if initialData is non-empty (not for new notes)
    if (this.initialData.string && this.initialData.string.trim() !== '') {
      this._showDraftBanner = true
      this._draftTimestamp = draft.timestamp
    }

    // Notify parent component of the restored data
    fireEvent(this, 'formdata:changed', {data: this.data})
  }

  get _editorDiv() {
    return this.renderRoot.getElementById('editor-content')
  }

  // The current selection with endpoints inside this shadow root,
  // or undefined if there is no selection.
  // Browsers without getComposedRanges (#1543: Firefox 115 ESR, Chromium 127)
  // fall back to Chromium's shadowRoot.getSelection() or the document
  // selection, which older Firefox does not retarget to the host.
  _getSelectionRange() {
    const selection = document.getSelection()
    if (!selection) return undefined
    if (selection.getComposedRanges) {
      return selection.getComposedRanges({shadowRoots: [this.shadowRoot]})[0]
    }
    const legacy = this.shadowRoot.getSelection?.() ?? selection
    return legacy.rangeCount > 0 ? legacy.getRangeAt(0) : undefined
  }

  // Code-point offset of a DOM position in the editor. The trailing zero-width
  // space from _getHtml() is not in data.string, so the caret can sit one past
  // the end, e.g. after clicking at the end of a reopened note.
  _charPos(container, domOffset) {
    return Math.min(
      rangeCharPos(container, domOffset, this._editorDiv),
      charLength(this.data.string)
    )
  }

  _handleKeydown(e) {
    if (e.key === 'Escape') {
      this._editorDiv.blur()
      e.preventDefault()
      e.stopPropagation()
      return
    }
    // Tab outside lists keeps moving the focus
    if (
      e.key === 'Tab' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.isComposing
    ) {
      const selection = this._selectionPositions()
      const edits =
        selection && listIndentEdits(this.data.string, ...selection, e.shiftKey)
      if (edits) {
        e.preventDefault()
        e.stopPropagation()
        this._indentList(edits, selection)
        return
      }
    }
    if (e.ctrlKey || e.metaKey) {
      let handled = false
      switch (e.key.toLowerCase()) {
        case 'b':
          this._handleFormat('bold')
          handled = true
          break
        case 'i':
          this._handleFormat('italic')
          handled = true
          break
        case 'u':
          this._handleFormat('underline')
          handled = true
          break
        case 'k':
          this._handleFormat('link')
          handled = true
          break
        case 'x':
          if (e.shiftKey) {
            this._handleFormat('strikethrough')
            handled = true
          }
          break
        case 'h':
          if (e.shiftKey) {
            this._handleFormat('highlight')
            handled = true
          }
          break
        case 'z':
          if (e.shiftKey) {
            this._redo()
          } else {
            this._undo()
          }
          handled = true
          break
        case 'y':
          this._redo()
          handled = true
          break
        default:
          break
      }
      if (handled) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
  }

  // Clicking an inline image selects it, which non-editable elements do not
  // do by themselves in every browser
  _handleMouseDown(e) {
    const image = e.target.closest?.('.inline-image')
    if (!image || e.button !== 0) return
    e.preventDefault()
    this._editorDiv.focus()
    const range = document.createRange()
    range.selectNode(image)
    this._setSelection(
      range.startContainer,
      range.startOffset,
      range.endContainer,
      range.endOffset
    )
  }

  _handleBeforeInput(e) {
    e.preventDefault()
    e.stopPropagation()
    // Paste is handled entirely by _handlePaste (which fires before this event)
    if (e.inputType === 'insertFromPaste') return
    // Undo/redo are handled by _handleKeydown (which fires before this event)
    if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') return
    if (
      [
        'insertText',
        'insertParagraph',
        'insertLineBreak',
        'deleteContentBackward',
        'deleteContentForward',
        'deleteByCut',
        'formatBold',
        'formatItalic',
        'formatUnderline',
      ].includes(e.inputType)
    ) {
      const [range] = e.getTargetRanges()
      const cpStart = this._charPos(range.startContainer, range.startOffset)
      const listEdit =
        e.inputType === 'insertParagraph' && range.collapsed
          ? listEnter(this.data.string, cpStart)
          : null
      if (listEdit) {
        this._continueList(listEdit, cpStart)
      } else if (e.inputType === 'insertText') {
        if (range.startOffset !== range.endOffset) {
          this._deleteText(
            cpStart,
            this._charPos(range.endContainer, range.endOffset)
          )
          this._suppressUndo = true
          this.cursorPosition = [cpStart]
        }
        this._insertText(e.data, cpStart)
        this._suppressUndo = false
        this.cursorPosition = [cpStart + charLength(e.data)]
        this._applyInputRule(cpStart + charLength(e.data))
      } else if (
        e.inputType === 'insertParagraph' ||
        e.inputType === 'insertLineBreak'
      ) {
        if (range.startOffset !== range.endOffset) {
          this._deleteText(
            cpStart,
            this._charPos(range.endContainer, range.endOffset)
          )
          this._suppressUndo = true
        }
        this._insertText('\n', cpStart)
        this._suppressUndo = false
        this.cursorPosition = [cpStart + 1]
        this._applyInputRule(cpStart + 1)
      } else if (
        [
          'deleteContentBackward',
          'deleteContentForward',
          'deleteByCut',
        ].includes(e.inputType)
      ) {
        this._deleteText(
          cpStart,
          this._charPos(range.endContainer, range.endOffset)
        )
        this.cursorPosition = [cpStart]
      } else if (e.inputType === 'formatBold') {
        this._handleFormat('bold')
      } else if (e.inputType === 'formatItalic') {
        this._handleFormat('italic')
      } else if (e.inputType === 'formatUnderline') {
        this._handleFormat('underline')
      }
    } else {
      // eslint-disable-next-line no-console
      console.log(e)
    }
    this.handleChange()
  }

  // Handle all paste operations (fires before beforeinput)
  _handlePaste(e) {
    e.preventDefault()
    e.stopPropagation()
    const range = this._getSelectionRange()
    if (!range) return
    const cpStart = this._charPos(range.startContainer, range.startOffset)
    if (!range.collapsed) {
      this._deleteText(
        cpStart,
        this._charPos(range.endContainer, range.endOffset)
      )
      this._suppressUndo = true
    }
    const htmlData = e.clipboardData?.getData('text/html')
    if (htmlData) {
      const styledText = parseHtmlToStyledText(htmlData)
      this._insertStyledText(styledText, cpStart)
      this.cursorPosition = [cpStart + charLength(styledText.string)]
    } else {
      // Normalize \r\n / \r to \n so data.string matches what the DOM
      // will contain once it's rendered via .innerHTML=.
      const data = (e.clipboardData?.getData('text/plain') ?? '').replace(
        /\r\n|\r/g,
        '\n'
      )
      this._insertText(data, cpStart)
      this.cursorPosition = [cpStart + charLength(data)]
    }
    this._suppressUndo = false
    this.handleChange()
  }

  // also handle composition events
  _handleCompositionEnd(e) {
    e.preventDefault()
    e.stopPropagation()
    const range = this._getSelectionRange()
    if (!range) return
    // The browser has already put the composed text into the DOM before the
    // caret, but it is not in data.string yet
    const dataLen = charLength(e.data)
    const cpStart = Math.max(
      0,
      Math.min(
        rangeCharPos(range.startContainer, range.startOffset, this._editorDiv) -
          dataLen,
        charLength(this.data.string)
      )
    )
    this._insertText(e.data, cpStart)
    this.cursorPosition = [cpStart + dataLen]
    this._applyInputRule(cpStart + dataLen)
    this.handleChange()
  }

  // Turn Markdown-style syntax completed by the character before `cursor`
  // into formatting. A single undo step restores the typed markers.
  _applyInputRule(cursor) {
    const match = matchInputRule(this.data.string, cursor)
    if (!match) return
    const {removals, range, tag, query} = match
    // a bare URL that already carries a link keeps it
    if (removals.length === 0 && this._hasTag('link', range)) return
    this._pushUndo()
    const suppressUndo = this._suppressUndo
    this._suppressUndo = true
    ;[...removals].reverse().forEach(([s, e]) => this._deleteText(s, e))
    if (tag) {
      if (!isBooleanTag(tag.name)) this._removeTag(tag.name, range)
      this._insertTag(tag.name, range, tag.value)
    }
    this._suppressUndo = suppressUndo
    const removed = removals.reduce((n, [s, e]) => n + e - s, 0)
    this.cursorPosition = [cursor - removed]
    this._tagBoundary = cursor - removed
    if (query !== undefined) this._handleLink(range, query)
  }

  // The code-point positions of the start and end of the selection, or null
  _selectionPositions() {
    const range = this._getSelectionRange()
    if (!range) return null
    return [
      this._charPos(range.startContainer, range.startOffset),
      this._charPos(range.endContainer, range.endOffset),
    ]
  }

  // Apply `edit` from listEnter for Enter at `cursor`: the next list item or
  // the end of the list
  _continueList(edit, cursor) {
    this._applyEdits([edit])
    if (edit.text === '') {
      this.cursorPosition = [edit.range[0]]
      return
    }
    // a URL at the end of the item is completed by the newline
    this._applyInputRule(cursor + 1)
    this.cursorPosition = [cursor + charLength(edit.text)]
  }

  // Apply `edits` from listIndentEdits for the selection from start to end
  _indentList(edits, [start, end]) {
    if (edits.length === 0) return
    this._applyEdits(edits)
    this.cursorPosition = (start === end ? [start] : [start, end]).map(pos =>
      mapPosition(edits, pos)
    )
    this.handleChange()
  }

  // Replace the ranges of `edits` (ascending, non-overlapping) by their
  // texts, as one undo step. Tags ending at an edit do not grow over it.
  _applyEdits(edits) {
    this._pushUndo()
    const suppressUndo = this._suppressUndo
    this._suppressUndo = true
    ;[...edits].reverse().forEach(({range: [start, end], text}) => {
      this._deleteText(start, end)
      if (text) {
        this._tagBoundary = start
        this._insertText(text, start)
      }
    })
    this._suppressUndo = suppressUndo
  }

  _handleLink(pos, query = charSlice(this.data.string, pos[0], pos[1])) {
    this._dialogContent = {pos, selectedText: query}
    this._openDialog()
  }

  _handleImageButton() {
    this._imagePosition = this._imageRange()
    const select = this.renderRoot.querySelector('#image-select')
    select.reset()
    select.open()
  }

  // Position for an image: the selection, or the end of the text
  _imageRange() {
    const range = this._getSelectionRange()
    const end = charLength(this.data.string)
    if (!range || !this._editorDiv.contains(range.startContainer)) {
      return [end, end]
    }
    return [
      this._charPos(range.startContainer, range.startOffset),
      this._charPos(range.endContainer, range.endOffset),
    ]
  }

  _handleImageSelected(e) {
    e.stopPropagation()
    const [obj] = e.detail.objects
    const handle = obj?.handle
    if (!handle || !this._imagePosition) return
    if (obj.object?.checksum !== undefined) {
      this._checksums.set(handle, obj.object.checksum)
    }
    const [start, stop] = this._imagePosition
    this._imagePosition = null
    this._pushUndo()
    this._suppressUndo = true
    this._deleteText(start, stop)
    this._insertImage(handle, start)
    this._suppressUndo = false
    this.handleChange()
  }

  // Insert an image on a line of its own at `position` and put the cursor
  // on the line after it
  _insertImage(handle, position) {
    const before =
      position > 0 ? charSlice(this.data.string, position - 1, position) : '\n'
    const after = charSlice(this.data.string, position, position + 1)
    const prefix = before === '\n' ? '' : '\n'
    const suffix = after === '\n' ? '' : '\n'
    const imagePos = position + prefix.length
    const inserted = `${prefix}${IMAGE_PLACEHOLDER}${suffix}`
    this._insertText(inserted, position)
    // a link around the position must not extend over the image
    this._removeTag('link', [position, position + charLength(inserted)])
    this._insertTag('link', [imagePos, imagePos + 1], mediaLink(handle))
    this.cursorPosition = [imagePos + 2]
  }

  _handleSelectObjectsChanged(e) {
    const url = this.shadowRoot.querySelector('#linkurl')
    if (url === null) {
      return
    }
    const [obj] = e.detail.objects
    if (obj.handle) {
      url.value = `gramps://${capitalize(obj.object_type)}/handle/${obj.handle}`
    }
  }

  _handleDialogSave() {
    const url = this.shadowRoot.querySelector('#linkurl')
    if (url === null) {
      return
    }
    const pos = this._dialogContent?.pos
    const {value} = url
    if (value && pos) {
      // first remove, then add, to prevent overlapping tags
      this._removeTag('link', pos)
      this._suppressUndo = true
      this._insertTag('link', pos, value)
      this._suppressUndo = false
      this.handleChange()
    }
    this._dialogContent = null
    this.shadowRoot.querySelector('md-dialog').close()
  }

  _handleDialogCancel() {
    this._dialogContent = null
    this.shadowRoot.querySelector('md-dialog').close()
  }

  _renderLinkDialog() {
    return html`
      <md-dialog @cancel="${e => e.preventDefault()}">
        <span slot="headline">${this._('Link')}</span>
        <div slot="content">
          <p>
            <md-filled-text-field
              id="linkurl"
              label="URL"
              style="width:100%"
            ></md-filled-text-field>
          </p>
          <p>
            <grampsjs-form-select-object
              fixedMenuPosition
              @select-object:changed="${this._handleSelectObjectsChanged}"
              .appState="${this.appState}"
              id="link-select"
              label="${this._('Select')}"
            ></grampsjs-form-select-object>
          </p>
        </div>
        <div slot="actions">
          <md-text-button @click="${this._handleDialogCancel}">
            ${this._('Cancel')}
          </md-text-button>
          <md-filled-button @click="${this._handleDialogSave}">
            ${this._('_Save')}
          </md-filled-button>
        </div>
      </md-dialog>
    `
  }

  _openDialog() {
    const dialog = this.shadowRoot.querySelector('md-dialog')
    if (dialog !== null) {
      const urlField = this.shadowRoot.querySelector('#linkurl')
      if (urlField) {
        urlField.value = ''
      }
      const linkSelect = this.shadowRoot.querySelector('#link-select')
      if (linkSelect) {
        linkSelect.reset()
        linkSelect.initialQuery = this._dialogContent?.selectedText || ''
      }
      dialog.show()
    }
  }

  _handleFormat(type) {
    const range = this._getSelectionRange()
    if (!range) return
    const pos = [
      this._charPos(range.startContainer, range.startOffset),
      this._charPos(range.endContainer, range.endOffset),
    ]
    if (isBooleanTag(type)) {
      if (this._hasTag(type, pos)) {
        // if it's a boolean tag and already selected in the whole range, remove it
        this._removeTag(type, pos)
      } else {
        this._insertTag(type, pos)
      }
    } else if (type === 'link') {
      if (pos[0] === pos[1]) {
        return // no-op on empty selection; a link needs text to wrap
      }
      if (this._hasTag(type, pos)) {
        // if there already is a link in the whole range, remove it
        this._removeTag(type, pos)
      } else {
        this._handleLink(pos)
      }
    } else if (type === 'highlight') {
      const highlighted = this._hasTag(type, pos)
      // replace highlights of other colors in the range
      this._removeTag(type, pos)
      if (!highlighted && pos[0] < pos[1]) {
        this._suppressUndo = true
        this._insertTag(type, pos, HIGHLIGHT_COLOR)
        this._suppressUndo = false
      }
    }
    this.cursorPosition = pos
    this.handleChange()
  }

  _pushUndo() {
    if (this._suppressUndo) return
    this._undoStack.push({data: this.data, cursorPosition: this.cursorPosition})
    if (this._undoStack.length > 100) {
      this._undoStack.shift()
    }
    this._redoStack = []
    this._canUndo = true
    this._canRedo = false
  }

  _undo() {
    if (this._undoStack.length === 0) return
    this._redoStack.push({data: this.data, cursorPosition: this.cursorPosition})
    const snapshot = this._undoStack.pop()
    this._tagBoundary = null
    this.data = snapshot.data
    this.cursorPosition = snapshot.cursorPosition
    this._canUndo = this._undoStack.length > 0
    this._canRedo = true
    this.handleChange()
  }

  _redo() {
    if (this._redoStack.length === 0) return
    this._undoStack.push({data: this.data, cursorPosition: this.cursorPosition})
    const snapshot = this._redoStack.pop()
    this._tagBoundary = null
    this.data = snapshot.data
    this.cursorPosition = snapshot.cursorPosition
    this._canUndo = true
    this._canRedo = this._redoStack.length > 0
    this.handleChange()
  }

  handleChange() {
    // Dismiss banner on first edit
    if (this._showDraftBanner) {
      this._showDraftBanner = false
    }
    fireEvent(this, 'formdata:changed', {
      data: this.data,
      storageKeyPrefix: this._getStorageKeyPrefix(),
    })
    this._saveDraftDebounced()
  }

  _saveDraftDebounced() {
    // Clear existing timer
    if (this._draftSaveTimer) {
      clearTimeout(this._draftSaveTimer)
    }
    // Set new timer to save draft after 2000ms
    this._draftSaveTimer = setTimeout(() => {
      this._saveDraftNow()
    }, 2000)
  }

  _saveDraftNow() {
    // If data is empty, clear the draft instead of saving
    if (!this.data.string || this.data.string.trim() === '') {
      clearDraft(this._getStorageKey())
    } else {
      saveDraft(this._getStorageKey(), this.data, this.initialData)
    }
  }

  // Drop the pending and the stored draft. Hosts call this after saving or
  // cancelling the edit.
  discardDraft() {
    if (this._draftSaveTimer) {
      clearTimeout(this._draftSaveTimer)
      this._draftSaveTimer = null
    }
    clearDraft(this._getStorageKey())
  }

  _handleBeforeUnload() {
    // Save draft immediately when page is closing/refreshing
    this._saveDraftNow()
  }

  _handleDismissBanner() {
    this._showDraftBanner = false
  }

  _handleDiscardDraft() {
    // Reset to original data and dismiss banner
    this.reset()
    this._showDraftBanner = false
    this.discardDraft()
  }

  _insertTag(tagname, range, value = null) {
    this._pushUndo()
    this.data = {
      ...this.data,
      tags: this._cleanTags([
        ...this.data.tags,
        {name: tagname, ranges: [range], value},
      ]),
    }
  }

  // FIXME
  _hasTag(tagname, range) {
    const tags = this._cleanTags(this.data.tags).filter(
      tag => tag.name === tagname
    )
    if (tags === undefined || tags.length === 0) {
      return false
    }
    // eslint-disable-next-line prefer-spread
    const ranges = [].concat
      .apply(
        [],
        tags.map(tag => tag.ranges || [])
      )
      .sort((r1, r2) => r1[0] - r2[0])
    let charCovered = 0
    for (let i = 0; i < ranges.length; i += 1) {
      if (ranges[i][1] <= range[0]) {
        // not there yet
      } else {
        // number of overlapping characters
        charCovered += Math.max(
          0,
          Math.min(ranges[i][1], range[1]) - Math.max(ranges[i][0], range[0])
        )
        if (ranges[i][0] >= range[1]) {
          // already passed
          break
        }
      }
    }
    // true if all characters overlapped
    if (charCovered === range[1] - range[0]) {
      return true
    }
    return false
  }

  _removeTag(tagname, range) {
    if (range[1] <= range[0]) {
      return
    }
    this._pushUndo()
    this.data = {
      ...this.data,
      tags: this._cleanTags([
        // tags of different type: don't touch
        ...this.data.tags.filter(tag => tag.name !== tagname),
        // tags of our type: change ranges
        ...this.data.tags
          .filter(tag => tag.name === tagname)
          .map(tag => ({
            ...tag,
            ranges: tag.ranges.reduce((rangesNew, tagRange) => {
              // no overlap
              if (tagRange[0] >= range[1] || tagRange[1] <= range[0]) {
                // just append
                return [...rangesNew, tagRange]
              }
              // inside
              if (tagRange[0] >= range[0] && tagRange[1] <= range[1]) {
                // don't append
                return rangesNew
              }
              // contains
              if (tagRange[0] < range[0] && tagRange[1] > range[1]) {
                // appent two parts
                return [
                  ...rangesNew,
                  [tagRange[0], range[0]],
                  [range[1], tagRange[1]],
                ]
              }
              // overlaps right
              if (tagRange[0] >= range[0]) {
                // cut at range[1]
                return [...rangesNew, [range[1], tagRange[1]]]
              }
              // overlaps left
              if (tagRange[1] <= range[1]) {
                // cut at range[0]
                return [...rangesNew, [tagRange[0], range[0]]]
              }
              return rangesNew
            }, []),
          })),
      ]),
    }
  }

  // sort, combine, and clean up tags
  _cleanTags(tags) {
    // get unique tag names
    let tagsClean = []
    // names corresponding to boolean tags
    const names = [...new Set(tags.map(tag => tag.name))]
    names.forEach(tagname => {
      const nameTags = tags.filter(tag => tag.name === tagname)
      if (isBooleanTag(tagname)) {
        tagsClean = [...tagsClean, ...this._cleanTagsBool(nameTags)]
      } else {
        tagsClean = [...tagsClean, ...this._cleanTagsNonBool(nameTags)]
      }
    })
    return tagsClean
  }

  // eslint-disable-next-line class-methods-use-this
  _cleanTagsBool(tags) {
    if (tags.length === 0) {
      return []
    }
    const {name} = tags[0]
    const ranges = tags
      // combine all ranges
      .reduce((arr, tag) => [...arr, ...tag.ranges], [])
      // sort by start index
      .sort((r1, r2) => r1[0] - r2[0])
      // drop vanishing ranges
      .filter(r => r[1] > r[0])
      .reduce((rangesNew, range) => {
        const L = rangesNew.length
        if (L > 0 && range[0] <= rangesNew[L - 1][1]) {
          // if range has overlap with previous, merge them
          const rangeMerged = [
            rangesNew[L - 1][0],
            Math.max(range[1], rangesNew[L - 1][1]),
          ]
          return [...rangesNew.slice(0, -1), rangeMerged]
        }
        // default: just append
        return [...rangesNew, range]
      }, [])
    return [{name, ranges, value: null}]
  }

  // eslint-disable-next-line class-methods-use-this
  _cleanTagsNonBool(tags) {
    if (tags.length === 0) {
      return []
    }
    // remove collapsed ranges, then tags that don't have ranges
    return tags
      .map(tag => ({
        ...tag,
        ranges: tag.ranges.filter(r => r[0] < r[1]),
      }))
      .filter(tag => tag.ranges.length > 0)
  }

  // insert string at position (position is a Unicode code-point offset)
  // Tags ending at `position` grow with the inserted text, except at the
  // tag boundary left by an input rule
  _insertText(str, position, {skipUndo = false} = {}) {
    if (!skipUndo) this._pushUndo()
    const strLen = charLength(str)
    const keepEnd = this._tagBoundary === position
    this._tagBoundary = null
    // an image link always covers just its placeholder
    const afterImage =
      position > 0 &&
      charSlice(this.data.string, position - 1, position) === IMAGE_PLACEHOLDER
    this.data = {
      ...this.data,
      string:
        charSlice(this.data.string, 0, position) +
        str +
        charSlice(this.data.string, position),
      tags: this._cleanTags(
        this.data.tags.map(tag => ({
          ...tag,
          ranges: tag.ranges.map(([start, end]) => [
            start < position ? start : start + strLen,
            end < position ||
            (end === position &&
              (keepEnd || (afterImage && tag.name === 'link')))
              ? end
              : end + strLen,
          ]),
        }))
      ),
    }
  }

  // insert a StyledText fragment {string, tags} at position, preserving existing tags
  _insertStyledText({string, tags}, position) {
    this._pushUndo()
    // _insertText inserts the plain text and shifts all existing tags past `position`
    this._insertText(string, position, {skipUndo: true})
    // Add the pasted formatting tags, each range shifted by the insertion position
    const newTags = (tags || []).map(tag => ({
      ...tag,
      ranges: tag.ranges.map(r => [r[0] + position, r[1] + position]),
    }))
    if (newTags.length > 0) {
      this.data = {
        ...this.data,
        tags: this._cleanTags([...this.data.tags, ...newTags]),
      }
    }
  }

  // remove string between positions (posStart/posEnd are Unicode code-point offsets)
  _deleteText(posStart, posEnd) {
    const d = posEnd - posStart
    if (d <= 0) {
      return
    }
    this._pushUndo()
    this._tagBoundary = null
    this.data = {
      ...this.data,
      string:
        charSlice(this.data.string, 0, posStart) +
        charSlice(this.data.string, posEnd),
      // for tags, need to shift by str.length all values after position
      tags: this._cleanTags(
        this.data.tags.map(tag => ({
          ...tag,
          ranges: tag.ranges.map(range =>
            // eslint-disable-next-line no-nested-ternary
            range.map(x => (x < posStart ? x : x > posEnd ? x - d : posStart))
          ),
        }))
      ),
    }
  }

  willUpdate(changed) {
    if (changed.has('data')) {
      this._html = this._getHtml()
      this._fetchChecksums()
    }
  }

  // Fetch the checksums of inline images not known yet
  _fetchChecksums() {
    for (const handle of inlineImageHandles(this.data)) {
      if (!this._checksums.has(handle) && !this._checksumRequests.has(handle)) {
        this._fetchChecksum(handle)
      }
    }
  }

  async _fetchChecksum(handle) {
    this._checksumRequests.add(handle)
    const res = await this.appState.apiGet(`/api/media/${handle}`)
    this._checksumRequests.delete(handle)
    this._setChecksum(handle, res?.data?.checksum ?? '')
  }

  // Shows the images of the media with `handle`. They get their source in
  // place, as a render would move the cursor; _html matches them for the
  // next render.
  _setChecksum(handle, checksum) {
    this._checksums.set(handle, checksum)
    this._html = this._getHtml()
    const src = _inlineImageUrl(handle, checksum)
    for (const img of this.renderRoot.querySelectorAll('.inline-image img')) {
      if (img.dataset.handle === handle && !img.hasAttribute('src')) {
        img.setAttribute('src', src)
      }
    }
  }

  updated() {
    this._markSelectedImages()
    // set selection
    const div = this.shadowRoot.querySelector('div.note')
    const start = this._domPoint(div, this.cursorPosition[0])
    if (start === null) return
    if (this.cursorPosition.length === 1) {
      // no selection but only cursor
      this._setCursor(...start)
    } else {
      const end = this._domPoint(div, this.cursorPosition[1])
      if (end !== null) this._setSelection(...start, ...end)
    }
  }

  // Mark the inline images inside the selection
  _markSelectedImages() {
    const div = this._editorDiv
    if (!div) return
    const range = this._getSelectionRange()
    const active =
      range && !range.collapsed && div.contains(range.startContainer)
    let domRange = null
    if (active) {
      domRange = document.createRange()
      domRange.setStart(range.startContainer, range.startOffset)
      domRange.setEnd(range.endContainer, range.endOffset)
    }
    for (const image of div.querySelectorAll('.inline-image')) {
      image.classList.toggle(
        'selected',
        domRange !== null && domRange.intersectsNode(image)
      )
    }
  }

  // DOM node and offset for a code-point position in the editor. Positions
  // at an inline image resolve to just before or after it, outside the
  // non-editable wrapper.
  // eslint-disable-next-line class-methods-use-this
  _domPoint(div, charPos) {
    const node = getNodeAtNumChar(div, charPos)
    if (node === null) return null
    const offset = getNumCharBeforeNode(node, div)[0]
    const image =
      node.nodeType === Node.ELEMENT_NODE
        ? node.closest('.inline-image')
        : node.parentElement?.closest('.inline-image')
    if (image) {
      const index = Array.from(image.parentNode.childNodes).indexOf(image)
      const imageStart = getNumCharBeforeNode(image, div)[0]
      return [image.parentNode, charPos > imageStart ? index + 1 : index]
    }
    // charPos is in code points; convert to UTF-16 for the DOM API
    const text = node.nodeValue ?? node.textContent ?? ''
    return [node, charToDomOffset(text, charPos - offset)]
  }

  // eslint-disable-next-line class-methods-use-this
  _setCursor(node, offset) {
    document.getSelection().collapse(node, offset)
  }

  // eslint-disable-next-line class-methods-use-this
  _setSelection(nodeStart, offsetStart, nodeEnd, offsetEnd) {
    const selection = window.getSelection()
    if (selection.rangeCount > 0) {
      selection.removeAllRanges()
    }
    const range = document.createRange()
    range.setStart(nodeStart, offsetStart)
    range.setEnd(nodeEnd, offsetEnd)
    selection.addRange(range)
  }

  _getTagArray() {
    const tags = this.data.tags || []
    const tagsNew = []
    tags.forEach(tag => {
      tag.ranges.forEach(range => {
        tagsNew.push([range[0], 'start', tag.name, tag.value])
        tagsNew.push([range[1], 'end', tag.name, tag.value])
      })
    })
    tagsNew.sort((a, b) => a[0] - b[0])
    return tagsNew
  }

  // The list markers with bullets take part as tags, so that their bullets
  // cover the marker characters with any formatting
  _getHtml() {
    let str = ''
    const bullets = listBullets(this.data.string).flatMap(({pos, bullet}) => [
      [pos, 'start', 'list-marker', bullet],
      [pos + 1, 'end', 'list-marker', bullet],
    ])
    const tags = [...this._getTagArray(), ...bullets].sort(
      (a, b) => a[0] - b[0]
    )
    let activeTags = []
    let i = 0
    tags.forEach(tag => {
      const [j, t, name, value] = tag
      str = `${str}${
        j > i
          ? _applyTags(
              charSlice(this.data.string, i, j),
              activeTags,
              this._checksums
            )
          : ''
      }`
      if (t === 'start') {
        activeTags.push([name, value])
      } else {
        activeTags = activeTags.filter(_tag => _tag[0] !== name)
      }
      i = j
    })
    str = `${str}${_applyTags(
      charSlice(this.data.string, i),
      activeTags,
      this._checksums
    )}`
    // Add zero-width space at the end to make trailing newlines visible
    return `${str}\u200B`
  }

  _handleSaveButton() {
    if (this.savedByForm) {
      return
    }
    // Cancel any pending draft save
    if (this._draftSaveTimer) {
      clearTimeout(this._draftSaveTimer)
      this._draftSaveTimer = null
    }

    fireEvent(this, 'edit:action', {
      action: 'updateProp',
      data: {text: this.data},
      editorDraftPrefix: this._getStorageKeyPrefix(),
    })
    fireEvent(this, 'edit-mode:off')
  }

  _handleCancel() {
    // Cancel any pending draft save
    if (this._draftSaveTimer) {
      clearTimeout(this._draftSaveTimer)
      this._draftSaveTimer = null
    }
    // Clear all drafts for this page/context when user explicitly cancels editing
    clearDraftsWithPrefix(this._getStorageKeyPrefix())
  }

  connectedCallback() {
    super.connectedCallback()
    window.addEventListener('edit-mode:save', this._boundHandleSaveButton)
    window.addEventListener('beforeunload', this._boundHandleBeforeUnload)
    window.addEventListener('edit:cancel', this._boundHandleCancel)
    window.addEventListener('object:cancel', this._boundHandleCancel)
    document.addEventListener('selectionchange', this._markSelectedImages)
  }

  disconnectedCallback() {
    window.removeEventListener('edit-mode:save', this._boundHandleSaveButton)
    window.removeEventListener('beforeunload', this._boundHandleBeforeUnload)
    window.removeEventListener('edit:cancel', this._boundHandleCancel)
    window.removeEventListener('object:cancel', this._boundHandleCancel)
    document.removeEventListener('selectionchange', this._markSelectedImages)
    // Clear any pending draft save timer
    if (this._draftSaveTimer) {
      clearTimeout(this._draftSaveTimer)
      this._draftSaveTimer = null
    }
    super.disconnectedCallback()
  }
}

window.customElements.define('grampsjs-editor', GrampsjsEditor)
