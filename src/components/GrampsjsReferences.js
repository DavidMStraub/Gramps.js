import {html} from 'lit'

import {GrampsjsEditableList} from './GrampsjsEditableList.js'
import {objectDescription, objectDetail, objectTypePlural} from '../util.js'
import {renderIcon} from '../objectRender.js'
import {referenceEventHandles, referenceGroups} from './subObjectRefs.js'

export class GrampsjsReferences extends GrampsjsEditableList {
  static get properties() {
    return {
      profile: {type: Object},
      handle: {type: String},
      _events: {type: Object, state: true},
    }
  }

  constructor() {
    super()
    this.profile = {}
    this.handle = ''
    this.hasAdd = false
    this._events = {}
    this._eventsLang = ''
    this._eventsRequest = ''
  }

  render() {
    if (
      this.data.length === 0 ||
      !this.data[0] ||
      Object.keys(this.data[0]).length === 0
    ) {
      return html``
    }
    const groups = referenceGroups(
      this.data[0],
      this.profile,
      this.handle,
      this._events,
      string => this._(string)
    )
    return html`
      ${groups.map(
        ([type, rows]) => html`
          <h4>${this._(objectTypePlural[type] || type)}</h4>
          <md-list>
            ${rows.map(({object, merged, label}) => {
              const desc = objectDescription(
                type,
                merged,
                this.appState.i18n.strings
              )
              const detail = objectDetail(
                type,
                merged,
                this.appState.i18n.strings,
                this.appState.settings
              ).trim()
              return html`
                <md-list-item
                  type="link"
                  href="/${this._getItemPath(type, object.gramps_id)}"
                >
                  ${label ? html`<span slot="overline">${label}</span>` : ''}
                  <span class="one-line">${desc}</span>
                  <span slot="supporting-text"
                    >${detail || object.gramps_id}</span
                  >
                  ${renderIcon({object, object_type: type}, 'start')}
                </md-list-item>
              `
            })}
          </md-list>
        `
      )}
    `
  }

  willUpdate(changed) {
    if (
      changed.has('data') ||
      changed.has('handle') ||
      (changed.has('appState') &&
        changed.get('appState')?.i18n?.lang !== this.appState.i18n.lang)
    ) {
      this._fetchEvents()
    }
  }

  async _fetchEvents() {
    const lang = this.appState.i18n.lang || 'en'
    const handles = referenceEventHandles(this.data[0], this.handle)
    const known = lang === this._eventsLang ? this._events : {}
    const request = `${lang} ${handles.join(',')}`
    if (
      handles.every(handle => known[handle]) ||
      request === this._eventsRequest
    ) {
      return
    }
    this._eventsRequest = request
    const res = await this.appState.apiGet(
      `/api/events/?handles=${handles.join(',')}&profile=self&locale=${lang}`
    )
    if (request !== this._eventsRequest) {
      return
    }
    this._eventsRequest = ''
    if ('data' in res && lang === (this.appState.i18n.lang || 'en')) {
      this._events = {
        ...known,
        ...Object.fromEntries(res.data.map(event => [event.handle, event])),
      }
      this._eventsLang = lang
    }
  }

  // eslint-disable-next-line class-methods-use-this
  _getItemPath(type, grampsId) {
    return `${type}/${grampsId}`
  }
}

window.customElements.define('grampsjs-references', GrampsjsReferences)
