/*
What a site admin can do with a family tree in the server administration.
The methods edit, disable, enable and own take the tree to act on; all but
enable ask in a dialog first.
*/

import {html, css, LitElement} from 'lit'

import '@material/web/dialog/dialog.js'
import '@material/web/button/filled-button.js'
import '@material/web/button/text-button.js'
import '@material/web/textfield/filled-text-field.js'

import {sharedStyles} from '../SharedStyles.js'
import {supportsLimitRemoval} from '../adminConsole.js'
import {getTreeId, joinTree} from '../api.js'
import {fireEvent} from '../util.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'

// The unit of the media limit, as in formatBytes
const GIGABYTE = 1e9

// The limits by their field, with the unit they are entered in
const LIMITS = {
  people: {key: 'quota_people', unit: 1},
  media: {key: 'quota_media', unit: GIGABYTE},
  ai: {key: 'quota_ai', unit: 1},
}

const toText = (limit, unit) =>
  limit === null || limit === undefined ? '' : String(limit / unit)

class GrampsjsTreeActions extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        md-dialog {
          width: min(480px, calc(100% - 48px));
        }

        md-filled-text-field {
          width: 100%;
          margin-bottom: 16px;
        }

        .error {
          color: var(--grampsjs-alert-error-font-color);
          font-size: 15px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      _tree: {state: true},
      // the dialog shown: edit, disable or own
      _dialog: {state: true},
      // what the fields of the edit dialog hold
      _fields: {state: true},
      _saving: {state: true},
      _error: {state: true},
    }
  }

  constructor() {
    super()
    this._tree = null
    this._dialog = ''
    this._fields = {}
    this._saving = false
    this._error = ''
  }

  edit(tree) {
    this._fields = this._initialFields(tree)
    this._show('edit', tree)
  }

  disable(tree) {
    this._show('disable', tree)
  }

  own(tree) {
    this._show('own', tree)
  }

  async enable(tree) {
    const res = await this._post(tree, 'enable')
    if ('error' in res) {
      fireEvent(this, 'grampsjs:error', {message: res.error})
      return
    }
    fireEvent(this, 'tree:changed')
  }

  _show(dialog, tree) {
    this._tree = tree
    this._dialog = dialog
    this._saving = false
    this._error = ''
    this.renderRoot.querySelector('md-dialog').show()
  }

  // eslint-disable-next-line class-methods-use-this
  _initialFields(tree) {
    return {
      name: tree.name ?? '',
      ...Object.fromEntries(
        Object.entries(LIMITS).map(([field, {key, unit}]) => [
          field,
          toText(tree[key], unit),
        ])
      ),
    }
  }

  get _canRemoveLimits() {
    return supportsLimitRemoval(this.appState.dbInfo)
  }

  // What to send to the API for the changed fields, or null if one of them is
  // invalid
  get _changes() {
    const initial = this._initialFields(this._tree)
    const changes = {}
    const name = this._fields.name.trim()
    if (name === '') {
      return null
    }
    if (name !== initial.name) {
      changes.name = name
    }
    const changed = Object.keys(LIMITS).filter(
      field => this._fields[field].trim() !== initial[field]
    )
    for (const field of changed) {
      const {key, unit} = LIMITS[field]
      const text = this._fields[field].trim()
      // a fraction of a gigabyte is a whole number of bytes
      const amount = Number(text) * unit
      const limit = unit === 1 ? amount : Math.round(amount)
      if (text === '') {
        if (!this._canRemoveLimits) {
          return null
        }
        changes[key] = null
      } else if (Number.isInteger(limit) && limit >= 0) {
        changes[key] = limit
      } else {
        return null
      }
    }
    return changes
  }

  render() {
    const {headline, content, button, action, isValid} = this._content()
    return html`
      <md-dialog @cancel="${this._handleCancel}">
        <div slot="headline">${headline}</div>
        <div slot="content">
          ${content}
          ${this._error
            ? html`<p class="error" role="alert">${this._error}</p>`
            : ''}
        </div>
        <div slot="actions">
          <md-text-button
            ?disabled="${this._saving}"
            @click="${() => this._close()}"
            >${this._('Cancel')}</md-text-button
          >
          <md-filled-button
            ?disabled="${!isValid || this._saving}"
            @click="${() => this._run(action)}"
            >${button}</md-filled-button
          >
        </div>
      </md-dialog>
    `
  }

  _content() {
    switch (this._dialog) {
      case 'edit':
        return {
          headline: this._('Edit tree'),
          content: this._renderFields(),
          button: this._('_Save'),
          action: () => this._save(),
          isValid: this._changes !== null,
        }
      case 'disable':
        return {
          headline: this._('Disable tree'),
          content: html`<p>${this._tree.name}</p>
            <p>
              ${this._(
                'While a tree is disabled, its users cannot sign in. Those who are signed in lose access within a few minutes. No data is deleted.'
              )}
            </p>`,
          button: this._('Disable tree'),
          action: () => this._post(this._tree, 'disable'),
          isValid: true,
        }
      case 'own':
        return {
          headline: this._('Make it my own tree'),
          content: html`<p>${this._tree.name}</p>
            <p>
              ${this._(
                'You will open this tree when you sign in, and stay a server administrator.'
              )}
            </p>`,
          button: this._('Make it my own tree'),
          action: () => joinTree(this.appState, this._tree.id),
          isValid: true,
        }
      default:
        return {}
    }
  }

  _renderFields() {
    const hintFor = field =>
      this._tree[LIMITS[field].key] == null || this._canRemoveLimits
        ? this._('Leave empty for no limit')
        : this._('A limit can be changed, but not removed.')
    return html`
      ${this._renderField('name', this._('Tree name'))}
      ${this._renderField('people', this._('Maximum number of people'), {
        type: 'number',
        hint: hintFor('people'),
      })}
      ${this._renderField('media', this._('Maximum size of media files (GB)'), {
        type: 'number',
        hint: hintFor('media'),
      })}
      ${this._canRemoveLimits && this.appState.dbInfo?.server?.chat
        ? this._renderField('ai', this._('Maximum number of chat messages'), {
            type: 'number',
            hint: this._(
              'Counted in total and not per month. Leave empty for no limit.'
            ),
          })
        : ''}
    `
  }

  _renderField(key, label, {type = 'text', hint = ''} = {}) {
    return html`<md-filled-text-field
      id="${key}"
      type="${type}"
      step="${key === 'media' ? 'any' : '1'}"
      label="${label}"
      supporting-text="${hint}"
      .value="${this._fields[key]}"
      ?disabled="${this._saving}"
      @input="${e => {
        this._fields = {...this._fields, [key]: e.target.value}
      }}"
    ></md-filled-text-field>`
  }

  // Leaving while a change is being saved would hide the outcome
  _handleCancel(e) {
    if (this._saving) {
      e.preventDefault()
    }
  }

  _close() {
    this.renderRoot.querySelector('md-dialog').close()
  }

  async _run(action) {
    if (this._saving) {
      return
    }
    this._saving = true
    this._error = ''
    const res = await action()
    this._saving = false
    if ('error' in res) {
      this._error = res.error
      return
    }
    this._close()
    fireEvent(this, this._dialog === 'own' ? 'tree:joined' : 'tree:changed')
  }

  async _save() {
    const changes = this._changes
    if (Object.keys(changes).length === 0) {
      return {}
    }
    return this.appState.apiPut(`/api/trees/${this._tree.id}`, changes, {
      // the app shows the name of the user's own tree
      dbChanged: this._tree.id === getTreeId(),
    })
  }

  _post(tree, action) {
    return this.appState.apiPost(
      `/api/trees/${tree.id}/${action}`,
      {},
      {dbChanged: false}
    )
  }
}

window.customElements.define('grampsjs-tree-actions', GrampsjsTreeActions)
