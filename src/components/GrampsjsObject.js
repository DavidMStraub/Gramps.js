/* eslint-disable class-methods-use-this */
/* eslint-disable no-unused-vars */
import {LitElement, css, html} from 'lit'
import {keyed} from 'lit/directives/keyed.js'
import {repeat} from 'lit/directives/repeat.js'
import {html as staticHtml, unsafeStatic} from 'lit/static-html.js'

import {mdiTableOfContents, mdiPencil} from '@mdi/js'

import '@material/web/button/outlined-button.js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/dialog/dialog.js'

import {sharedStyles} from '../SharedStyles.js'
import '../views/GrampsjsViewObjectNotes.js'
import '../views/GrampsjsViewSourceCitations.js'
import './GrampsjsAddresses.js'
import './GrampsjsAssociations.js'
import './GrampsjsAttributes.js'
import './GrampsjsChildren.js'
import './GrampsjsCitations.js'
import './GrampsjsEvents.js'
import './GrampsjsIcon.js'
import './GrampsjsNames.js'
import './GrampsjsPlaceChildren.js'
import './GrampsjsPlaceRefs.js'
import './GrampsjsPlaceNames.js'
import './GrampsjsGallery.js'
import './GrampsjsMap.js'
import './GrampsjsMapMarker.js'
import './GrampsjsParticipants.js'
import './GrampsjsReferences.js'
import './GrampsjsRelationships.js'
import './GrampsjsRepositories.js'
import './GrampsjsSources.js'
import './GrampsjsTags.js'
import './GrampsjsUrls.js'
import './GrampsjsObjectToc.js'
import './GrampsjsObjectRevisions.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'

import {fireEvent, endpointToObjectClass} from '../util.js'
import {subObjectRefs} from './subObjectRefs.js'
import {getMediaUrl} from '../api.js'
import {getObjectSections, translate} from '../plugins/registry.js'

/*
Define all tabs in the object view, their details, and when to display them
(we do not display empty tabs)
*/

const _allTabs = {
  relationships: {
    title: 'Relationships',
    condition: data =>
      data.family_list?.length > 0 || data.parent_family_list?.length > 0,
    conditionEdit: data => 'family_list' in data,
  },
  enclosed: {
    title: 'Place Hierarchy',
    condition: data =>
      data.placeref_list?.length > 0 ||
      ('placeref_list' in data && data?.backlinks?.place?.length >= 0),
    conditionEdit: data => 'placeref_list' in data,
  },
  placeNames: {
    title: 'Alternate Names',
    condition: data => data?.alt_names?.length > 0,
    conditionEdit: data => 'alt_names' in data,
  },
  map: {
    title: 'Map',
    condition: data =>
      (data?.profile?.lat !== undefined &&
        data?.profile?.lat !== null &&
        (data?.profile?.lat !== 0 || data?.profile?.long !== 0)) ||
      (data.attribute_list || []).filter(attr => attr.type === 'map:bounds')
        .length > 0,
    conditionEdit: data =>
      'lat' in data || ('mime' in data && data.mime.startsWith('image')),
  },
  children: {
    title: 'Children',
    condition: data => data.child_ref_list?.length > 0,
    conditionEdit: data => 'child_ref_list' in data,
  },
  sources: {
    title: 'Sources',
    condition: data => data?.backlinks?.source?.length > 0 && 'name' in data,
    conditionEdit: data => false,
  },
  events: {
    title: 'Events',
    condition: data => data?.event_ref_list?.length > 0,
    conditionEdit: data => 'event_ref_list' in data,
  },
  placeEvents: {
    title: 'Events',
    condition: data =>
      'placeref_list' in data && data?.backlinks?.event?.length > 0,
    conditionEdit: data => false,
  },
  participants: {
    title: 'Participants',
    condition: data =>
      data?.profile?.participants?.people?.length ||
      data?.profile?.participants?.families?.length,
    conditionEdit: data => 'participants' in (data?.profile ?? {}),
  },
  gallery: {
    title: 'Gallery',
    condition: data => data?.media_list?.length > 0,
    conditionEdit: data => 'media_list' in data,
  },
  names: {
    title: '_Names',
    condition: data => 'primary_name' in data,
    conditionEdit: data => 'primary_name' in data,
  },
  notes: {
    title: 'Notes',
    condition: data =>
      data?.note_list?.length > 0 || subObjectRefs(data).notes.length > 0,
    conditionEdit: data => 'note_list' in data,
  },
  sourceCitations: {
    title: '_Source Citations',
    condition: data =>
      data?.citation_list?.length > 0 ||
      subObjectRefs(data).citations.length > 0,
    conditionEdit: data => 'citation_list' in data,
  },
  citations: {
    title: 'Citations',
    condition: data =>
      data?.backlinks?.citation?.length > 0 && 'abbrev' in data,
    conditionEdit: data => false,
  },
  metadata: {
    title: 'Metadata',
    condition: data =>
      data?.attribute_list?.length > 0 ||
      data?.urls?.length > 0 ||
      data?.address_list?.length > 0,
    conditionEdit: data =>
      'urls' in data || 'attribute_list' in data || 'address_list' in data,
  },
  associations: {
    title: 'Associations',
    condition: data => data?.person_ref_list?.length > 0,
    conditionEdit: data => 'person_ref_list' in data,
  },
  repositories: {
    title: 'Repositories',
    condition: data => data?.reporef_list?.length > 0,
    conditionEdit: data => 'reporef_list' in data,
  },
  references: {
    title: 'References',
    condition: data => Object.keys(data?.backlinks)?.length > 0,
    conditionEdit: data => false,
  },
  revisions: {
    title: 'Revisions',
    condition: data => 'handle' in data,
    conditionEdit: data => false,
  },
}

// The sections of plugins come before these
const _lastTabs = ['references', 'revisions']

// Plugin sections whose condition failed, each reported once
const failedConditions = new Set()

function sectionApplies({id, condition}, data) {
  try {
    return Boolean(condition(data))
  } catch (error) {
    if (!failedConditions.has(id)) {
      failedConditions.add(id)
      // eslint-disable-next-line no-console
      console.error(`The condition of the plugin section "${id}" failed`, error)
    }
    return false
  }
}

const zoomByPlaceType = {
  Country: 4,
  State: 6,
  Province: 7,
  Region: 7,
  Department: 9,
  County: 11,
  Parish: 12,
  District: 12,
  Borough: 12,
  Municipality: 12,
  City: 13,
  Town: 13,
  Locality: 14,
  Village: 14,
  Neighborhood: 15,
  Hamlet: 15,
  Street: 16,
  Farm: 17,
  Building: 19,
  Number: 19,
}

/* Get the latest event year from the place's events, or return the current year if none exist */
const getPlaceLatestEventYear = data => {
  const currentYear = new Date().getFullYear()
  if (!data?.extended?.backlinks?.event?.length) {
    return currentYear
  }
  return data.extended.backlinks.event.reduce((max, event) => {
    if (event.date?.year && event.date.year > max) {
      return event.date.year
    }
    return max
  }, -1)
}

export class GrampsjsObject extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        :host {
          display: block;
          container-type: inline-size;
        }

        pre {
          max-width: 80%;
          font-size: 11px;
        }

        .header {
          display: flex;
          flex-direction: column;
        }

        #picture {
          display: flex;
          justify-content: center;
        }

        #picture > * {
          margin-bottom: 16px;
        }

        .profile {
          min-width: 0;
        }

        /* the object's toolbar, at the end of the heading's first line */
        .profile > .actions {
          float: right;
          margin: 12px 0 0 16px;
        }

        .content-wrapper {
          display: flex;
          margin-top: 30px;
          clear: both;
        }

        .sections {
          display: flex;
          flex-direction: column;
          gap: 2rem;
          width: 100%;
        }

        .row {
          display: flex;
          flex-wrap: wrap;
          padding-bottom: 1rem;
          max-width: 100%;
          min-width: 0;
          flex-shrink: 1;
        }

        .row[hidden] {
          display: none;
        }

        .section {
          flex: 1 1 200px;
          scroll-margin-top: 100px;
          margin-right: 20px;
          max-width: 100%;
          min-width: 0;
          flex-shrink: 1;
        }

        .sections h3 {
          margin-top: 0;
          margin-bottom: 1.5rem;
          font-size: 24px;
          padding-bottom: 12px;
          border-bottom: 1px solid var(--grampsjs-divider-color);
        }

        .section * {
          min-width: 0;
          max-width: 100%;
          overflow-wrap: break-word;
          word-break: break-word;
        }

        p.button-list {
          display: flex;
          gap: 12px;
          justify-content: flex-start;
          flex-wrap: wrap;
        }

        div.tags {
          padding-top: 0.5em;
        }

        div.toc {
          display: none;
        }

        div.bottom-bar {
          position: fixed;
          display: none; /* flex */
          bottom: 0;
          right: 0;
          width: 100%;
          height: 50px;
          background-color: var(--md-sys-color-surface-container);
          border-top: 1px solid var(--md-sys-color-outline-variant);
          box-sizing: border-box;
        }

        div.bottom-bar-content {
          position: relative;
          width: 100%;
          display: flex;
          flex-direction: row;
          padding: 10px;
          justify-content: space-between;
          box-sizing: border-box;
        }

        div.bottom-bar-content > * {
          flex: 1 1 auto;
          align-items: center;
          text-align: center;
        }

        div.bottom-bar-content md-icon-button {
          --md-icon-button-icon-size: 22px;
          width: 34px;
          height: 34px;
        }

        @container (min-width: 600px) {
          .header {
            flex-direction: row-reverse;
            align-items: flex-start;
          }

          #picture {
            flex: 0 0 auto;
          }

          #picture > * {
            margin-bottom: 0;
            margin-left: 32px;
          }

          .profile {
            flex: 1 1 auto;
          }
        }

        .toc-button {
          position: relative;
          top: 4px;
          padding-left: 8px;
        }

        @container (min-width: 1200px) {
          div.toc {
            display: block;
            margin-left: auto;
            position: sticky;
            width: 200px;
            top: 100px;
            height: fit-content;
            margin-left: auto;
            overflow-x: hidden;
            text-overflow: ellipsis;
          }

          .sections {
            width: calc(100% - 235px);
            padding-right: 35px;
          }

          .row {
            display: flex;
            justify-content: space-between;
          }

          div.bottom-bar {
            display: none;
          }
        }

        @container (max-width: 700px) {
          h2 {
            font-size: 24px;
            margin: 4px 0 16px;
          }

          .sections h3 {
            font-size: 17px;
            margin-bottom: 12px;
          }
        }
      `,
    ]
  }

  static get properties() {
    return {
      data: {type: Object},
      edit: {type: Boolean},
      preview: {type: Boolean},
      actions: {attribute: false},
      dialogContent: {type: String},
      _objectsName: {type: String},
      _objectEndpoint: {type: String},
      _objectIcon: {type: String},
      _showReferences: {type: Boolean},
      _wide: {type: Boolean},
      _sectionVisibility: {type: Object},
    }
  }

  constructor() {
    super()
    this.data = {}
    this.edit = false
    this.preview = false
    this.actions = ''
    this.dialogContent = ''
    this._objectsName = 'Objects'
    this._objectIcon = ''
    this._showReferences = true
    this._sectionObserver = null
    this._currentVisibleSection = ''
    this._wide = false
    // What plugin sections said about showing them, by ID of the section
    this._sectionVisibility = {}
    this._handlePluginsChanged = () => {
      this.requestUpdate()
      this._setupIntersectionObserver()
    }
    this._resizeObserver = new ResizeObserver(entries => {
      this._wide = entries[0].contentRect.width >= 1200
    })
  }

  connectedCallback() {
    super.connectedCallback()
    this._resizeObserver.observe(this)
    window.addEventListener('plugins:changed', this._handlePluginsChanged)
    this._setupIntersectionObserver()
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    this._resizeObserver.disconnect()
    window.removeEventListener('plugins:changed', this._handlePluginsChanged)
    this._teardownIntersectionObserver()
  }

  willUpdate(changedProperties) {
    super.willUpdate(changedProperties)
    if (
      changedProperties.has('data') &&
      changedProperties.get('data')?.handle !== this.data?.handle
    ) {
      this._sectionVisibility = {}
    }
  }

  updated(changedProperties) {
    super.updated(changedProperties)

    // Re-setup the observer when the data changes to observe the new sections
    if (changedProperties.has('data') && Object.keys(this.data).length > 0) {
      this._setupIntersectionObserver()
      const mapEl = this.renderRoot.querySelector('#map')
      if (this.data?.lat && this.data?.long) {
        const zoom =
          this.data.place_type in zoomByPlaceType
            ? zoomByPlaceType[this.data.place_type]
            : 13
        mapEl?.jumpTo(this.data.profile.lat, this.data.profile.long, zoom)
      } else {
        const mapBounds = (this.data.attribute_list || []).filter(
          attr => attr.type === 'map:bounds'
        )
        if (mapBounds.length > 0) {
          const bounds = JSON.parse(mapBounds[0].value)
          const zoom = this._getZoomFromBounds(bounds)
          const lat = (bounds[0][0] + bounds[1][0]) / 2
          const lng = (bounds[0][1] + bounds[1][1]) / 2
          mapEl?.jumpTo(lat, lng, zoom)
        }
      }
    }
  }

  get tocSidebar() {
    return this._wide
  }

  // the headline of an event page, which has the participants list
  // eslint-disable-next-line class-methods-use-this
  _eventTitle() {
    return ''
  }

  render() {
    if (Object.keys(this.data).length === 0) {
      return html``
    }
    return html`
      ${this.renderHeader()}

      <div class="header">
        <div id="picture">${this.renderPicture()}</div>
        <div class="profile">
          ${this.actions
            ? html`<div class="actions">${this.actions}</div>`
            : ''}
          ${this.renderProfile()}
        </div>
      </div>

      <div class="tags">${this.renderTags()}</div>

      <div class="content-wrapper">
        <div class="sections">${this.renderSections()}</div>
        <div class="toc">${this.tocSidebar ? this.renderToc() : ''}</div>
      </div>
      ${this.tocSidebar || this.preview
        ? ''
        : html`
            <md-dialog
              id="toc-dialog"
              @toc-item-click="${this._closeTocDialog}"
              quick
            >
              <div slot="headline">${this._('Table Of Contents')}</div>
              <div slot="content">${this.renderToc(false)}</div>
            </md-dialog>
          `}
      ${this.preview
        ? ''
        : html`<div class="bottom-bar">
            <div class="bottom-bar-content"></div>
          </div>`}
      ${this.dialogContent}
    `
  }

  renderToc(heading = true) {
    // Get all tabs/sections that should be displayed
    const tabs = this._tabs
    const tabKeys = this._getVisibleTabs()

    // Create object with just the tabs we need to show
    const visibleTabs = {}
    tabKeys.forEach(key => {
      visibleTabs[key] = tabs[key]
    })

    return html`
      <grampsjs-object-toc
        ?heading="${heading}"
        .tabs=${visibleTabs}
        .appState="${this.appState}"
        .activeSection="${this._currentVisibleSection}"
        @toc-item-click=${this._handleTocItemClick}
      ></grampsjs-object-toc>
    `
  }

  _handleTocItemClick(e) {
    const {sectionKey} = e.detail
    const section = this.shadowRoot.getElementById(`section-${sectionKey}`)
    if (section) {
      // Update the current visible section
      this._currentVisibleSection = sectionKey

      // Scroll to the section
      section.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
        inline: 'nearest',
      })
    }
  }

  renderHeader() {
    return html``
  }

  renderPicture() {
    if (!this.data?.media_list?.length) {
      return html``
    }
    const ref = this.data.media_list[0]
    const obj = this.data.extended.media[0]
    return html`
      <a href="/media/${obj.gramps_id}" aria-label="${this._('Media Object')}">
        <grampsjs-img
          handle="${obj.handle}"
          size="200"
          displayHeight="200"
          .rect="${ref.rect || []}"
          square
          circle
          mime="${obj.mime}"
          checksum="${obj.checksum}"
        ></grampsjs-img>
      </a>
    `
  }

  renderSections() {
    const tabKeys = this._getTabs(this.edit)
    if (!tabKeys.includes(this._currentTab)) {
      ;[this._currentTab] = tabKeys
    }
    if (tabKeys.length === 0) {
      return html``
    }
    const tabs = this._tabs
    const visibleKeys = this._getVisibleTabs()
    return html`
      ${repeat(
        tabKeys,
        key => key,
        key => html`<div class="row" ?hidden=${!visibleKeys.includes(key)}>
          <div class="section" id="section-${key}">
            <h3>
              ${translate(
                tabs[key].pluginKey,
                tabs[key].title,
                this.appState.i18n
              )}
              ${this.tocSidebar || visibleKeys.length <= 1 || this.preview
                ? ''
                : html`
                    <md-icon-button
                      class="toc-button"
                      @click="${this._openTocDialog}"
                    >
                      <grampsjs-icon
                        .path="${mdiTableOfContents}"
                        color="var(--grampsjs-body-font-color-40)"
                      ></grampsjs-icon>
                    </md-icon-button>
                  `}
            </h3>
            ${tabs[key].section
              ? this._renderPluginSection(tabs[key].section)
              : this.renderSectionContent(key)}
          </div>
        </div>`
      )}
    `
  }

  _openTocDialog() {
    const dialog = this.renderRoot.querySelector('#toc-dialog')
    if (dialog) {
      dialog.open = true
    }
  }

  _closeTocDialog() {
    const dialog = this.renderRoot.querySelector('#toc-dialog')
    if (dialog) {
      dialog.open = false
    }
  }

  renderTags() {
    return html` <grampsjs-tags
      .data=${this.data?.extended?.tags || []}
      ?edit="${this.edit}"
      .appState="${this.appState}"
      @tag:new="${this._handleNewTag}"
    ></grampsjs-tags>`
  }

  renderSectionContent(sectionKey) {
    const mapBounds = (this.data.attribute_list || []).filter(
      attr => attr.type === 'map:bounds'
    )
    switch (sectionKey) {
      case 'relationships':
        return html`<grampsjs-relationships
          grampsId="${this.data.gramps_id}"
          .appState="${this.appState}"
          ?edit=${this.edit}
          .familyList=${this.data?.extended?.families || []}
          .parentFamilyList=${this.data?.extended?.parent_families || []}
          .families=${this.data?.profile?.families || []}
          .primaryParentFamily=${this.data?.profile?.primary_parent_family ||
          {}}
          .otherParentFamilies=${this.data?.profile?.other_parent_families ||
          []}
          personGender="${this.data?.gender ?? 2}"
          personHandle="${this.data?.handle ?? ''}"
        ></grampsjs-relationships>`
      case 'names':
        return html`
          <grampsjs-names
            .appState="${this.appState}"
            .data="${[this.data.primary_name, ...this.data.alternate_names]}"
            ?edit=${this.edit}
          ></grampsjs-names>
        `
      case 'placeNames':
        return html` ${this.data.alt_names?.length > 0 || this.edit
          ? html` <grampsjs-place-names
              .appState="${this.appState}"
              .strings="${this.strings}"
              .data="${this.data.alt_names}"
              .profile="${this.data.profile.alternate_place_names || []}"
              ?edit=${this.edit}
            ></grampsjs-place-names>`
          : ''}`
      case 'enclosed':
        return html` ${this.data.placeref_list?.length || this.edit
          ? html`
              <h4>${this._('Enclosed By')}</h4>
              <grampsjs-place-refs
                .appState="${this.appState}"
                .data="${this.data?.placeref_list}"
                .profile="${this.data?.profile?.direct_parent_places ?? []}"
                ?edit="${this.edit}"
              ></grampsjs-place-refs>
            `
          : ''}
        ${this.data?.backlinks?.place?.length
          ? html`<h4>${this._('Encloses')}</h4>
              <grampsjs-place-children
                .appState="${this.appState}"
                .data="${this.data?.extended?.backlinks?.place || []}"
                ?edit=${false}
              ></grampsjs-place-children> `
          : ''}`
      case 'map':
        return html` ${this.edit
          ? html`
              <p>
                <md-outlined-button
                  class="edit"
                  @click="${this._handleEditGeo}"
                >
                  <grampsjs-icon
                    slot="icon"
                    path="${mdiPencil}"
                    color="var(--mdc-theme-secondary)"
                  ></grampsjs-icon>
                  ${this._('Edit coordinates')}
                </md-outlined-button>
              </p>
            `
          : ''}
        ${
          // eslint-disable-next-line no-nested-ternary
          this.data.lat && this.data.long
            ? html` <grampsjs-map
                .appState="${this.appState}"
                latitude="${this.data.profile.lat}"
                longitude="${this.data.profile.long}"
                zoom="${this.data?.place_type in zoomByPlaceType
                  ? zoomByPlaceType[this.data.place_type]
                  : 13}"
                layerSwitcher
                year="${getPlaceLatestEventYear(this.data) ?? -1}"
                mapid="place-map"
                id="map"
              >
                <grampsjs-map-marker
                  latitude="${this.data.profile.lat}"
                  longitude="${this.data.profile.long}"
                >
                </grampsjs-map-marker>
              </grampsjs-map>`
            : mapBounds.length > 0
            ? html` <grampsjs-map
                .appState="${this.appState}"
                latitude="${(JSON.parse(mapBounds[0].value)[0][0] +
                  JSON.parse(mapBounds[0].value)[1][0]) /
                2}"
                longitude="${(JSON.parse(mapBounds[0].value)[0][1] +
                  JSON.parse(mapBounds[0].value)[1][1]) /
                2}"
                zoom="${this._getZoomFromBounds(
                  JSON.parse(mapBounds[0].value)
                )}"
                mapid="media-map"
                id="map"
              >
                <grampsjs-map-overlay
                  url="${getMediaUrl(this.data.handle)}"
                  .bounds="${JSON.parse(mapBounds[0].value)}"
                  title="${this.data.desc}"
                  handle="${this.data.handle}"
                >
                </grampsjs-map-overlay>
              </grampsjs-map>`
            : ''
        }`
      case 'events':
        return html`<grampsjs-events
          hasShare
          hasAdd
          hasEdit
          defaultRole=${this._objectsName === 'Families' ? 'Family' : 'Primary'}
          .appState="${this.appState}"
          .data=${this.data?.extended?.events}
          .profile=${this.data?.profile?.events}
          .eventRef=${this.data?.event_ref_list}
          ownerHandle="${this.data?.handle || ''}"
          ?edit="${this.edit}"
        ></grampsjs-events>`
      case 'placeEvents':
        return html`<grampsjs-events
          useSummary
          sorted
          .appState="${this.appState}"
          .data=${this.data?.extended?.backlinks?.event}
          .profile=${this.data?.profile?.references?.event}
        ></grampsjs-events>`
      case 'sources':
        return html`<grampsjs-sources
          .appState="${this.appState}"
          .data=${this.data?.extended?.backlinks?.source || []}
          handle=${this.data?.handle ?? ''}
        ></grampsjs-sources>`
      case 'citations': {
        let data = this.data?.profile?.references?.citation || []
        if (data.length > 0) {
          data = data.map((cit, i) => ({
            ...cit,
            media_list: this.data?.extended?.backlinks?.citation[i]?.media_list,
          }))
        }
        return html`<grampsjs-citations
          .appState="${this.appState}"
          .data=${data}
        ></grampsjs-citations>`
      }
      case 'children':
        return html`<grampsjs-children
          .appState="${this.appState}"
          .data=${this.data?.child_ref_list}
          .profile=${this.data?.profile?.children}
          .extended=${this.data?.extended?.children || []}
          ?edit="${this.edit}"
        ></grampsjs-children>`
      case 'sourceCitations': {
        const refs = this._subObjectRefs().citations
        return html`<grampsjs-view-source-citations
            active
            .appState="${this.appState}"
            ?edit="${this.edit}"
            .handles=${this.data?.citation_list || []}
          ></grampsjs-view-source-citations>
          ${refs.length
            ? html`<grampsjs-view-source-citations
                active
                .appState="${this.appState}"
                .handles=${refs.map(ref => ref.handle)}
                .labels=${refs.map(ref => ref.label)}
              ></grampsjs-view-source-citations>`
            : ''}`
      }
      case 'notes': {
        const refs = this._subObjectRefs().notes
        return html` <grampsjs-view-object-notes
            active
            .appState="${this.appState}"
            .handles=${this.data?.note_list || []}
            ?edit="${this.edit}"
            numberOfNotes="${this.data?.note_list?.length || 0}"
            objType="${this._objectEndpoint}"
          ></grampsjs-view-object-notes>
          ${refs.length
            ? html`<grampsjs-view-object-notes
                active
                .appState="${this.appState}"
                .handles=${refs.map(ref => ref.handle)}
                .labels=${refs.map(ref => ref.label)}
                numberOfNotes="${refs.length}"
              ></grampsjs-view-object-notes>`
            : ''}`
      }
      case 'gallery':
        return html` <grampsjs-gallery
          .appState="${this.appState}"
          .media=${this.data?.extended?.media}
          .mediaRef=${this.data?.media_list}
          firstTileLabel=${this._objectEndpoint === 'people'
            ? this._('Profile picture')
            : ''}
          linkedTo="${this._objectEndpoint}"
          ?edit="${this.edit}"
        ></grampsjs-gallery>`
      case 'metadata':
        return html`
          ${this.data.attribute_list?.length > 0 ||
          (this.edit && 'attribute_list' in this.data)
            ? html` <h4>${this._('Attributes')}</h4>
                <grampsjs-attributes
                  hasEdit
                  .appState="${this.appState}"
                  ?edit="${this.edit}"
                  .data=${this.data.attribute_list ?? []}
                  attributeCategory="${this._objectsName.toLowerCase()}"
                ></grampsjs-attributes>`
            : ''}
          ${this.data.address_list?.length > 0 ||
          (this.edit && 'address_list' in this.data)
            ? html`<h4>${this._('Addresses')}</h4>
                <grampsjs-addresses
                  hasEdit
                  .appState="${this.appState}"
                  .data=${this.data.address_list ?? []}
                  .profile=${this.data?.profile?.addresses ?? []}
                  ?edit="${this.edit}"
                ></grampsjs-addresses>`
            : ''}
          ${this.data.urls?.length > 0 || (this.edit && 'urls' in this.data)
            ? html`<h4>${this._('Internet')}</h4>
                <grampsjs-urls
                  hasEdit
                  .appState="${this.appState}"
                  .data=${this.data.urls ?? []}
                  ?edit="${this.edit}"
                ></grampsjs-urls>`
            : ''}
        `
      case 'associations':
        return html`<grampsjs-associations
          hasEdit
          .appState="${this.appState}"
          .data=${this.data?.person_ref_list || []}
          .extended=${this.data?.extended?.people || []}
          ?edit="${this.edit}"
        ></grampsjs-associations>`
      case 'participants':
        return html`<grampsjs-participants
          .appState="${this.appState}"
          .data=${[this.data?.profile?.participants]}
          .backlinksPeople=${this.data?.extended?.backlinks?.person || []}
          .backlinksFamilies=${this.data?.extended?.backlinks?.family || []}
          eventHandle="${this.data?.handle || ''}"
          eventTitle="${this._eventTitle()}"
          ?edit="${this.edit}"
        ></grampsjs-participants>`
      case 'repositories':
        return html` <grampsjs-repositories
          .appState="${this.appState}"
          .data=${this.data?.reporef_list}
          .extended=${this.data?.extended?.repositories}
          ?edit=${this.edit}
        ></grampsjs-repositories>`
      case 'references':
        return html`<grampsjs-references
          .appState="${this.appState}"
          .data=${[this.data?.extended?.backlinks]}
          .profile=${this.data?.profile?.references || {}}
          handle="${this.data?.handle || ''}"
        ></grampsjs-references>`
      case 'revisions':
        return html`<grampsjs-object-revisions
          .appState="${this.appState}"
          objClass="${endpointToObjectClass[this._objectEndpoint] ?? ''}"
          handle="${this.data.handle}"
          lastChange="${this.data.change ?? 0}"
        ></grampsjs-object-revisions>`
      default:
        break
    }
    return html``
  }

  // citations and notes on secondary objects which are edited over there
  _subObjectRefs() {
    return this.edit
      ? {citations: [], notes: []}
      : subObjectRefs(this.data, string => this._(string))
  }

  // The type of the object, such as 'person'
  get _objectType() {
    return (endpointToObjectClass[this._objectEndpoint] ?? '').toLowerCase()
  }

  // All tabs, the built-in ones and those of plugins, in the order they are
  // shown. Plugin sections are not part of edit mode and previews.
  get _tabs() {
    const sections = this.preview ? [] : getObjectSections(this._objectType)
    const tabs = {
      ..._allTabs,
      ...Object.fromEntries(
        sections.map(section => [
          section.id,
          {
            title: section.title,
            pluginKey: section.key,
            section,
            condition: data => sectionApplies(section, data),
            conditionEdit: () => false,
          },
        ])
      ),
    }
    for (const key of _lastTabs) {
      delete tabs[key]
      tabs[key] = _allTabs[key]
    }
    return tabs
  }

  _isTabHidden({section}) {
    return (
      section !== undefined &&
      !(this._sectionVisibility[section.id] ?? !section.initiallyHidden)
    )
  }

  // The tabs without the plugin sections that have nothing to show
  _getVisibleTabs() {
    const tabs = this._tabs
    return this._getTabs(this.edit).filter(key => !this._isTabHidden(tabs[key]))
  }

  // The element of a plugin section, which is there while the section is
  // hidden, so that it can show it. Each object gets a new element. The
  // registry only accepts valid custom element names, so the tag is safe to
  // put into the template.
  _renderPluginSection({id, tag: tagName}) {
    const tag = unsafeStatic(tagName)
    return keyed(
      `${id}:${this.data.handle}`,
      staticHtml`<${tag}
        .appState=${this.appState}
        .objectType=${this._objectType}
        .data=${this.data}
        @section:toggle=${e => this._handleSectionToggle(e, id)}
      ></${tag}>`
    )
  }

  _handleSectionToggle(e, id) {
    e.stopPropagation()
    this._sectionVisibility = {
      ...this._sectionVisibility,
      [id]: Boolean(e.detail?.visible),
    }
  }

  _getTabs(edit) {
    const tabs = this._tabs
    if (edit) {
      return Object.keys(tabs).filter(key => tabs[key].conditionEdit(this.data))
    }
    return Object.keys(tabs).filter(
      key =>
        tabs[key].condition(this.data) &&
        (this._showReferences || key !== 'references') &&
        (key !== 'revisions' || this._showRevisions())
    )
  }

  _showRevisions() {
    return this.appState.permissions.canViewPrivate && !this.preview
  }

  _handleCancelDialog() {
    this.dialogContent = ''
  }

  _handleNewTag() {
    this.dialogContent = html`
      <grampsjs-form-new-tag
        .appState="${this.appState}"
        .data="${this.data.tag_list}"
        dialogTitle="${this._('Add Tag')}"
        @object:save="${this._handleSaveTag}"
        @object:cancel="${this._handleCancelDialog}"
      >
      </grampsjs-form-new-tag>
    `
  }

  _handleSaveTag(e) {
    fireEvent(this, 'edit:action', {
      action: 'updateProp',
      data: {tag_list: e.detail.data},
    })
    e.preventDefault()
    e.stopPropagation()
    this.dialogContent = ''
  }

  _handleSaveType(e) {
    fireEvent(this, 'edit:action', {
      action: 'updateProp',
      data: e.detail.data,
    })
    e.preventDefault()
    e.stopPropagation()
    this.dialogContent = ''
  }

  _getZoomFromBounds(bounds) {
    const xMin = bounds[0][0]
    const yMin = bounds[0][1]
    const xMax = bounds[1][0]
    const yMax = bounds[1][1]
    const Lx = xMax - xMin
    const Ly = yMax - yMin
    const L = Math.max(Lx, Ly)
    return Math.round(Math.log2(360 / L))
  }

  _setupIntersectionObserver() {
    // Wait for the DOM to be ready
    setTimeout(() => {
      if (this._sectionObserver) {
        this._teardownIntersectionObserver()
      }

      const options = {
        root: null, // use viewport as root
        rootMargin: '-100px 0px -70% 0px', // section needs to be near the top of the viewport
        threshold: 0, // trigger when any part of the section is visible
      }

      this._sectionObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const sectionId = entry.target.id
            const sectionKey = sectionId.replace('section-', '')

            // Update the current visible section
            this._currentVisibleSection = sectionKey

            // Update the TOC component
            const tocComponent = this.shadowRoot.querySelector(
              'grampsjs-object-toc'
            )
            if (tocComponent) {
              tocComponent.setActiveSection(sectionKey)
            }
          }
        })
      }, options)

      // Observe all sections
      const tabKeys = this._getTabs(this.edit)
      tabKeys.forEach(key => {
        const section = this.shadowRoot?.getElementById(`section-${key}`)
        if (section) {
          this._sectionObserver.observe(section)
        }
      })
    }, 100) // Short delay to ensure the DOM is ready
  }

  _teardownIntersectionObserver() {
    if (this._sectionObserver) {
      this._sectionObserver.disconnect()
      this._sectionObserver = null
    }
  }
}
