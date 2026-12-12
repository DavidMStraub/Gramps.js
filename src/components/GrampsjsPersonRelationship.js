/*
Component showing the relationship string for two people by handle
*/

import {css, html} from 'lit'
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

// The relationship and number of links of the first chain that goes through
// a marriage and has a relationship, such as {label: 'father-in-law',
// links: 2}, or null if no chain does
export function marriageConnection(paths) {
  for (const path of paths ?? []) {
    const steps = path.steps ?? []
    const label = steps.at(-1)?.relationship_string
    if (label && steps.some(step => step.link === 'spouse')) {
      return {label, links: steps.length - 1}
    }
  }
  return null
}

// The number of parent and child links between two blood relatives, or null
// if they are not blood relatives
export function bloodDistance(data) {
  const origin = data?.distance_common_origin
  const other = data?.distance_common_other
  if (!data?.relationship_string || !(origin >= 0) || !(other >= 0)) {
    return null
  }
  return origin + other
}

// The relationships to show, closest first. A relationship through a
// marriage comes first only if its chain is shorter than the blood
// relationship.
export function orderRelationships(blood, distance, marriage) {
  if (!marriage || marriage.label === blood) {
    return [blood]
  }
  if (marriage.links < distance) {
    return [marriage.label, blood]
  }
  return [blood, marriage.label]
}

export class GrampsjsPersonRelationship extends GrampsjsConnectedComponent {
  static get styles() {
    return [
      super.styles,
      css`
        .other {
          color: var(--grampsjs-body-font-color-60);
        }
      `,
    ]
  }

  static get properties() {
    return {
      person1: {type: String},
      person2: {type: String},
      // show nothing instead of "Not Related", for lists of many people
      hideUnrelated: {type: Boolean, attribute: 'hide-unrelated'},
      // look for a relationship through a marriage only without a blood
      // relationship, for lists of many people: the search is slow, and
      // each person would need one
      bloodFirst: {type: Boolean, attribute: 'blood-first'},
    }
  }

  constructor() {
    super()
    this.person1 = ''
    this.person2 = ''
    this.hideUnrelated = false
    this.bloodFirst = false
  }

  getUrl() {
    return `/api/relations/${this.person1}/${
      this.person2
    }?depth=${relationDepth(this.appState?.dbInfo)}&locale=${
      this.appState.i18n.lang || 'en'
    }`
  }

  // Without a blood relationship, the people may still be related through
  // a marriage, such as a sister-in-law. A distant blood relative may also
  // be related more closely through a marriage, such as a father-in-law
  // who is also a fifteenth cousin: then both are shown, closest first.
  async _updateGetData(url) {
    await super._updateGetData(url)
    const relation = this._data?.data
    if (
      this.getUrl() !== url ||
      this.person1 === this.person2 ||
      relation?.relationship_string === undefined ||
      !supportsRelationPaths(this.appState?.dbInfo)
    ) {
      return
    }
    const blood = relation.relationship_string
    const distance = bloodDistance(relation)
    // a chain through a marriage has at least two links, so it cannot be
    // closer than a parent, sibling or grandparent
    if (blood !== '' && (this.bloodFirst || !(distance > 2))) {
      return
    }
    const data = await this.appState.apiGet(
      `/api/relations/${this.person1}/${this.person2}/paths?max=5&locale=${
        this.appState.i18n.lang || 'en'
      }`
    )
    // the people may have changed while the chains were loading
    if (this.getUrl() !== url) {
      return
    }
    if (blood === '') {
      const label = connectionLabel(data.data)
      if (label) {
        this._data = {data: {...relation, relationship_string: label}}
      }
      return
    }
    const [first, second] = orderRelationships(
      blood,
      distance,
      marriageConnection(data.data)
    )
    if (second) {
      this._data = {
        data: {
          ...relation,
          relationship_string: first,
          other_relationship_string: second,
        },
      }
    }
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
      return this.hideUnrelated ? '' : html`${this._('Not Related')}`
    }
    const other = this._data.data.other_relationship_string
    if (other) {
      return html`${relation}
        <div class="other">${other}</div>`
    }
    return html`${relation}`
  }
}

window.customElements.define(
  'grampsjs-person-relationship',
  GrampsjsPersonRelationship
)
