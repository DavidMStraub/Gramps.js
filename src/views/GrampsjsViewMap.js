import {html, css} from 'lit'
import {keyed} from 'lit/directives/keyed.js'
import {repeat} from 'lit/directives/repeat.js'
import '@material/web/button/outlined-button.js'
import {mdiFilterVariant} from '@mdi/js'

import {GrampsjsView} from './GrampsjsView.js'
import '../components/GrampsjsMap.js'
import '../components/GrampsjsMapPersonLinesLayer.js'
import '../components/GrampsjsMapPlacesLayer.js'
import {
  BUILDING_COLOR,
  WIKIDATA_LAYER_HANDLE,
} from '../components/GrampsjsMapWikidataLayer.js'
import '../components/GrampsjsWikidataBuildingBox.js'
import {
  DEFAULT_SEARCH_FILTER,
  TYPE_EXTERNAL,
  TYPE_PERSON,
} from '../components/GrampsjsMapSearchbox.js'
import '../components/GrampsjsMapTimeSlider.js'
import '../components/GrampsjsPlaceBox.js'
import '../components/GrampsjsPersonBox.js'
import '../components/GrampsjsMapTileLayer.js'
import '../components/GrampsjsMapVectorLayer.js'
import {
  fireEvent,
  getGregorianYears,
  personAndFamilyEventHandles,
  prefixSearchQuery,
} from '../util.js'
import {personProfileName} from '../personName.js'
import {GrampsjsStaleDataMixin} from '../mixins/GrampsjsStaleDataMixin.js'
import {
  queryNominatim,
  getMapLayerSettings,
  getMapViewport,
  saveMapLayerSettings,
  saveMapViewport,
} from '../api.js'
import {
  WIKIDATA_MIN_ZOOM,
  countBuildingsInView,
  findPlaceAt,
} from '../wikidata.ts'
import {WikidataBuildingsController} from '../wikidataBuildingsController.ts'
import {
  countEventTypes,
  countPlaceEvents,
  filterPlaces,
  yearRange,
} from '../mapFilters.js'
import {heatmapScale, placesDisplayMode} from '../mapHeatmap.js'
import {personEventsUrl} from '../personEventFilters.js'
import {PlaceVectorsController} from '../placeVectorsController.ts'

const EMPTY_ARRAY = []
const EMPTY_HANDLES = new Set()
const PERSON_FILTER_LABELS = {ancestors: 'Ancestors'}

const DEFAULT_CENTER = [20, 0]
const DEFAULT_ZOOM = 2

export class GrampsjsViewMap extends GrampsjsStaleDataMixin(GrampsjsView) {
  static get styles() {
    return [
      super.styles,
      css`
        :host {
          display: block;
          margin: 0;
          border-top: 1px solid var(--grampsjs-divider-strong-color);
        }

        .wikidata-hint {
          position: absolute;
          bottom: 44px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 1;
          padding: 4px 12px;
          border-radius: 9999px;
          font-size: 13px;
          background: var(--md-sys-color-surface-container-high);
          color: var(--md-sys-color-on-surface);
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.2);
          white-space: nowrap;
          pointer-events: none;
        }
      `,
    ]
  }

  static get properties() {
    return {
      _dataPlaces: {type: Array},
      _dataEvents: {type: Array},
      _filteredPlaces: {type: Array},
      _dataLayers: {type: Array},
      _selected: {type: String},
      _valueSearch: {type: String},
      _searchFilter: {type: String},
      _selection: {type: Object},
      _personFilter: {attribute: false},
      _eventHandlesByPlace: {attribute: false},
      _personRouteEvents: {attribute: false},
      _hoveredPlace: {type: String},
      _bounds: {type: Object},
      _year: {type: Number},
      _yearSpan: {type: Number},
      _timeFilter: {type: Boolean},
      _eventTypes: {type: Array},
      _availableEventTypes: {type: Array},
      _mapStyle: {type: String},
      _minYear: {type: Number},
      _hiddenOverlaysHandles: {type: Array},
      _overlayOpacity: {type: Object},
      _placesMode: {type: String},
      _heatmapRadius: {type: Number},
      _heatmapIntensity: {type: Number},
      _zoom: {type: Number},
    }
  }

  constructor() {
    super()
    this._dataPlaces = []
    this._dataEvents = []
    this._eventsByPlace = new Map()
    this._filteredPlaces = []
    // The number of matching events at each filtered place: the weight of
    // the place in the heat map.
    this._placeWeights = new Map()
    this._dataLayers = []
    const layerSettings = getMapLayerSettings()
    // The Wikidata building layer is off until the user switches it on.
    this._hiddenOverlaysHandles = layerSettings?.hiddenOverlays ?? [
      WIKIDATA_LAYER_HANDLE,
    ]
    this._mapStyle = layerSettings?.style ?? 'base'
    this._overlayOpacity = layerSettings?.overlayOpacity ?? {}
    // Without valid stored settings, the places show as points and the heat
    // map has the default radius and intensity.
    this._placesMode = placesDisplayMode(layerSettings?.placesMode)
    this._heatmapRadius = heatmapScale(layerSettings?.heatmapRadius)
    this._heatmapIntensity = heatmapScale(layerSettings?.heatmapIntensity)
    this._selected = ''
    this._valueSearch = ''
    this._searchFilter = DEFAULT_SEARCH_FILTER
    // What the details panel shows: null or one of
    // {type: 'place', handle, name}
    // {type: 'person', person, data, familyEvents}, with details filled in
    // once the person and their family events have loaded
    // {type: 'wikidata', qid, label, lat, long}, where lat and long are null
    //   for a building that is not loaded
    this._selection = null
    this._personFilter = null
    this._eventHandlesByPlace = new Map()
    this._personRouteEvents = EMPTY_ARRAY
    this._fitPersonFilterPending = false
    // A place the person panel points at while a person is selected.
    this._hoveredPlace = ''
    // Intentionally non-reactive: only read on filter-change events, never
    // needs to trigger a re-render on its own.
    this._activeSearchQuery = ''
    this._bounds = {}
    // The year of the slider: the historical map's date and the centre of the
    // time filter.
    this._year = new Date().getFullYear() - 50
    this._yearSpan = 50
    // Whether places are filtered to _year ± _yearSpan.
    this._timeFilter = false
    // Selected event types; places need an event of one of them.
    this._eventTypes = []
    // Event types occurring in the tree, most frequent first.
    this._availableEventTypes = []
    this._minYear = 1500
    this._pendingPlace = null
    this._pendingPerson = null
    this._zoom = getMapViewport()?.zoom ?? DEFAULT_ZOOM
    this._wikidata = new WikidataBuildingsController(this)
    // KML, GPX and GeoJSON files of the selected place.
    this._placeVectors = new PlaceVectorsController(this, {
      apiGet: endpoint => this.appState.apiGet(endpoint),
      isHidden: handle => this._hiddenOverlaysHandles.includes(handle),
      fitBounds: bounds => this._mapEl?.fitBounds(bounds),
    })
  }

  get _searchbox() {
    return this.renderRoot?.querySelector('grampsjs-map-searchbox')
  }

  connectedCallback() {
    super.connectedCallback()
    this._boundPlaceSelected = e => this._handleExternalPlaceSelected(e)
    this._boundPersonSelected = e => this._handleExternalPersonSelected(e)
    this._boundPlaceActive = e => this._handlePlaceActive(e)
    window.addEventListener('map:place-selected', this._boundPlaceSelected)
    window.addEventListener('map:person-selected', this._boundPersonSelected)
    window.addEventListener('map:place-active', this._boundPlaceActive)
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    window.removeEventListener('map:place-selected', this._boundPlaceSelected)
    window.removeEventListener('map:person-selected', this._boundPersonSelected)
    window.removeEventListener('map:place-active', this._boundPlaceActive)
  }

  _handleExternalPlaceSelected({detail}) {
    this._pendingPlace = detail
    this._applyPendingPlace()
  }

  _applyPendingPlace() {
    if (!this._pendingPlace) return
    if (!this._mapEl?._map) {
      requestAnimationFrame(() => this._applyPendingPlace())
      return
    }
    const place = this._pendingPlace
    this._pendingPlace = null
    // Defer one frame so the browser has computed layout after display:none →
    // display:block, then resize before flyTo so MapLibre knows its dimensions.
    requestAnimationFrame(() => {
      this._mapEl._map.resize()
      this._handlePlaceSelected(place)
    })
  }

  _handlePlaceActive(e) {
    this._hoveredPlace = e.detail.handle ?? ''
  }

  _handleExternalPersonSelected({detail: {person}}) {
    this._pendingPerson = person
    this._applyPendingPerson()
  }

  _applyPendingPerson() {
    if (!this._pendingPerson) return
    if (!this._mapEl?._map) {
      requestAnimationFrame(() => this._applyPendingPerson())
      return
    }
    const person = this._pendingPerson
    this._pendingPerson = null
    requestAnimationFrame(() => {
      this._mapEl._map.resize()
      this._handlePersonSelected(person)
    })
  }

  // eslint-disable-next-line class-methods-use-this
  _hasCoords(obj) {
    const lat = parseFloat(obj?.profile?.lat)
    const long = parseFloat(obj?.profile?.long)
    return (
      obj?.profile?.lat != null &&
      !Number.isNaN(lat) &&
      obj?.profile?.long != null &&
      !Number.isNaN(long) &&
      !(lat === 0 && long === 0)
    )
  }

  _select(selection) {
    this._selection = selection
    this._hoveredPlace = ''
    this._placeVectors.cancel()
    this._fitPersonFilterPending = false
    if (selection?.type !== 'person' && this._personFilter?.mode === 'self') {
      this._clearPersonFilter()
    }
  }

  get _personSelection() {
    return this._selection?.type === 'person' ? this._selection : null
  }

  // The slider has an effect while it filters or dates the historical map.
  get _timeSliderEnabled() {
    return this._timeFilter || this._mapStyle === 'ohm'
  }

  get _personFilterLabel() {
    const filter = this._personFilter
    const label = PERSON_FILTER_LABELS[filter?.mode]
    if (!label) return ''
    const name =
      personProfileName(filter.person.profile, {unnamed: ''}) ||
      filter.person.gramps_id
    return `${this._(label)} · ${name}`
  }

  get _highlightedHandles() {
    if (this._selection?.type === 'place') return [this._selection.handle]
    if (this._hoveredPlace) return [this._hoveredPlace]
    return EMPTY_ARRAY
  }

  get _placesForMap() {
    const selectedHandle =
      this._selection?.type === 'place' ? this._selection.handle : null
    const selectedPlace =
      selectedHandle &&
      !this._filteredPlaces.some(place => place.handle === selectedHandle)
        ? this._dataPlaces.find(place => place.handle === selectedHandle)
        : null
    const places = selectedPlace
      ? [...this._filteredPlaces, selectedPlace]
      : this._filteredPlaces
    return places
      .filter(place => this._hasCoords(place))
      .map(({handle, profile: {name, lat, long}}) => ({
        handle,
        name,
        lat,
        long,
        // A selected place outside the filter adds no heat.
        weight: this._placeWeights.get(handle) ?? 0,
      }))
  }

  renderContent() {
    const center = this._getMapCenter()
    const saved = getMapViewport()
    const zoom = saved ? saved.zoom : DEFAULT_ZOOM
    return html`
      <grampsjs-map
        .appState="${this.appState}"
        layerSwitcher
        locateControl
        width="100%"
        height="calc(var(--grampsjs-content-height) - 37px)"
        latitude="${center[0]}"
        longitude="${center[1]}"
        year="${this._year}"
        mapid="map-mapview"
        mapStyle="${this._mapStyle}"
        placesMode="${this._placesMode}"
        .heatmapSettings="${this._heatmapSettings}"
        .overlays="${this._getOverlaysForLayerSwitcher()}"
        @map:layerchange="${this._handleLayerChange}"
        @map:places-mode="${this._handlePlacesModeChange}"
        @map:heatmap-settings="${this._handleHeatmapSettings}"
        @map:load="${this._handleMapLoad}"
        @map:moveend="${this._handleMoveEnd}"
        @map:overlay-toggle="${this._handleOverlayToggle}"
        @map:overlay-opacity="${this._handleOverlayOpacity}"
        @map:marker-clicked="${this._handleMapMarkerClicked}"
        @map:wikidata-clicked="${this._handleWikidataClicked}"
        id="map"
        zoom="${zoom}"
        >${this._renderLayers()} ${this._renderVectorLayers()}
        ${this._renderWikidataLayer()}
        <grampsjs-map-person-lines-layer
          .events="${this._personRouteEvents}"
          .places="${this._personFilter?.mode === 'self'
            ? this._filteredPlaces
            : EMPTY_ARRAY}"
        ></grampsjs-map-person-lines-layer>
        <grampsjs-map-places-layer
          .places="${this._placesForMap}"
          .highlightedHandles="${this._highlightedHandles}"
          mode="${this._placesMode}"
          .radiusScale="${this._heatmapRadius}"
          .intensityScale="${this._heatmapIntensity}"
        ></grampsjs-map-places-layer
      ></grampsjs-map>
      ${this._wikidataVisible && this._zoom < WIKIDATA_MIN_ZOOM
        ? html`<div class="wikidata-hint">
            ${this._('Zoom in to see Wikidata buildings')}
          </div>`
        : ''}
      <grampsjs-map-searchbox
        @mapsearch:input="${this._handleSearchInput}"
        @mapsearch:clear="${this._handleSearchClear}"
        @mapsearch:selected="${this._handleSearchSelected}"
        @mapsearch:filter-change="${this._handleSearchFilterChange}"
        @map:filter-change="${this._handleFilterChange}"
        .appState="${this.appState}"
        year="${this._year}"
        yearSpan="${this._yearSpan}"
        ?timeFilter="${this._timeFilter}"
        .eventTypes="${this._availableEventTypes}"
        .selectedEventTypes="${this._eventTypes}"
        .personFilterLabel="${this._personFilterLabel}"
        value="${this._valueSearch}"
        >${this._renderPlaceDetails()}</grampsjs-map-searchbox
      >
      <grampsjs-map-time-slider
        min="${this._minYear}"
        value="${this._year}"
        span="${this._yearSpan}"
        ?timeFilter="${this._timeFilter}"
        ?disabled="${!this._timeSliderEnabled}"
        @timeslider:change="${this._handleTimeSliderChange}"
        .appState="${this.appState}"
      ></grampsjs-map-time-slider>
    `
  }

  _renderPlaceDetails() {
    const selection = this._selection
    if (selection?.type === 'person') {
      return this._renderPersonBox(selection)
    }
    if (selection?.type === 'wikidata') {
      return html`
        <grampsjs-wikidata-building-box
          qid="${selection.qid}"
          label="${selection.label}"
          placeHandle="${this._placeAtBuilding(selection)}"
          .appState="${this.appState}"
          @wikidata:place-selected="${this._handleWikidataPlaceSelected}"
        ></grampsjs-wikidata-building-box>
      `
    }
    if (selection?.type !== 'place') {
      return ''
    }
    // Mount a new panel so the selected event handles never filter the
    // previous place's data while the new details are loading.
    return keyed(
      selection.handle,
      html`
        <grampsjs-place-box
          handle="${selection.handle}"
          name="${selection.name}"
          .eventHandles="${this._eventHandlesByPlace.get(selection.handle) ??
          null}"
          .appState="${this.appState}"
        ></grampsjs-place-box>
      `
    )
  }

  _renderPersonBox({person, data, familyEvents}) {
    return html`
      <grampsjs-person-box
        handle="${data ? person.handle : ''}"
        name="${personProfileName(person.profile, {unnamed: ''})}"
        .personData="${data}"
        .familyEvents="${familyEvents ?? EMPTY_ARRAY}"
        .appState="${this.appState}"
      >
        ${data && (person.gramps_id || data.gramps_id)
          ? html`<md-outlined-button
              slot="actions"
              @click="${this._handleShowAncestors}"
            >
              <grampsjs-icon
                slot="icon"
                path="${mdiFilterVariant}"
                color="currentColor"
                aria-hidden="true"
              ></grampsjs-icon>
              ${this._('Ancestors')}
            </md-outlined-button>`
          : ''}
      </grampsjs-person-box>
    `
  }

  _handleLayerChange(e) {
    this._mapStyle = e.detail.style
    this._saveLayerSettings()
  }

  _handlePlacesModeChange(e) {
    this._placesMode = placesDisplayMode(e.detail.mode)
    this._saveLayerSettings()
  }

  // The settings of the heat map for the layer switcher.
  get _heatmapSettings() {
    return {
      radius: this._heatmapRadius,
      intensity: this._heatmapIntensity,
    }
  }

  // The radius and intensity change while a slider is dragged and are saved
  // once it is released.
  _handleHeatmapSettings({detail: {radius, intensity, final = true}}) {
    if (radius !== undefined) this._heatmapRadius = heatmapScale(radius)
    if (intensity !== undefined) {
      this._heatmapIntensity = heatmapScale(intensity)
    }
    if (final) this._saveLayerSettings()
  }

  _saveLayerSettings() {
    saveMapLayerSettings({
      style: this._mapStyle,
      hiddenOverlays: this._hiddenOverlaysHandles,
      overlayOpacity: this._overlayOpacity,
      placesMode: this._placesMode,
      heatmapRadius: this._heatmapRadius,
      heatmapIntensity: this._heatmapIntensity,
    })
  }

  _handleFilterChange({
    detail: {timeFilter, yearSpan, eventTypes, clearPersonFilter},
  }) {
    if (timeFilter !== undefined) this._timeFilter = timeFilter
    if (yearSpan !== undefined) this._yearSpan = yearSpan
    if (eventTypes !== undefined) this._eventTypes = eventTypes
    if (clearPersonFilter) {
      this._personFilter = null
      this._fitPersonFilterPending = false
    }
    this._applyPlaceFilter()
  }

  updated(changed) {
    super.updated(changed)
    if (changed.has('active') && this.active) {
      if (this._mapEl?._map) {
        this._mapEl._map.resize()
      }
      this._applyPendingPlace()
      this._applyPendingPerson()
      this._searchbox?.focus()
    }
    const prevLang = changed.get('appState')?.i18n?.lang
    if (
      changed.has('appState') &&
      prevLang !== undefined &&
      prevLang !== this.appState?.i18n?.lang
    ) {
      this._updateWikidataBuildings({immediate: true})
    }
  }

  _handleOverlayToggle(event) {
    const {overlay, visible} = event.detail
    if (visible) {
      this._hiddenOverlaysHandles = [
        ...this._hiddenOverlaysHandles.filter(
          handle => handle !== overlay.handle
        ),
      ]
    } else if (visible === false) {
      this._hiddenOverlaysHandles = [
        ...this._hiddenOverlaysHandles.filter(
          handle => handle !== overlay.handle
        ),
        overlay.handle,
      ]
    }
    this._saveLayerSettings()
    if (visible) this._placeVectors.show(overlay.handle)
    if (overlay.handle === WIKIDATA_LAYER_HANDLE) {
      if (visible) {
        this._updateWikidataBuildings({immediate: true})
      } else {
        this._wikidata.cancel()
        if (this._selection?.type === 'wikidata') this._clearSearchBox()
      }
    }
  }

  // GrampsjsMap applies the opacity to the tile layer while the slider is
  // dragged; the view stores and saves the value the drag ends on.
  _handleOverlayOpacity(event) {
    const {overlay, opacity, final} = event.detail
    if (!final) return
    this._overlayOpacity = {...this._overlayOpacity, [overlay.handle]: opacity}
    this._saveLayerSettings()
  }

  _handleTimeSliderChange(event) {
    this._year = event.detail.value
    this._applyPlaceFilter()
  }

  _handleSearchInput(event) {
    this._activeSearchQuery = event.detail.value
    this._fetchDataSearch(event.detail.value)
  }

  _handleSearchClear() {
    this._nominatimAbort?.abort()
    this.loading = false
    this._valueSearch = ''
    this._activeSearchQuery = ''
    this._searchFilter = DEFAULT_SEARCH_FILTER
    this._pendingPlace = null
    this._pendingPerson = null
    this._clearPersonFilter()
    this._select(null)
  }

  _clearSearchBox() {
    this._searchbox?.clear()
  }

  _handleSearchSelected(event) {
    const {object, object_type: objectType} = event.detail
    if (objectType === TYPE_PERSON) {
      this._handlePersonSelected(object)
    } else if (objectType === TYPE_EXTERNAL) {
      this._handleExternalSelected(object)
    } else {
      this._handlePlaceSelected(object)
    }
  }

  _handleExternalSelected(object) {
    const lat = parseFloat(object.lat)
    const lon = parseFloat(object.long)
    if (!isNaN(lat) && !isNaN(lon)) {
      this.flyTo(lat, lon)
    }
    this._activeSearchQuery = ''
    this._valueSearch = object.name || object.display_name || ''
    this._select(null)
  }

  _handlePersonSelected(person) {
    this._activeSearchQuery = ''
    this._valueSearch = personProfileName(person.profile, {unnamed: ''})
    this._select({type: 'person', person, data: null})
    this._searchbox?.showDetails()
    this._loadPersonFilter(person, 'self', {fit: true})
  }

  _handleShowAncestors() {
    const selection = this._personSelection
    if (!selection?.data) return
    const {person, data} = selection
    const grampsId = person.gramps_id ?? data.gramps_id
    if (!grampsId) return
    this._select(null)
    this._loadPersonFilter(
      {...person, gramps_id: grampsId, profile: person.profile ?? data.profile},
      'ancestors',
      {fit: true}
    )
  }

  _clearPersonFilter() {
    if (!this._personFilter) return
    this._personFilter = null
    this._fitPersonFilterPending = false
    this._applyPlaceFilter()
  }

  async _loadPersonFilter(person, mode, {fit = false} = {}) {
    // Each selection or refresh owns its request. A pending filter has no matches.
    const filter = {person, mode, eventHandles: null}
    this._personFilter = filter
    this._fitPersonFilterPending = fit
    this._applyPlaceFilter()
    const eventHandles =
      mode === 'self'
        ? await this._loadPersonDetails(filter)
        : await this._loadRelatedPersonEvents(filter)
    if (this._personFilter !== filter) return
    this._personFilter = {...filter, eventHandles}
    this._applyPlaceFilter()
  }

  async _loadRelatedPersonEvents(filter) {
    const result = await this.appState.apiGet(
      personEventsUrl(filter.person, filter.mode)
    )
    if (this._personFilter !== filter) return EMPTY_HANDLES
    if (Array.isArray(result.data)) {
      return new Set(result.data.flatMap(personAndFamilyEventHandles))
    }
    if ('error' in result) {
      fireEvent(this, 'grampsjs:error', {
        message: result.error,
        detail: result.errorDetail,
      })
    }
    return EMPTY_HANDLES
  }

  async _loadPersonDetails(filter) {
    const {person} = filter
    const selection = this._personSelection
    const lang = this.appState.i18n.lang || 'en'
    const result = await this.appState.apiGet(
      `/api/people/${person.handle}?extend=all&profile=all&locale=${lang}`
    )
    if (this._personFilter !== filter) return EMPTY_HANDLES
    if (!('data' in result)) {
      this._select(null)
      if (result.error) {
        fireEvent(this, 'grampsjs:error', {message: result.error})
      }
      return EMPTY_HANDLES
    }
    const familyEvents = await this._fetchFamilyEvents(result.data)
    if (this._personFilter !== filter) return EMPTY_HANDLES
    this._selection = {...selection, data: result.data, familyEvents}
    const events = [...(result.data.extended?.events ?? []), ...familyEvents]
    return new Set(events.map(event => event?.handle).filter(Boolean))
  }

  // The events of the families the person is a parent in that are not also
  // the person's own events, each with its profile. Empty if they fail to load.
  async _fetchFamilyEvents(extPerson) {
    const ownHandles = new Set(
      (extPerson.event_ref_list || []).map(ref => ref.ref)
    )
    const handles = personAndFamilyEventHandles(extPerson).filter(
      handle => !ownHandles.has(handle)
    )
    if (handles.length === 0) return []
    const lang = this.appState.i18n.lang || 'en'
    const result = await this.appState.apiGet(
      `/api/events/?handles=${handles.join(',')}&profile=self&locale=${lang}`
    )
    return 'data' in result ? result.data : []
  }

  _fitPersonFilter() {
    if (
      !this._fitPersonFilterPending ||
      !this._personFilter?.eventHandles ||
      this._placesRequest ||
      this._eventsRequest ||
      !this._mapEl?._map
    ) {
      return
    }
    this._fitPersonFilterPending = false
    const places = this._filteredPlaces.filter(place => this._hasCoords(place))
    if (places.length === 0) return
    if (places.length === 1) {
      this.flyTo(
        parseFloat(places[0].profile.lat),
        parseFloat(places[0].profile.long)
      )
      return
    }
    const lats = places.map(p => parseFloat(p.profile.lat))
    const lngs = places.map(p => parseFloat(p.profile.long))
    this._mapEl?.fitBounds([
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)],
    ])
  }

  _handleSearchFilterChange(event) {
    this._searchFilter = event.detail.filter
    if (this._searchFilter !== TYPE_EXTERNAL) {
      this._nominatimAbort?.abort()
      this.loading = false
    }
    if (this._activeSearchQuery) {
      this._fetchDataSearch(this._activeSearchQuery)
    }
  }

  _handleMapMarkerClicked(e) {
    const place = this._dataPlaces.find(p => p.handle === e.detail.handle)
    if (place) this._handlePlaceSelected(place, {flyTo: false})
  }

  // The coordinates come from the loaded buildings, since those of the
  // clicked map feature are rounded.
  _handleWikidataClicked(e) {
    const {qid, label} = e.detail
    const building = this._wikidata.buildings.find(b => b.qid === qid)
    this._activeSearchQuery = ''
    this._select({
      type: 'wikidata',
      qid,
      label,
      lat: building?.lat ?? null,
      long: building?.long ?? null,
    })
    this._valueSearch = label
    this._searchbox?.showDetails()
  }

  // The tree's place at a selected building, or ''.
  _placeAtBuilding({lat, long}) {
    if (lat === null || long === null) return ''
    return findPlaceAt(this._dataPlaces, lat, long)
  }

  // A place created for or linked to the selected building. A new place is
  // missing from the loaded places until they have been fetched again.
  _handleWikidataPlaceSelected(e) {
    const {handle, name} = e.detail
    const place = this._dataPlaces.find(p => p.handle === handle) ?? {
      handle,
      profile: {name},
    }
    this._handlePlaceSelected(place, {flyTo: false})
  }

  _handlePlaceSelected(object, {flyTo = true} = {}) {
    this._activeSearchQuery = ''
    this._valueSearch = object.profile.name
    const selection = {
      type: 'place',
      handle: object.handle,
      name: object.profile.name ?? '',
    }
    this._select(selection)
    this._searchbox?.showDetails()
    if (
      flyTo &&
      object.profile.lat != null &&
      object.profile.long != null &&
      !(object.profile.lat === 0 && object.profile.long === 0)
    ) {
      this.flyTo(object.profile.lat, object.profile.long)
    }
    // A place without coordinates is shown by its map files alone.
    this._loadPlaceVectors(selection, {fit: flyTo && !this._hasCoords(object)})
  }

  // Draws the KML, GPX and GeoJSON files of the selected place. A place that no
  // longer exists closes the selection.
  async _loadPlaceVectors(selection, {fit = false} = {}) {
    const result = await this._placeVectors.load(selection.handle, {fit})
    if (result === 'missing') this._clearSearchBox()
  }

  async _reloadPlaceVectors() {
    const result = await this._placeVectors.reload()
    if (result === 'missing') this._clearSearchBox()
  }

  get _mapEl() {
    return this.renderRoot.querySelector('grampsjs-map')
  }

  flyTo(latitude, longitude) {
    this._mapEl.flyTo(latitude, longitude)
  }

  panTo(latitude, longitude) {
    this._mapEl.panTo(latitude, longitude)
  }

  setZoom(zoom) {
    this._mapEl._map.setZoom(zoom)
  }

  getZoom() {
    return this._mapEl._map.getZoom()
  }

  _renderLayers() {
    return html` ${this._dataLayers.map(obj => this._renderMapLayer(obj))} `
  }

  _renderMapLayer(obj) {
    const boundsAttr = obj.attribute_list?.find(
      attr => attr.type === 'map:bounds'
    )?.value
    let bounds = null
    if (boundsAttr) {
      try {
        bounds = JSON.parse(boundsAttr)
      } catch {
        bounds = null
      }
    }
    return html`
      <grampsjs-map-tile-layer
        handle="${obj.handle}"
        checksum="${obj.checksum}"
        .bounds="${bounds}"
        .opacity="${this._overlayOpacity[obj.handle] ?? 1}"
        ?hidden="${this._hiddenOverlaysHandles.includes(obj.handle)}"
      ></grampsjs-map-tile-layer>
    `
  }

  _renderVectorLayers() {
    return repeat(
      this._placeVectors.layers.filter(
        l => l.data && !this._hiddenOverlaysHandles.includes(l.handle)
      ),
      layer => layer.handle,
      layer => html`
        <grampsjs-map-vector-layer
          handle="${layer.handle}"
          .data="${layer.data}"
        ></grampsjs-map-vector-layer>
      `
    )
  }

  // eslint-disable-next-line class-methods-use-this
  get _wikidataEnabled() {
    return window.grampsjsConfig?.mapWikidata !== false
  }

  get _wikidataVisible() {
    return (
      this._wikidataEnabled &&
      !this._hiddenOverlaysHandles.includes(WIKIDATA_LAYER_HANDLE)
    )
  }

  _renderWikidataLayer() {
    if (!this._wikidataEnabled) return ''
    return html`
      <grampsjs-map-wikidata-layer
        .buildings="${this._wikidataVisible
          ? this._wikidata.buildings
          : EMPTY_ARRAY}"
        selectedQid="${this._selection?.type === 'wikidata'
          ? this._selection.qid
          : ''}"
        year="${this._year}"
        yearSpan="${this._yearSpan}"
        ?timeFilter="${this._timeFilter}"
        ?hidden="${!this._wikidataVisible}"
      ></grampsjs-map-wikidata-layer>
    `
  }

  _getOverlaysForLayerSwitcher() {
    const visibleLayers = this._dataLayers.filter(obj =>
      this._isLayerVisible(
        JSON.parse(
          obj.attribute_list?.filter(attr => attr.type === 'map:bounds')?.[0]
            ?.value
        )
      )
    )
    const toOverlay = obj => ({
      handle: obj.handle,
      desc: obj.desc,
      visible: !this._hiddenOverlaysHandles.includes(obj.handle),
      group: 'own',
      thumbnail: {handle: obj.handle, checksum: obj.checksum, mime: obj.mime},
    })
    // The selected place's files are listed wherever the map is.
    const overlays = [
      // only tile overlays will have the slider
      ...visibleLayers.map(obj => ({
        ...toOverlay(obj),
        opacity: this._overlayOpacity[obj.handle] ?? 1,
      })),
      ...this._placeVectors.layers.map(l => ({
        ...toOverlay(l.media),
        desc: l.media.desc || l.media.gramps_id,
        status: l.loading ? this._('Loading...') : '',
      })),
    ]
    if (!this._wikidataEnabled) return overlays
    return [
      ...overlays,
      {
        handle: WIKIDATA_LAYER_HANDLE,
        desc: this._('Wikidata buildings'),
        visible: this._wikidataVisible,
        group: 'external',
        color: `var(--grampsjs-map-building-color, ${BUILDING_COLOR})`,
        status: this._wikidataStatus,
      },
    ]
  }

  get _wikidataStatus() {
    if (this._zoom < WIKIDATA_MIN_ZOOM) {
      return this._('Zoom in to see Wikidata buildings')
    }
    if (this._wikidata.loading) return this._('Loading...')
    const viewport = this._viewport
    if (!viewport) return ''
    const years = this._timeFilter
      ? {year: this._year, span: this._yearSpan}
      : null
    // A status only explains an empty map; visible buildings need none.
    const count = countBuildingsInView(
      this._wikidata.buildings,
      viewport,
      years
    )
    return count === 0 ? this._('No buildings here') : ''
  }

  // The current map bounds as {west, south, east, north}, once known.
  get _viewport() {
    const bounds = this._bounds
    if (typeof bounds?.getWest !== 'function') return null
    return {
      west: bounds.getWest(),
      south: bounds.getSouth(),
      east: bounds.getEast(),
      north: bounds.getNorth(),
    }
  }

  _isLayerVisible(bounds) {
    if (Object.keys(this._bounds).length === 0) {
      return false
    }
    const mapBounds = this._bounds
    if (
      bounds[1][0] > mapBounds._sw.lat && // layer south > map south
      bounds[0][0] < mapBounds._ne.lat && // layer north < map north
      bounds[1][1] > mapBounds._sw.lng && // layer east > map west
      bounds[0][1] < mapBounds._ne.lng // layer west < map east
    ) {
      return true
    }
    return false
  }

  // The initial viewport is not saved: saving it would stop _fetchPlaces
  // from centring a first visit on the tree's places.
  _handleMapLoad(e) {
    this._bounds = e.detail.bounds
    this._zoom = e.detail.zoom
    // The saved layer settings can have the building layer switched on.
    this._updateWikidataBuildings({immediate: true})
    this._fitPersonFilter()
  }

  _handleMoveEnd(e) {
    this._bounds = e.detail.bounds
    const {center, zoom} = e.detail
    if (center && zoom != null) {
      saveMapViewport(center.lat, center.lng, zoom)
      this._zoom = zoom
    }
    this._updateWikidataBuildings()
  }

  _updateWikidataBuildings({immediate = false} = {}) {
    const viewport = this._viewport
    if (!this._wikidataVisible || !viewport) return
    const lang = this.appState.i18n.lang || 'en'
    if (immediate) {
      this._wikidata.fetch(viewport, this._zoom, lang)
    } else {
      this._wikidata.scheduleFetch(viewport, this._zoom, lang)
    }
  }

  _applyPlaceFilter() {
    const {places, eventHandlesByPlace} = filterPlaces(
      this._dataPlaces,
      this._eventsByPlace,
      {
        years: yearRange(this._year, this._yearSpan, this._timeFilter),
        eventTypes: this._eventTypes,
        eventHandles: this._personFilter
          ? this._personFilter.eventHandles ?? EMPTY_HANDLES
          : null,
      }
    )
    this._placeWeights = countPlaceEvents(
      places,
      this._eventsByPlace,
      eventHandlesByPlace
    )
    this._filteredPlaces = places
    this._eventHandlesByPlace = eventHandlesByPlace
    this._personRouteEvents =
      this._personFilter?.mode === 'self'
        ? [...eventHandlesByPlace].flatMap(([place, handles]) =>
            this._eventsByPlace
              .get(place)
              .filter(event => handles.has(event.handle))
          )
        : EMPTY_ARRAY
    this._fitPersonFilter()
  }

  firstUpdated() {
    this._fetchPlaces()
    this._fetchDataLayers()
    this._fetchEvents()
  }

  _fetchDataAll() {
    this._fetchPlaces()
    this._fetchDataLayers()
    this._fetchEvents()
    if (this._selection?.type === 'place') {
      this._reloadPlaceVectors()
    }
  }

  async _fetchDataSearch(value) {
    if (this._searchFilter === TYPE_EXTERNAL) {
      await this._fetchNominatim(value)
      return
    }
    const typeFilter = this._searchFilter || DEFAULT_SEARCH_FILTER
    const query = encodeURIComponent(prefixSearchQuery(value))
    const locale = this.appState.i18n.lang || 'en'
    const data = await this.appState.apiGet(
      `/api/search/?query=${query}&locale=${locale}&profile=self&page=1&pagesize=20&type=${typeFilter}`
    )
    this.loading = false
    if ('data' in data) {
      this.error = false
      this._searchbox?.setResults(data.data)
    } else if ('error' in data) {
      this.error = true
      this._errorMessage = data.error
      this._searchbox?.setResults([])
    }
  }

  async _fetchNominatim(value) {
    this._nominatimAbort?.abort()
    this._nominatimAbort = new AbortController()
    const lang = (this.appState.i18n.lang || 'en').replaceAll('_', '-')
    try {
      const res = await queryNominatim(value, {
        lang,
        signal: this._nominatimAbort.signal,
      })
      if (res.error) {
        this.error = true
        this._errorMessage =
          res.status === 429
            ? this._('Too many requests. Please try again later.')
            : this._('External search failed')
        this._searchbox?.setResults([])
      } else {
        this.error = false
        this._searchbox?.setResults(
          res.data.map(r => ({
            object_type: TYPE_EXTERNAL,
            object: {
              name: r.name,
              display_name: r.display_name,
              lat: r.lat,
              long: r.lon,
            },
          }))
        )
      }
    } catch (e) {
      return
    }
    this.loading = false
  }

  // Places with the shape {handle, profile: {name, lat, long}}
  async _getPlaces() {
    const data = await this.appState.apiGet('/api/places/coordinates/')
    if (!('data' in data)) return data
    return {
      data: data.data.map(({handle, name, lat, long}) => ({
        handle,
        profile: {name, lat, long},
      })),
    }
  }

  async _fetchPlaces() {
    const request = {}
    this._placesRequest = request
    const data = await this._getPlaces()
    if (request !== this._placesRequest) return
    this._placesRequest = null
    this.loading = false
    if ('data' in data) {
      this.error = false
      this._dataPlaces = data.data
      this._applyPlaceFilter()
      if (!this._personFilter && !this._selection && !getMapViewport()) {
        const center = this._getMapCenter()
        this._mapEl?.jumpTo(center[0], center[1], 6)
      }
    } else if ('error' in data) {
      this.error = true
      this._errorMessage = data.error
    }
  }

  async _fetchEvents() {
    const request = {}
    this._eventsRequest = request
    const data = await this.appState.apiGet(
      '/api/events/?keys=date,handle,place,type'
    )
    if (request !== this._eventsRequest) return
    this._eventsRequest = null
    this.loading = false
    if ('data' in data) {
      this.error = false
      this._dataEvents = data.data.filter(event => event.place)
      this._eventsByPlace = new Map()
      for (const event of this._dataEvents) {
        const placeEvents = this._eventsByPlace.get(event.place) ?? []
        placeEvents.push(event)
        this._eventsByPlace.set(event.place, placeEvents)
      }
      this._minYear = this._getMinYear()
      this._availableEventTypes = countEventTypes(this._dataEvents)
      this._applyPlaceFilter()
    } else if ('error' in data) {
      this.error = true
      this._errorMessage = data.error
    }
  }

  _getMinYear() {
    const years = this._dataEvents
      ?.filter(event => event.place)
      ?.map(event => getGregorianYears(event.date)?.[0])
      ?.filter(y => y !== undefined)
    let minYear = Math.min(...years)
    const lastYear = new Date().getFullYear() - 1
    minYear = Math.min(minYear, lastYear)
    minYear = Math.max(minYear, 1) // disallow negative
    return minYear
  }

  async _fetchDataLayers() {
    const rules = {
      rules: [
        {
          name: 'HasAttribute',
          values: ['map:bounds', '*'],
          regex: true,
        },
      ],
    }
    const data = await this.appState.apiGet(
      `/api/media/?rules=${encodeURIComponent(JSON.stringify(rules))}`
    )
    this.loading = false
    if ('data' in data) {
      this.error = false
      this._dataLayers = data.data
    } else if ('error' in data) {
      this.error = true
      this._errorMessage = data.error
    }
  }

  _getMapCenter() {
    if (this._dataPlaces.length === 0) {
      const saved = getMapViewport()
      return saved ? [saved.lat, saved.lng] : DEFAULT_CENTER
    }
    let x = 0
    let y = 0
    let n = 0
    for (let i = 0; i < this._dataPlaces.length; i += 1) {
      const p = this._dataPlaces[i]
      if (
        p?.profile?.lat !== undefined &&
        p?.profile?.lat !== null &&
        (p?.profile?.lat !== 0 || p?.profile?.long !== 0)
      ) {
        x += p.profile.lat
        y += p.profile.long
        n += 1
      }
    }
    if (n === 0) {
      const saved = getMapViewport()
      return saved ? [saved.lat, saved.lng] : DEFAULT_CENTER
    }
    x /= n
    y /= n
    return [x, y]
  }

  handleUpdateStaleData() {
    this._fetchDataAll()
    if (this._personFilter) {
      const {person, mode} = this._personFilter
      this._loadPersonFilter(person, mode, {fit: this._fitPersonFilterPending})
    }
  }
}

window.customElements.define('grampsjs-view-map', GrampsjsViewMap)
