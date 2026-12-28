import {html, css} from 'lit'
import '@material/web/button/filled-tonal-button.js'
import '@material/web/button/text-button.js'
import '@material/web/iconbutton/filled-tonal-icon-button.js'
import '@material/web/menu/menu.js'
import '@material/web/menu/menu-item.js'
import '@material/web/chips/chip-set'
import '@material/web/chips/filter-chip'
import {
  mdiAccountPlus,
  mdiFamilyTree,
  mdiDna,
  mdiSearchWeb,
  mdiTimelineOutline,
  mdiMap,
} from '@mdi/js'
import {GrampsjsObject} from './GrampsjsObject.js'
import {buttonColorStyles} from '../SharedStyles.js'
import {getSymbols} from '../symbols.js'
import './GrampsjsImg.js'
import './GrampsjsEditGender.js'
import {hasConnectionRule} from './GrampsjsPersonRelationship.js'
import './GrampsjsFormExternalSearch.js'
import {
  fireEvent,
  getGregorianYears,
  objectIconPath,
  menuSelectionHandler,
} from '../util.js'
import {getDateYear} from '../date.js'
import {personProfileName} from '../personName.js'
import {treeViewPath} from '../treeDefaults.js'

function getExternalSearchYear(profileDate, eventDate) {
  if (eventDate) {
    const year = getGregorianYears(eventDate)[0]
    return Number.isInteger(year) && year ? `${year}` : ''
  }
  return getDateYear(profileDate)
}

export class GrampsjsPerson extends GrampsjsObject {
  static get styles() {
    return [
      super.styles,
      buttonColorStyles,
      css`
        .profile-picture-actions {
          position: relative;
        }

        .profile-picture-placeholder {
          width: 200px;
          height: 200px;
          border: 2px dashed var(--mdc-theme-secondary);
          border-radius: 50%;
          background: transparent;
          color: var(--mdc-theme-secondary);
          --md-text-button-container-shape: 50%;
          --grampsjs-button-color: var(--mdc-theme-secondary);
          box-sizing: border-box;
        }

        .profile-picture-content {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          max-width: 150px;
          white-space: normal;
        }

        .profile-picture-placeholder:hover {
          background: var(--md-sys-color-secondary-container);
          --md-text-button-hover-label-text-color: var(
            --md-sys-color-on-secondary-container
          );
        }

        .profile-picture-placeholder:focus-visible {
          outline: 2px solid var(--mdc-theme-secondary);
          outline-offset: 4px;
        }

        span.event {
          display: inline-block;
        }

        .events-chips {
          margin-bottom: 16px;
        }

        .events-chips md-filter-chip {
          --md-sys-color-secondary-container: var(
            --md-sys-color-surface-variant
          );
          --md-sys-color-on-secondary-container: var(
            --md-sys-color-on-surface-variant
          );
        }

        p.button-list.labeled {
          display: none;
        }

        p.button-list.icon-only md-filled-tonal-icon-button {
          --md-filled-tonal-icon-button-container-width: 48px;
          --md-filled-tonal-icon-button-container-height: 48px;
        }

        @container (min-width: 600px) {
          p.button-list.labeled {
            display: flex;
          }

          p.button-list.icon-only {
            display: none;
          }
        }
      `,
    ]
  }

  static get properties() {
    return {
      homePersonDetails: {type: Object},
      timelineData: {type: Array},
      _showFamilyEvents: {type: Boolean},
      _showRelatedEvents: {type: Boolean},
    }
  }

  constructor() {
    super()
    this.homePersonDetails = {}
    this._objectsName = 'People'
    this._objectEndpoint = 'people'
    this._objectIcon = objectIconPath.person
    this._showReferences = false
    this.timelineData = []
    this._showFamilyEvents = false
    this._showRelatedEvents = false
  }

  renderPicture() {
    if (this.data?.media_list?.length) {
      return super.renderPicture()
    }
    if (!this.edit || this.preview) {
      return html``
    }
    return html`
      <div class="profile-picture-actions">
        <md-text-button
          id="add-profile-picture"
          type="button"
          class="profile-picture-placeholder"
          aria-label="${this._('Add profile picture')}"
          aria-haspopup="menu"
          @click=${this._openProfilePictureMenu}
        >
          <span class="profile-picture-content">
            <grampsjs-icon
              path=${mdiAccountPlus}
              height="48"
              width="48"
              color="currentColor"
            ></grampsjs-icon>
            <span>${this._('Add profile picture')}</span>
          </span>
        </md-text-button>
        <md-menu
          id="profile-picture-menu"
          anchor="add-profile-picture"
          positioning="fixed"
          @close-menu=${menuSelectionHandler(item =>
            this._addProfilePicture(item.dataset.action)
          )}
        >
          <md-menu-item data-action="upload">
            <div slot="headline">${this._('Add a new media object')}</div>
          </md-menu-item>
          <md-menu-item data-action="link">
            <div slot="headline">
              ${this._('Select an existing media object')}
            </div>
          </md-menu-item>
        </md-menu>
      </div>
    `
  }

  _openProfilePictureMenu() {
    const menu = this.renderRoot.querySelector('#profile-picture-menu')
    menu.open = true
  }

  _addProfilePicture(action) {
    if (!this.edit || this.preview) return
    const gallery = this.renderRoot.querySelector('grampsjs-gallery')
    if (action === 'upload') {
      gallery?.openNewMedia()
    } else if (action === 'link') {
      gallery?.openMediaRef()
    }
  }

  renderProfile() {
    return html`
      <h2>
        <grampsjs-edit-gender
          ?edit="${this.edit}"
          gender="${this.data.gender}"
        ></grampsjs-edit-gender>
        ${this._displayName()}
      </h2>
      ${this._renderBirth()} ${this._renderDeath()} ${this._renderRelation()}
      ${this.preview ? '' : this._renderButtons()}
    `
  }

  _displayName() {
    if (!this.data.profile) {
      return ''
    }
    const surname = this.data.profile.name_surname || '…'
    const suffix = this.data.profile.name_suffix || ''
    const call = this.data?.primary_name?.call
    let given = this.data.profile.name_given || call || '…'
    const callIndex = call && call !== given ? given.search(call) : -1
    given =
      callIndex > -1
        ? html`
            ${given.substring(0, callIndex)}
            <span class="given-name"
              >${given.substring(callIndex, callIndex + call.length)}</span
            >
            ${given.substring(callIndex + call.length)}
          `
        : given
    return html`${given} ${surname} ${suffix}`
  }

  _renderBirth() {
    const obj = this.data?.profile?.birth
    if (obj === undefined || Object.keys(obj).length === 0) {
      return ''
    }
    const {birthSymbol} = getSymbols(this.appState.settings, s => this._(s))
    return html`
      <span class="event">
        <span class="sym">${birthSymbol}</span>
        ${obj.date || ''} ${obj.place ? this._('in') : ''}
        ${obj.place_name || obj.place || ''}
      </span>
    `
  }

  _renderDeath() {
    const obj = this.data?.profile?.death
    if (obj === undefined || Object.keys(obj).length === 0) {
      return ''
    }
    const {deathSymbol} = getSymbols(this.appState.settings, s => this._(s))
    return html`
      <span class="event">
        <span class="sym">${deathSymbol}</span>
        ${obj.date || ''} ${obj.place ? this._('in') : ''}
        ${obj.place_name || obj.place || ''}
      </span>
    `
  }

  _renderRelation() {
    if (!this.homePersonDetails.handle) {
      // no home person set
      return ''
    }
    return html`
      <dl>
        <dt>${this._('Relationship to home person')}</dt>
        <dd>
          <grampsjs-person-relationship
            person1="${this.homePersonDetails.handle}"
            person2="${this.data.handle}"
            href="${this._relationChartPath()}"
            .appState="${this.appState}"
          ></grampsjs-person-relationship>
        </dd>
      </dl>
    `
  }

  // The relationship chart of how this person is related to the home person,
  // if the backend can find the people between the two
  _relationChartPath() {
    const homeId = this.homePersonDetails.gramps_id
    if (!homeId || !hasConnectionRule(this.appState?.dbInfo)) {
      return ''
    }
    return treeViewPath('relationship', this.data.gramps_id, homeId)
  }

  _getButtons() {
    const hasDna = this.data?.person_ref_list?.some(ref => ref.rel === 'DNA')
    return [
      {
        label: 'Show in tree',
        path: mdiFamilyTree,
        handler: this._handleTreeButtonClick,
      },
      {
        label: 'Show on timeline',
        path: mdiTimelineOutline,
        handler: this._handleTimelineButtonClick,
      },
      {label: 'Open in map', path: mdiMap, handler: this._handleMapButtonClick},
      ...(hasDna
        ? [
            {
              label: 'DNA matches',
              path: mdiDna,
              handler: this._handleDnaButtonClick,
            },
          ]
        : []),
      {
        label: 'External Search',
        path: mdiSearchWeb,
        handler: this._handleExternalSearchClick,
      },
    ]
  }

  _renderButtons() {
    const buttons = this._getButtons()
    return html`
      <p class="button-list labeled">
        ${buttons.map(
          btn => html`
            <md-filled-tonal-button @click="${btn.handler}">
              ${this._(btn.label)}
              <grampsjs-icon
                path="${btn.path}"
                color="currentColor"
                slot="icon"
              ></grampsjs-icon>
            </md-filled-tonal-button>
          `
        )}
      </p>
      <p class="button-list icon-only">
        ${buttons.map(
          btn => html`
            <md-filled-tonal-icon-button
              @click="${btn.handler}"
              aria-label="${this._(btn.label)}"
              title="${this._(btn.label)}"
            >
              <grampsjs-icon
                path="${btn.path}"
                color="var(--mdc-theme-primary)"
              ></grampsjs-icon>
            </md-filled-tonal-icon-button>
          `
        )}
      </p>
    `
  }

  // The tree view opens the person in its chart
  _handleTreeButtonClick() {
    fireEvent(this, 'pedigree:person-selected', {grampsId: this.data.gramps_id})
  }

  _handleTimelineButtonClick() {
    window.dispatchEvent(
      new CustomEvent('timeline:person-selected', {
        detail: {object: this.data},
      })
    )
    fireEvent(this, 'nav', {path: 'timeline'})
  }

  _handleMapButtonClick() {
    window.dispatchEvent(
      new CustomEvent('map:person-selected', {
        detail: {person: this.data},
      })
    )
    fireEvent(this, 'nav', {path: 'map'})
  }

  _handleExternalSearchClick() {
    const events = this.data?.extended?.events
    const birthEventDate = events?.[this.data?.birth_ref_index]?.date
    const deathEventDate = events?.[this.data?.death_ref_index]?.date
    const data = {
      name_given: this.data?.profile?.name_given,
      name_surname: this.data?.profile?.name_surname,
      name_middle: this.data?.profile?.name_given?.split(' ')[1] || '',
      place_name:
        this.data?.profile?.birth?.place_name ||
        this.data?.profile?.birth?.place ||
        this.data?.profile?.death?.place_name ||
        this.data?.profile?.death?.place ||
        '',
      birth_year: getExternalSearchYear(
        this.data?.profile?.birth,
        birthEventDate
      ),
      death_year: getExternalSearchYear(
        this.data?.profile?.death,
        deathEventDate
      ),
    }
    this.dialogContent = html`
      <div>
        <grampsjs-form-external-search
          @object:cancel=${this._handleCancelDialog}
          .appState="${this.appState}"
          .data=${data}
          .dialogTitle=${this._('External Search')}
          .hideSaveButton=${true}
        >
        </grampsjs-form-external-search>
      </div>
    `
  }

  _handleCancelDialog() {
    this.dialogContent = ''
  }

  _handleDnaButtonClick() {
    fireEvent(this, 'nav', {path: `dna-matches/${this.data.gramps_id}`})
  }

  _handleFamilyEventsToggle(e) {
    this._showFamilyEvents = e.target.selected
    if (this._showFamilyEvents || this._showRelatedEvents) {
      fireEvent(this, 'person:timeline-needed')
    }
  }

  _handleRelatedEventsToggle(e) {
    this._showRelatedEvents = e.target.selected
    if (this._showFamilyEvents || this._showRelatedEvents) {
      fireEvent(this, 'person:timeline-needed')
    }
  }

  // Build a single combined ordered list from the timeline. Personal events
  // are always included; family/related are gated by their toggle. The
  // timeline API returns events in chronological order, so we preserve that
  // ordering.
  _getCombinedTimelineEvents() {
    const personalHandles = new Set(
      (this.data?.extended?.events || []).map(e => e.handle)
    )
    const familyEventHandles = new Set(
      (this.data?.extended?.families || [])
        .flatMap(f => f.event_ref_list || [])
        .map(er => er.ref)
    )

    // The timeline API returns events in chronological order. Use each
    // event's position in that array as a sort key so we can interleave
    // personal and family/related events correctly.
    const timelineOrder = new Map(
      this.timelineData.map((te, i) => [te.handle, i])
    )
    const timelineAge = new Map(
      this.timelineData.map(te => [te.handle, te.age || ''])
    )

    const entries = []

    // Personal events: always from main data (timeline may omit undated ones).
    for (const [i, event] of (this.data?.extended?.events || []).entries()) {
      const sortKey = timelineOrder.has(event.handle)
        ? timelineOrder.get(event.handle)
        : event.date?.sortval ?? Infinity
      const baseProfile = (this.data?.profile?.events || [])[i] || {}
      entries.push({
        sortKey,
        data: event,
        profile: {...baseProfile, age: timelineAge.get(event.handle) || ''},
      })
    }

    // Family/related events: only from timeline.
    for (const te of this.timelineData) {
      if (personalHandles.has(te.handle)) continue
      if (familyEventHandles.has(te.handle)) {
        if (!this._showFamilyEvents) continue
      } else {
        if (!this._showRelatedEvents) continue
      }
      const isRelated = !familyEventHandles.has(te.handle)
      const personName = isRelated
        ? personProfileName(te.person, {unnamed: ''})
        : ''
      entries.push({
        sortKey: timelineOrder.get(te.handle),
        data: {
          gramps_id: te.gramps_id,
          handle: te.handle,
          type: te.type,
          description: te.description || '',
          media_list: (te.media || []).map(h => ({ref: h})),
        },
        profile: {
          type: this._(te.type),
          date: te.date || '',
          place: te.place?.name || '',
          place_name: te.place?.name || '',
          role: isRelated ? te.person?.relationship || '' : '',
          summary: te.label || te.type || '',
          context: isRelated ? personName : this._('Family'),
          age: te.age || '',
        },
      })
    }

    entries.sort((a, b) => a.sortKey - b.sortKey)

    return {
      data: entries.map(e => e.data),
      profile: entries.map(e => e.profile),
    }
  }

  renderSectionContent(sectionKey) {
    if (sectionKey !== 'events' || this.edit) {
      return super.renderSectionContent(sectionKey)
    }

    const hasFamilies =
      (this.data?.family_list?.length || 0) +
        (this.data?.parent_family_list?.length || 0) >
      0

    const chips = hasFamilies
      ? html`
          <div class="events-chips">
            <md-chip-set>
              <md-filter-chip
                label="${this._('Personal')}"
                selected
                @click="${e => {
                  e.target.selected = true
                }}"
              ></md-filter-chip>
              <md-filter-chip
                label="${this._('Family')}"
                ?selected="${this._showFamilyEvents}"
                @click="${this._handleFamilyEventsToggle}"
              ></md-filter-chip>
              <md-filter-chip
                label="${this._('Relatives')}"
                ?selected="${this._showRelatedEvents}"
                @click="${this._handleRelatedEventsToggle}"
              ></md-filter-chip>
            </md-chip-set>
          </div>
        `
      : ''

    // While neither toggle is active (or timeline not yet loaded), show
    // the normal personal events list with full edit capability.
    if (
      (!this._showFamilyEvents && !this._showRelatedEvents) ||
      !this.timelineData.length
    ) {
      return html`
        ${chips}
        <grampsjs-events
          hasShare
          hasAdd
          hasEdit
          defaultRole="Primary"
          .appState="${this.appState}"
          .data=${this.data?.extended?.events}
          .profile=${this.data?.profile?.events}
          .eventRef=${this.data?.event_ref_list}
          ownerHandle="${this.data?.handle || ''}"
        ></grampsjs-events>
      `
    }

    // Combined chronological view using the timeline endpoint.
    const {data, profile} = this._getCombinedTimelineEvents()
    return html`
      ${chips}
      <grampsjs-events
        .appState="${this.appState}"
        .data=${data}
        .profile=${profile}
      ></grampsjs-events>
    `
  }
}

window.customElements.define('grampsjs-person', GrampsjsPerson)
