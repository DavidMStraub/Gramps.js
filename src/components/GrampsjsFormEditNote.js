import {html, css} from 'lit'

import {mdiInformationOutline} from '@mdi/js'

import {GrampsjsObjectForm} from './GrampsjsObjectForm.js'
import './GrampsjsEditor.js'
import './GrampsjsIcon.js'
import {fireEvent} from '../util.js'

// Dialog editing the text of an existing note. `data` is the note as Gramps
// stores it; on save, `object:save` carries it with the edited text. The
// text is read from the editor on save and not kept in `data`, so that the
// editor's initialData stays the saved text.
export class GrampsjsFormEditNote extends GrampsjsObjectForm {
  static get styles() {
    return [
      super.styles,
      css`
        md-dialog {
          width: min(800px, 95vw);
          max-width: 95vw;
          max-block-size: 95vh;
        }

        p.shared {
          display: flex;
          align-items: center;
          gap: 0.5em;
          font-size: 14px;
          color: var(--grampsjs-body-font-color-60);
        }
      `,
    ]
  }

  static get properties() {
    return {
      ...super.properties,
      // the note is also attached to other objects
      shared: {type: Boolean},
      // a save is pending; saving again is disabled until it settles
      saving: {type: Boolean},
      // the text as last saved, the editor's initialData
      _savedText: {type: Object, attribute: false},
    }
  }

  constructor() {
    super()
    this.shared = false
    this.saving = false
    this.isFormValid = true
    this._savedText = undefined
  }

  get isValid() {
    return this.isFormValid && !this.saving
  }

  willUpdate(changed) {
    super.willUpdate?.(changed)
    if (changed.has('data') && this._savedText === undefined) {
      this._savedText = this.data.text
    }
  }

  // The host saved `text`, while the dialog may stay open
  markSaved(text) {
    this._savedText = text
  }

  // No types to fetch. md-dialog.open is set asynchronously; re-render after
  // a microtask so that dialogIsOpen is true and renderForm() runs.
  firstUpdated() {
    Promise.resolve().then(() => this.requestUpdate())
  }

  renderForm() {
    return html`
      ${this.shared
        ? html`<p class="shared">
            <grampsjs-icon
              path="${mdiInformationOutline}"
              color="var(--grampsjs-body-font-color-60)"
            ></grampsjs-icon>
            ${this._(
              'This note is also attached to other objects. Your changes will show there too.'
            )}
          </p>`
        : ''}
      <grampsjs-editor
        id="note-editor-${this.data.handle}"
        allowImages
        savedByForm
        .initialData="${this._savedText}"
        .appState="${this.appState}"
        @formdata:changed="${this._handleEditor}"
        @keydown="${e => e.stopImmediatePropagation()}"
      ></grampsjs-editor>
    `
  }

  get editor() {
    return this.renderRoot.querySelector('grampsjs-editor')
  }

  _handleEditor(e) {
    e.stopPropagation()
    this.isFormValid = e.detail.data.string.trim() !== ''
  }

  _handleDialogSave() {
    fireEvent(this, 'object:save', {
      data: {...this.data, text: this.editor.data},
    })
  }
}

window.customElements.define('grampsjs-form-edit-note', GrampsjsFormEditNote)
