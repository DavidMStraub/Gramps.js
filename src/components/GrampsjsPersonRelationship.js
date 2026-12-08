/*
Component showing the relationship string for two people by handle
*/

import {html} from 'lit'
import {GrampsjsConnectedComponent} from './GrampsjsConnectedComponent.js'
import {apiVersionAtLeast} from '../util.js'

// The chains of family links between two people are available from Gramps
// Web API 3.26 on
export function supportsRelationPaths(dbInfo) {
  return apiVersionAtLeast(dbInfo, 3, 26)
}

// The generations searched for a common ancestor. From Gramps Web API 3.27
// on, the search reads only the ancestors it needs, so it stays fast up to
// 99 generations.
export function relationDepth(dbInfo) {
  return apiVersionAtLeast(dbInfo, 3, 27) ? 99 : 20
}

// The relationship of the last person on the first chain that has one, such
// as "sister-in-law", or '' if no chain has one. Chains run shortest first.
export function connectionLabel(paths) {
  for (const path of paths ?? []) {
    const label = path.steps?.at(-1)?.relationship_string
    if (label) {
      return label
    }
  }
  return ''
}

export class GrampsjsPersonRelationship extends GrampsjsConnectedComponent {
  static get properties() {
    return {
      person1: {type: String},
      person2: {type: String},
    }
  }

  constructor() {
    super()
    this.person1 = ''
    this.person2 = ''
  }

  getUrl() {
    return `/api/relations/${this.person1}/${
      this.person2
    }?depth=${relationDepth(this.appState?.dbInfo)}&locale=${
      this.appState.i18n.lang || 'en'
    }`
  }

  // Without a blood relationship, the people may still be related through
  // a marriage, such as a sister-in-law
  async _updateGetData(url) {
    await super._updateGetData(url)
    if (
      this.getUrl() !== url ||
      this.person1 === this.person2 ||
      this._data?.data?.relationship_string !== '' ||
      !supportsRelationPaths(this.appState?.dbInfo)
    ) {
      return
    }
    const data = await this.appState.apiGet(
      `/api/relations/${this.person1}/${this.person2}/paths?max=5&locale=${
        this.appState.i18n.lang || 'en'
      }`
    )
    const label = connectionLabel(data.data)
    // the people may have changed while the chains were loading
    if (!label || this.getUrl() !== url) {
      return
    }
    this._data = {data: {...this._data.data, relationship_string: label}}
  }

  // eslint-disable-next-line class-methods-use-this
  renderLoading() {
    return html`<span class="skeleton" style="width:7em;">&nbsp;</span>`
  }

  renderContent() {
    const relation = this._data?.data?.relationship_string
    if (this.person1 === this.person2) {
      return html`${this._('self')}`
    }
    if (relation === undefined) {
      return html`&nbsp;`
    }
    if (relation === '') {
      return html`${this._('Not Related')}`
    }
    return html`${relation}`
  }
}

window.customElements.define(
  'grampsjs-person-relationship',
  GrampsjsPersonRelationship
)
