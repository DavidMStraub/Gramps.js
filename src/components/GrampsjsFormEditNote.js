import {html, css} from 'lit'

import {mdiInformationOutline} from '@mdi/js'

import {GrampsjsObjectForm} from './GrampsjsObjectForm.js'
import './GrampsjsEditor.js'
import './GrampsjsIcon.js'

// Dialog editing the text of an existing note. `data` is the note as Gramps
// stores it; on save, `object:save` carries it with the edited text.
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
    }
  }

  constructor() {
    super()
    this.shared = false
    this.isFormValid = true
  }

  get isValid() {
    return this.isFormValid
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
        .initialData="${this.data.text}"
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
    const text = e.detail.data
    this.isFormValid = text.string.trim() !== ''
    this.data = {...this.data, text}
  }
}

window.customElements.define('grampsjs-form-edit-note', GrampsjsFormEditNote)
