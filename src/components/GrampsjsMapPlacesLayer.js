import {LitElement} from 'lit'
import {fireEvent} from '../util.js'
import * as maplibregl from 'maplibre-gl'
import {
  PLACES_HEATMAP,
  PLACES_POINTS,
  heatmapIntensity,
  heatmapPaint,
  heatmapRadius,
  heatWeights,
  isPointInteractive,
  pointsOpacity,
} from '../mapHeatmap.js'
import {pointRadius, pointSortKey} from '../mapPoints.js'

const HEATMAP_LAYER = 'places-heatmap'

class GrampsjsMapPlacesLayer extends LitElement {
  static get properties() {
    return {
      places: {type: Array},
      highlightedHandles: {type: Array},
      // 'points' or 'heatmap'. In both, places weigh by their `weight`.
      mode: {type: String},
      // Factors on the default radius and intensity of the heat map.
      radiusScale: {type: Number},
      intensityScale: {type: Number},
    }
  }

  constructor() {
    super()
    this.places = []
    this.highlightedHandles = []
    this.mode = PLACES_POINTS
    this.radiusScale = 1
    this.intensityScale = 1
    this._map = null
    this._handlersAdded = false
    this._popup = null
    this._hoveredHandle = null
  }

  // No shadow DOM — this component renders no UI.
  createRenderRoot() {
    return this
  }

  // Called by GrampsjsMap on initial map load.
  addToMap(map) {
    this._map = map
    if (map.getLayer('places-layer')) map.removeLayer('places-layer')
    if (map.getLayer(HEATMAP_LAYER)) map.removeLayer(HEATMAP_LAYER)
    if (map.getSource('places')) map.removeSource('places')
    map.addSource('places', {type: 'geojson', data: this._buildGeoJSON()})
    this._layers().forEach(layer => map.addLayer(layer))
    if (!this._handlersAdded) {
      this._handlersAdded = true
      this._popup = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 15,
        className: 'grampsjs-place-tooltip',
      })
      map.on('click', 'places-layer', e => {
        const feature = this._interactiveFeature(e)
        if (!feature) return
        e.originalEvent.stopPropagation()
        fireEvent(this, 'map:marker-clicked', {
          handle: feature.properties.handle,
        })
      })
      // Not mouseenter, since in the heat map mode the points become
      // interactive while the mouse is on them as the map zooms in.
      map.on('mousemove', 'places-layer', e => {
        const feature = this._interactiveFeature(e)
        const handle = feature?.properties.handle ?? null
        if (handle === this._hoveredHandle) return
        this._hoveredHandle = handle
        map.getCanvas().style.cursor = feature ? 'pointer' : ''
        if (!feature || feature.properties.highlighted) {
          this._popup.remove()
          return
        }
        const coords = feature.geometry.coordinates.slice()
        this._popup
          .setLngLat(coords)
          .setText(feature.properties.name)
          .addTo(map)
      })
      map.on('mouseleave', 'places-layer', () => {
        this._hoveredHandle = null
        map.getCanvas().style.cursor = ''
        this._popup.remove()
      })
    }
  }

  // Called by GrampsjsMap inside setStyle's transformStyle callback so the
  // places source and layer are part of the new style from its very first frame.
  getTransformStyleContribution(_prev, next) {
    return {
      ...next,
      sources: {
        ...next.sources,
        places: {type: 'geojson', data: this._buildGeoJSON()},
      },
      layers: [...next.layers, ...this._layers()],
    }
  }

  updated(changed) {
    // the heat of the places is only computed for the heat map
    if (
      changed.has('places') ||
      changed.has('highlightedHandles') ||
      changed.has('mode')
    ) {
      this._updateSource()
    }
    if (changed.has('mode')) {
      this._updateMode()
    }
    if (changed.has('radiusScale') || changed.has('intensityScale')) {
      this._updateHeatmapPaint()
    }
  }

  // The heat map lies below the points, which show the highlighted place on
  // top of it and take over from it at high zoom levels.
  _layers() {
    return [
      {
        id: HEATMAP_LAYER,
        type: 'heatmap',
        source: 'places',
        layout: {visibility: this._heatmapVisibility()},
        paint: heatmapPaint({
          radiusScale: this.radiusScale,
          intensityScale: this.intensityScale,
        }),
      },
      {
        id: 'places-layer',
        type: 'circle',
        source: 'places',
        layout: {'circle-sort-key': pointSortKey},
        paint: this._paint(),
      },
    ]
  }

  _heatmapVisibility() {
    return this.mode === PLACES_HEATMAP ? 'visible' : 'none'
  }

  _updateMode() {
    const map = this._map
    if (!map?.getLayer('places-layer') || !map.getLayer(HEATMAP_LAYER)) return
    map.setLayoutProperty(
      HEATMAP_LAYER,
      'visibility',
      this._heatmapVisibility()
    )
    const paint = this._paint()
    ;['circle-opacity', 'circle-stroke-opacity'].forEach(property =>
      map.setPaintProperty('places-layer', property, paint[property])
    )
  }

  _updateHeatmapPaint() {
    const map = this._map
    if (!map?.getLayer(HEATMAP_LAYER)) return
    map.setPaintProperty(
      HEATMAP_LAYER,
      'heatmap-radius',
      heatmapRadius(this.radiusScale)
    )
    map.setPaintProperty(
      HEATMAP_LAYER,
      'heatmap-intensity',
      heatmapIntensity(this.intensityScale)
    )
  }

  // The topmost visible point of a mouse event. Points hidden behind the heat
  // map at this zoom level don't count, since they may cover the highlighted
  // place.
  _interactiveFeature(e) {
    const zoom = this._map.getZoom()
    return (
      e.features?.find(feature =>
        isPointInteractive(
          this.mode,
          zoom,
          Boolean(feature.properties.highlighted)
        )
      ) ?? null
    )
  }

  _updateSource() {
    if (!this._map) return
    const source = this._map.getSource('places')
    if (source) {
      source.setData(this._buildGeoJSON())
    } else if (this._map.isStyleLoaded()) {
      this.addToMap(this._map)
    }
  }

  _buildGeoJSON() {
    const anyHighlighted = this.highlightedHandles?.length > 0
    const places = this.places || []
    const heat = this.mode === PLACES_HEATMAP ? heatWeights(places) : null
    return {
      type: 'FeatureCollection',
      features: places.map((place, i) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [parseFloat(place.long), parseFloat(place.lat)],
        },
        properties: {
          handle: place.handle,
          name: place.name,
          highlighted: (this.highlightedHandles || []).includes(place.handle),
          anyHighlighted,
          weight: place.weight ?? 0,
          ...(heat ? {heat: heat[i]} : {}),
        },
      })),
    }
  }

  _paint() {
    const markerColor =
      getComputedStyle(document.documentElement)
        .getPropertyValue('--grampsjs-map-marker-color')
        .trim() || '#ea4335'
    return {
      'circle-radius': pointRadius,
      'circle-color': markerColor,
      'circle-opacity': pointsOpacity(
        [
          'case',
          ['get', 'highlighted'],
          1,
          ['case', ['boolean', ['get', 'anyHighlighted'], false], 0.35, 0.6],
        ],
        this.mode
      ),
      'circle-stroke-width': ['case', ['get', 'highlighted'], 3, 1.5],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-opacity': pointsOpacity(1, this.mode),
    }
  }
}

window.customElements.define(
  'grampsjs-map-places-layer',
  GrampsjsMapPlacesLayer
)
