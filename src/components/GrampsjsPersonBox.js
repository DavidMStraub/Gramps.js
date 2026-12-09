import {html, css} from 'lit'

import '@material/web/button/text-button.js'

import './GrampsjsGallery.js'
import './GrampsjsEvents.js'
import {GrampsjsConnectedComponent} from './GrampsjsConnectedComponent.js'
import {fireEvent} from '../util.js'
import {personProfileName} from '../personName.js'
import {sharedStyles} from '../SharedStyles.js'
import {getSymbols} from '../symbols.js'

export class GrampsjsPersonBox extends GrampsjsConnectedComponent {
  static get styles() {
    return [
      sharedStyles,
      css`
        h2,
        h3,
        h4 {
          font-family: var(--grampsjs-body-font-family);
        }

        h2 {
          font-weight: 500;
          font-size: 22px;
          margin-top: 10px;
          margin-bottom: 0;
        }

        h3 {
          font-weight: 400;
          font-size: 18px;
          margin-top: 24px;
          margin-bottom: 7px;
        }

        :host {
          font-size: 16px;
        }

        .actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
          position: sticky;
          bottom: 0;
          background: var(--md-sys-color-surface-container-high);
          margin-top: 4px;
        }

        .actions md-text-button {
          margin-inline-start: auto;
        }

        p {
          margin-top: 0.6em;
          margin-bottom: 0.6em;
        }

        .dates {
          font-size: 14px;
          color: var(--md-sys-color-on-surface-variant);
          margin-top: 6px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      handle: {type: String},
      name: {type: String},
      // Pre-fetched person data from parent; when set, skips the internal fetch.
      personData: {type: Object},
      // Events of the person's families, with profile, listed with their own.
      familyEvents: {type: Array},
    }
  }

  constructor() {
    super()
    this.handle = ''
    this.name = ''
    this.personData = null
    this.familyEvents = []
  }

  getUrl() {
    if (!this.handle || this.personData) return ''
    const lang = this.appState?.i18n?.lang || 'en'
    return `/api/people/${this.handle}?extend=all&profile=all&locale=${lang}`
  }

  render() {
    if (this.personData) return this.renderContent()
    return super.render()
  }

  renderContent() {
    const person = this.personData || this._data?.data
    if (!person) return ''
    const fullName = personProfileName(person.profile, {unnamed: ''})
    const birthDate = person.profile?.birth?.date || ''
    const birthPlace = person.profile?.birth?.place_name || ''
    const deathDate = person.profile?.death?.date || ''
    const deathPlace = person.profile?.death?.place_name || ''
    const {birthSymbol, deathSymbol} = getSymbols(this.appState.settings, s =>
      this._(s)
    )
    const events = this._events(person)
    return html`
      <h2>${fullName || this.name || this._('Person')}</h2>
      <div class="dates">
        ${birthDate || birthPlace
          ? html`<p>
              ${birthSymbol}
              ${[birthDate, birthPlace].filter(Boolean).join(' · ')}
            </p>`
          : ''}
        ${deathDate || deathPlace
          ? html`<p>
              ${deathSymbol}
              ${[deathDate, deathPlace].filter(Boolean).join(' · ')}
            </p>`
          : ''}
      </div>
      ${person.media_list?.length
        ? html`
            <h3>${this._('Gallery')}</h3>
            <grampsjs-gallery
              .appState="${this.appState}"
              .media="${person.extended?.media || []}"
              .mediaRef="${person.media_list}"
            ></grampsjs-gallery>
          `
        : ''}
      ${events.data.length
        ? html`
            <h3>${this._('Events')}</h3>
            <grampsjs-events
              .appState="${this.appState}"
              .data="${events.data}"
              .profile="${events.profile}"
              .eventRef="${person.event_ref_list || []}"
              sorted
              hideAge
              @grampsjs-events:place-hover="${this._handlePlaceHover}"
            ></grampsjs-events>
          `
        : ''}
      <div class="actions">
        <slot name="actions"></slot>
        <md-text-button href="/person/${person.gramps_id}"
          >${this._('Show Details')}</md-text-button
        >
      </div>
    `
  }

  // The person's own events followed by the family events, with index-aligned
  // profiles; family events are labelled as on the person page.
  _events(person) {
    const own = person.extended?.events || []
    const ownProfiles = person.profile?.events || []
    const family = this.familyEvents || []
    return {
      data: [...own, ...family],
      profile: [
        ...own.map((_, i) => ownProfiles[i]),
        ...family.map(event => ({...event.profile, context: this._('Family')})),
      ],
    }
  }

  renderLoading() {
    return html`
      <h2>
        ${this.name || html`<span class="skeleton skeleton-text">&nbsp;</span>`}
      </h2>
      <span class="skeleton skeleton-text" style="width:60%">&nbsp;</span>
      <span class="skeleton skeleton-text" style="width:80%">&nbsp;</span>
    `
  }

  _handlePlaceHover(e) {
    fireEvent(window, 'map:place-active', {handle: e.detail.handle})
  }
}

window.customElements.define('grampsjs-person-box', GrampsjsPersonBox)
