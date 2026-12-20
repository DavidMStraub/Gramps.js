import {html, css, LitElement} from 'lit'
import * as maplibregl from 'maplibre-gl'
import * as Diplomat from '@americana/diplomat'

import '@material/web/iconbutton/icon-button.js'
import '@material/web/menu/menu'
import '@material/web/menu/menu-item'
import '@material/web/checkbox/checkbox'

import './GrampsjsMapOverlay.js'
import './GrampsjsMapLayerSwitcher.js'
import './GrampsjsIcon.js'
import {fireEvent} from '../util.js'
import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'

const MAP_STYLE_BASE = 'base'
const MAP_STYLE_OHM = 'ohm'
const THEME_DARK = 'dark'

// MapLibre starts a module worker, which browsers refuse unless it is served
// with a JavaScript MIME type. Many servers send .mjs files as
// application/octet-stream, so the worker is served as a .js file. The file
// name stays the same across MapLibre releases, so the version parameter keeps
// browsers from using a cached worker from an older release.
const MAPLIBRE_WORKER_URL = `/maplibre-gl-worker.js?v=${maplibregl.getVersion()}`
maplibregl.setWorkerUrl(MAPLIBRE_WORKER_URL)

const defaultConfig = {
  mapOhmStyle: 'https://www.openhistoricalmap.org/map-styles/main/main.json',
  mapBaseStyleLight: 'https://tiles.openfreemap.org/styles/liberty',
  mapBaseStyleDark: 'https://tiles.openfreemap.org/styles/dark',
}

// OpenHistoricalMap name locales for Gramps languages whose code is not an
// OpenHistoricalMap name suffix, most specific first. The suffixes are OSM
// tags, with lowercase regions (name_pt-br) and fallbacks to the base
// language. Other Gramps languages use their code as is.
const OHM_NAME_LOCALES = {
  de_AT: ['de-at', 'de'],
  en_GB: ['en-gb', 'en'],
  nb: ['nb', 'no'],
  nn: ['nn', 'no'],
  pt_BR: ['pt-br', 'pt'],
  pt_PT: ['pt-pt', 'pt'],
  zh_CN: ['zh-hans', 'zh-cn', 'zh'],
  zh_HK: ['zh-hk', 'zh-hant', 'zh'],
  zh_TW: ['zh-hant', 'zh-tw', 'zh'],
}

// Returns the OpenHistoricalMap name locales for a Gramps language code.
export function getOhmNameLocales(lang) {
  return OHM_NAME_LOCALES[lang] ?? [lang]
}

// OpenFreeMap name locales for Gramps languages whose code is not an
// OpenFreeMap name suffix. The tiles have names in a fixed set of languages
// without regional variants (name:pt, name:zh-Hans). Other Gramps languages
// use their code as is.
const BASE_NAME_LOCALES = {
  de_AT: ['de'],
  en_GB: ['en'],
  nb: ['no'],
  nn: ['no'],
  pt_BR: ['pt'],
  pt_PT: ['pt'],
  zh_CN: ['zh-Hans', 'zh'],
  zh_HK: ['zh-Hant', 'zh'],
  zh_TW: ['zh-Hant', 'zh'],
}

// Returns the OpenFreeMap name locales for a Gramps language code.
export function getBaseNameLocales(lang) {
  return BASE_NAME_LOCALES[lang] ?? [lang]
}

// Whether an expression reads a name property such as name, name_en or
// name:latin.
function readsName(expression) {
  if (!Array.isArray(expression) || expression[0] === 'literal') return false
  if (expression[0] === 'get') return /^name([:_]|$)/.test(expression[1])
  return expression.slice(1).some(readsName)
}

// Returns a copy of an OpenFreeMap style with labels in the given locales.
// The style's own labels prefer English names, so each label reading a name
// is reset to the local name, which Diplomat then localizes.
export function localizeBaseStyle(style, locales) {
  const localized = structuredClone(style)
  localized.layers.forEach(layer => {
    if (readsName(layer.layout?.['text-field'])) {
      // eslint-disable-next-line no-param-reassign
      layer.layout['text-field'] = ['get', 'name']
    }
    Diplomat.prepareLayer(layer)
  })
  Diplomat.localizeLayers(localized.layers, locales)
  return localized
}

// Returns a copy of an OpenHistoricalMap style with labels in the given
// locales.
export function localizeOhmStyle(style, locales) {
  const localized = structuredClone(style)
  localized.layers.forEach(layer => Diplomat.prepareLayer(layer))
  Diplomat.localizeLayers(localized.layers, locales, {
    localizedNamePropertyFormat: 'name_$1',
  })
  const state = Diplomat.getGlobalStateForLocalization(locales)
  localized.state = {...localized.state}
  Object.entries(state).forEach(([name, value]) => {
    localized.state[name] = {default: value}
  })
  return localized
}

// The global state property with the year that the historical map shows, as
// decimal years and ISO years, which OpenHistoricalMap features carry. It is
// false to show features of all times, as null resets it to the default.
const OHM_DATES_STATE = 'grampsjs_dates'

// Returns the global state value of the historical map for a year, which
// is 0 or less for all times. ISO dates of features compare to the ISO years
// as strings, which also works for dates without a month or day.
export function getOhmDates(year) {
  if (!(year > 0)) return false
  const isoYear = y => String(y).padStart(4, '0')
  return {
    start: year,
    end: year + 1,
    startDate: isoYear(year),
    endDate: isoYear(year + 1),
  }
}

const ohmDates = ['global-state', OHM_DATES_STATE]

// Whether a feature exists in the year in the global state. A feature
// without a start or end date has existed since or lasts forever.
const OHM_YEAR_FILTER = [
  'any',
  ['!', ['to-boolean', ohmDates]],
  [
    'all',
    [
      'case',
      ['has', 'start_decdate'],
      ['<', ['get', 'start_decdate'], ['get', 'end', ohmDates]],
      ['has', 'start_date'],
      ['<', ['get', 'start_date'], ['get', 'endDate', ohmDates]],
      true,
    ],
    [
      'case',
      ['has', 'end_decdate'],
      ['>=', ['get', 'end_decdate'], ['get', 'start', ohmDates]],
      ['has', 'end_date'],
      ['>=', ['get', 'end_date'], ['get', 'startDate', ohmDates]],
      true,
    ],
  ],
]

// Returns a copy of an OpenHistoricalMap style that shows the features of a
// year. The year is the default of a global state property, so later years
// only change the global state.
export function filterOhmStyleByYear(style, year) {
  return {
    ...style,
    layers: style.layers.map(layer =>
      'source-layer' in layer
        ? {
            ...layer,
            filter: layer.filter
              ? ['all', layer.filter, OHM_YEAR_FILTER]
              : OHM_YEAR_FILTER,
          }
        : layer
    ),
    state: {...style.state, [OHM_DATES_STATE]: {default: getOhmDates(year)}},
  }
}

class GrampsjsMap extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        .mapcontainer {
          position: relative;
        }

        /* Out of the flow, so the switcher adds no height below the map. */
        .map-layerswitcher {
          position: absolute;
          left: 10px;
          bottom: 10px;
          z-index: 1;
        }

        .maplibregl-ctrl-group {
          border-radius: 12px !important;
        }
        .maplibregl-ctrl-bottom-right {
          right: 8px;
        }
        .grampsjs-place-tooltip .maplibregl-popup-content {
          padding: 4px 12px;
          border-radius: 9999px;
          font-size: 13px;
          font-weight: 500;
          background: var(--md-sys-color-surface-container-high);
          color: var(--md-sys-color-on-surface);
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.2);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .grampsjs-place-tooltip .maplibregl-popup-tip {
          border-top-color: var(
            --md-sys-color-surface-container-high
          ) !important;
        }
      `,
    ]
  }

  render() {
    return html`
      <link rel="stylesheet" href="maplibre-gl.css" />
      <div
        class="mapcontainer"
        style="width:${this.width}; height:${this.height};"
      >
        <div id="${this.mapid}" style="z-index: 0; width: 100%; height: 100%;">
          <slot @slotchange="${this._onSlotChange}"> </slot>
        </div>
        ${this.layerSwitcher ? this._renderLayerSwitcher() : html`<div></div>`}
      </div>
    `
  }

  _renderLayerSwitcher() {
    return html`
      <div class="map-layerswitcher">
        <grampsjs-map-layer-switcher
          .appState="${this.appState}"
          .overlays="${this.overlays}"
          .currentStyle="${this.mapStyle}"
          .placesMode="${this.placesMode}"
          .heatmapSettings="${this.heatmapSettings}"
          year="${this.year}"
          @map:layerchange="${this._handleLayerChange}"
          @map:overlay-toggle="${this._handleOverlayToggle}"
          @map:overlay-opacity="${this._handleOverlayOpacity}"
        ></grampsjs-map-layer-switcher>
      </div>
    `
  }

  static get properties() {
    return {
      height: {type: String},
      width: {type: String},
      latitude: {type: Number},
      longitude: {type: Number},
      year: {type: Number},
      mapid: {type: String},
      zoom: {type: Number},
      latMin: {type: Number},
      latMax: {type: Number},
      longMin: {type: Number},
      longMax: {type: Number},
      overlays: {type: Array},
      layerSwitcher: {type: Boolean},
      // The map style to show: 'base' or 'ohm'. The layer switcher sets it
      // too; the map applies it once the style JSON is fetched.
      mapStyle: {type: String},
      // How the places show, for the layer switcher: 'points' or 'heatmap'.
      // Empty on maps without a choice.
      placesMode: {type: String},
      // The heat map settings for the layer switcher: {radius, intensity}.
      heatmapSettings: {type: Object},
      _map: {type: Object},
    }
  }

  constructor() {
    super()
    this.height = '500px'
    this.width = '100%'
    this.zoom = 13
    this.mapid = 'mapid'
    this.latitude = 0
    this.longitude = 0
    this.year = -1
    this.latMin = 0
    this.latMax = 0
    this.longMin = 0
    this.longMax = 0
    this.overlays = []
    this.layerSwitcher = false
    this.mapStyle = MAP_STYLE_BASE
    this.placesMode = ''
    this.heatmapSettings = {}
    this._mediaQuery = undefined
    // Style JSON requests by URL.
    this._styleRequests = new Map()
    // The style shown by MapLibre, and the key (URL and locales) of the style
    // shown and the one being loaded. See _syncStyle.
    this._appliedStyle = undefined
    this._appliedKey = undefined
    this._pendingKey = undefined
  }

  connectedCallback() {
    super.connectedCallback()
    this._mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    this._mediaQuery.addEventListener('change', this._onThemeChange)
    // A map removed on disconnect is created again on reconnect.
    if (this.hasUpdated && !this._map) {
      this._createMap()
      this._syncStyle()
    }
  }

  disconnectedCallback() {
    this._mediaQuery?.removeEventListener('change', this._onThemeChange)
    super.disconnectedCallback()
    // Frees the WebGL context once the slotted layers, which are disconnected
    // after this element, have removed themselves from the map. An element
    // that is only moved is connected again by then and keeps its map.
    queueMicrotask(() => {
      if (!this.isConnected) this._removeMap()
    })
  }

  firstUpdated() {
    this._createMap()
  }

  _removeMap() {
    if (!this._map) return
    this._map.remove()
    this._map = undefined
    this._mapInitialLoadFired = false
    this._appliedStyle = undefined
    this._appliedKey = undefined
    this._pendingKey = undefined
  }

  _createMap() {
    const mapel = this.shadowRoot.getElementById(this.mapid)
    // The style is set by _syncStyle, from updated().
    this._map = new maplibregl.Map({
      container: mapel,
      center: [this.longitude, this.latitude],
      zoom: this.zoom,
      attributionControl: true,
      transformRequest: (url, resourceType) => {
        const u = new URL(url, location.origin)
        if (
          (resourceType === 'Image' || resourceType === 'Tile') &&
          u.pathname.startsWith('/api/media/')
        ) {
          const jwt =
            localStorage.getItem('access_token') || u.searchParams.get('jwt')
          u.searchParams.delete('jwt')
          const headers = jwt ? {Authorization: `Bearer ${jwt}`} : {}
          return {url: u.toString(), headers}
        }
        return {url}
      },
    })
    this._map.on('click', e => {
      const mapContainer = this._map.getContainer()

      const customEvent = new CustomEvent('mapclick', {
        detail: e,
        bubbles: true,
        composed: true,
      })

      mapContainer.dispatchEvent(customEvent)
    })
    this._map.addControl(new maplibregl.NavigationControl(), 'bottom-right')
    // Add geolocate control to the map controller
    this._map.addControl(
      new maplibregl.GeolocateControl({
        positionOptions: {
          enableHighAccuracy: true,
        },
        trackUserLocation: true,
        showUserHeading: true,
      }),
      'bottom-right'
    )
    this._map.on('load', () => {
      this._mapInitialLoadFired = true
      if (this.latMin !== 0 || this.latMax !== 0) {
        this._map.fitBounds([
          [this.longMin, this.latMin],
          [this.longMax, this.latMax],
        ])
      }
      this._slottedChildren
        .filter(el => typeof el.addToMap === 'function')
        .forEach(el => el.addToMap(this._map))
      this._prefetchAlternateStyle()
      this._fireViewport('map:load')
    })
    this._map.on('moveend', () => this._fireViewport('map:moveend'))
    // The year may have changed while the style was loading.
    this._map.on('style.load', () => this._applyYear())
  }

  _fireViewport(eventName) {
    fireEvent(this, eventName, {
      bounds: this._map.getBounds(),
      center: this._map.getCenter(),
      zoom: this._map.getZoom(),
    })
  }

  get _slottedChildren() {
    const slot = this.shadowRoot.querySelector('slot')
    return slot.assignedElements({flatten: true})
  }

  // Handles children added after the map's load event (e.g. async data layers).
  _onSlotChange() {
    // Only initialise children that haven't been added to the map yet — never
    // re-call addToMap on an already-initialised layer, as that would briefly
    // remove and re-add its MapLibre source/layers on every slot mutation.
    const toInit = this._slottedChildren.filter(
      el => typeof el.addToMap === 'function' && !el._map
    )
    if (!toInit.length) return
    if (!this._isStyleLoaded()) {
      // If the initial load has already fired but isStyleLoaded() is transiently
      // false (e.g. sprites still loading), defer addToMap until the map is idle.
      if (this._mapInitialLoadFired) {
        this._map.once('idle', () => {
          // Recompute from the live slot — elements may have been removed
          // between now and when idle fires (e.g. during a slow OHM load).
          this._slottedChildren
            .filter(el => typeof el.addToMap === 'function' && !el._map)
            .forEach(el => el.addToMap(this._map))
        })
      }
      return
    }
    toInit.forEach(el => el.addToMap(this._map))
  }

  panTo(latitude, longitude) {
    if (this._map !== undefined) {
      this._map.panTo([longitude, latitude])
    }
  }

  jumpTo(latitude, longitude, zoom) {
    if (this._map !== undefined) {
      this._map.jumpTo({center: [longitude, latitude], zoom})
    }
  }

  fitBounds(bounds, options = {}) {
    if (this._map !== undefined) {
      this._map.fitBounds(bounds, {padding: 60, maxZoom: 14, ...options})
    }
  }

  flyTo(latitude, longitude) {
    if (this._map !== undefined) {
      this._map.flyTo({
        center: [longitude, latitude],
        zoom: Math.max(this._map.getZoom(), 14),
        speed: 2.5,
      })
    }
  }

  updated(changed) {
    // appState carries the theme and the language, which select the style.
    if (changed.has('mapStyle') || changed.has('appState')) {
      this._syncStyle()
    }
    if (changed.has('year')) {
      this._applyYear()
    }
  }

  _isStyleLoaded() {
    return Boolean(this._map?.style && this._map.isStyleLoaded())
  }

  // Shows the features of the selected year on the historical map.
  _applyYear() {
    if (this._appliedStyle === MAP_STYLE_OHM && this._isStyleLoaded()) {
      this._map.setGlobalStateProperty(OHM_DATES_STATE, getOhmDates(this.year))
    }
  }

  // The name locales of the Gramps language in the given style. Without
  // browser locales, a place lacking a name in the Gramps language shows its
  // local name.
  _getLocales(style) {
    const lang = this.appState?.i18n?.lang
    if (!lang) return Diplomat.getLocales()
    return style === MAP_STYLE_OHM
      ? getOhmNameLocales(lang)
      : getBaseNameLocales(lang)
  }

  _handleLayerChange(e) {
    this.mapStyle = e.detail.style
  }

  _onThemeChange = () => {
    this._syncStyle()
  }

  _handleOverlayToggle(e) {
    const {overlay, visible} = e.detail
    this._slottedChildren
      .filter(
        el =>
          (overlay.handle && el.handle === overlay.handle) ||
          (!overlay.handle && el.title === overlay.desc)
      )
      .forEach(el => {
        // eslint-disable-next-line no-param-reassign
        el.hidden = !visible
      })
  }

  _handleOverlayOpacity(e) {
    const {overlay, opacity} = e.detail
    this._slottedChildren
      .filter(el => overlay.handle && el.handle === overlay.handle)
      .filter(el => 'opacity' in el)
      .forEach(el => {
        el.opacity = opacity
      })
  }

  // Brings the map to the style selected by mapStyle, the theme and the
  // language. The style JSON is fetched and localized before setStyle, which
  // then applies it synchronously. A load that finishes after the selection
  // changed is dropped.
  async _syncStyle() {
    if (!this._map) return
    const style =
      this.mapStyle === MAP_STYLE_OHM ? MAP_STYLE_OHM : MAP_STYLE_BASE
    const url = this._getStyleUrl(style)
    const locales = this._getLocales(style)
    const key = `${url} ${locales.join(',')}`
    if (key === this._appliedKey) {
      this._pendingKey = undefined
      return
    }
    if (key === this._pendingKey) return
    this._pendingKey = key
    let json
    try {
      json = await this._loadStyle(url)
    } catch (e) {
      if (this._pendingKey === key) {
        this._pendingKey = undefined
        this._handleStyleLoadError(style)
      }
      return
    }
    if (this._pendingKey !== key || !this._map) return
    this._pendingKey = undefined
    // The cached JSON stays untouched; setStyle gets a copy.
    json =
      style === MAP_STYLE_OHM
        ? filterOhmStyleByYear(localizeOhmStyle(json, locales), this.year)
        : localizeBaseStyle(json, locales)
    // Layers add themselves on the first load; later styles keep them.
    const contributors = this._appliedKey
      ? this._slottedChildren.filter(
          el => typeof el.getTransformStyleContribution === 'function'
        )
      : []
    this._appliedStyle = style
    this._appliedKey = key
    this._map.setStyle(
      json,
      contributors.length > 0
        ? {
            transformStyle: (prev, next) =>
              contributors.reduce((s, el) => {
                try {
                  return el.getTransformStyleContribution(prev, s)
                } catch (e) {
                  console.warn('transformStyle contribution failed:', e)
                  return s
                }
              }, next),
          }
        : undefined
    )
  }

  // Selects the style that is still shown, or the base map if nothing is
  // shown yet, so the switcher is accurate and the failed style can be
  // selected again to retry.
  _handleStyleLoadError(style) {
    fireEvent(this, 'grampsjs:error', {
      message: this._('The map could not be loaded.'),
    })
    const fallback =
      this._appliedStyle ??
      (style === MAP_STYLE_OHM ? MAP_STYLE_BASE : undefined)
    if (fallback === undefined || fallback === this.mapStyle) return
    this.mapStyle = fallback
    fireEvent(this, 'map:layerchange', {style: fallback})
  }

  _prefetchAlternateStyle() {
    const alternateStyle =
      this._appliedStyle === MAP_STYLE_BASE ? MAP_STYLE_OHM : MAP_STYLE_BASE
    this._loadStyle(this._getStyleUrl(alternateStyle)).catch(() => {})
  }

  // Resolves to the style JSON. A failed request is dropped from the cache so
  // the next call retries it.
  _loadStyle(url) {
    if (!this._styleRequests.has(url)) {
      const request = fetch(url).then(response => {
        if (!response.ok) throw new Error(`${response.status} ${url}`)
        return response.json()
      })
      request.catch(() => this._styleRequests.delete(url))
      this._styleRequests.set(url, request)
    }
    return this._styleRequests.get(url)
  }

  _getStyleUrl(style) {
    const config = {...defaultConfig, ...window.grampsjsConfig}
    const theme = this.appState.getCurrentTheme()
    const mapBaseStyle =
      theme === THEME_DARK ? config.mapBaseStyleDark : config.mapBaseStyleLight
    return style === MAP_STYLE_BASE ? mapBaseStyle : config.mapOhmStyle
  }
}

window.customElements.define('grampsjs-map', GrampsjsMap)
