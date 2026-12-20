/*
How the map view shows its places: as points, or as a heat map in which each
place weighs as much as the events at it that match the filters.
*/

export const PLACES_POINTS = 'points'
export const PLACES_HEATMAP = 'heatmap'

// The place display mode, points unless a valid mode is given.
export function placesDisplayMode(mode) {
  return mode === PLACES_HEATMAP ? PLACES_HEATMAP : PLACES_POINTS
}

// Between these zoom levels the heat map fades out and the points fade in.
// From the level of single towns on, the points say more than the heat.
export const HEATMAP_FADE_START = 9
export const HEATMAP_FADE_END = 11

// The zoom level from which the points of the heat map mode can be clicked.
export const HEATMAP_POINTS_MIN_ZOOM =
  (HEATMAP_FADE_START + HEATMAP_FADE_END) / 2

// The heat of a place with a single event, so that it still shows next to a
// place with hundreds of events.
export const HEAT_MIN = 0.25

// Heat of a place with `weight` events between HEAT_MIN and 1, relative to
// the place with the most events, and 0 without events. The logarithm keeps
// the home village of a family from outshining every other place.
export function heatWeight(weight, maxWeight) {
  if (!(weight > 0)) return 0
  if (weight >= maxWeight) return 1
  // weight < maxWeight, so maxWeight > 1
  const ratio = Math.log(Math.max(1, weight)) / Math.log(maxWeight)
  return HEAT_MIN + (1 - HEAT_MIN) * ratio
}

// The heat of each place, by the property `weight` of the places.
export function heatWeights(places) {
  // not Math.max(...weights), which overflows the call stack in large trees
  const maxWeight = places.reduce(
    (max, place) => Math.max(max, place.weight ?? 0),
    0
  )
  return places.map(place => heatWeight(place.weight ?? 0, maxWeight))
}

// Yellow to dark red, after ColorBrewer YlOrRd, so the hottest places are
// red like the place markers. Thin heat is translucent, so the map stays
// readable below it on the light and the dark base map.
export const HEATMAP_COLORS = [
  [0, 'rgba(254, 217, 118, 0)'],
  [0.1, 'rgba(254, 217, 118, 0.6)'],
  [0.3, 'rgba(254, 178, 76, 0.85)'],
  [0.5, 'rgb(253, 141, 60)'],
  [0.7, 'rgb(240, 59, 32)'],
  [1, 'rgb(189, 0, 38)'],
]

// The radius and intensity sliders multiply the defaults by a factor in this
// range.
export const HEATMAP_SCALE_MIN = 0.5
export const HEATMAP_SCALE_MAX = 2

// A radius or intensity factor in the range of the sliders, 1 unless a number
// is given.
export function heatmapScale(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1
  return Math.min(HEATMAP_SCALE_MAX, Math.max(HEATMAP_SCALE_MIN, value))
}

// The sliders run in steps of a tenth of a doubling, with 1x in the middle:
// position -10 halves the default, 10 doubles it.
export const HEATMAP_SLIDER_STEPS = 10

export function heatmapScaleToSlider(scale) {
  return Math.round(Math.log2(heatmapScale(scale)) * HEATMAP_SLIDER_STEPS)
}

export function heatmapSliderToScale(position) {
  return heatmapScale(
    Math.round(2 ** (Number(position) / HEATMAP_SLIDER_STEPS) * 100) / 100
  )
}

// The factor as the slider label shows it, like 1.4×.
export function heatmapScaleLabel(scale) {
  return `${Math.round(heatmapScale(scale) * 10) / 10}×`
}

// Places in a region add up, so the heat would saturate at low zoom levels
// where they lie close together.
const INTENSITY_STOPS = [
  [0, 0.4],
  [6, 0.8],
  [HEATMAP_FADE_END, 1.5],
]

// Grows with the zoom level so a place covers roughly its surroundings.
const RADIUS_STOPS = [
  [0, 8],
  [5, 18],
  [8, 30],
  [HEATMAP_FADE_END, 45],
]

function scaledStops(stops, scale) {
  return stops.flatMap(([zoom, value]) => [zoom, value * heatmapScale(scale)])
}

export function heatmapIntensity(scale = 1) {
  return [
    'interpolate',
    ['linear'],
    ['zoom'],
    ...scaledStops(INTENSITY_STOPS, scale),
  ]
}

export function heatmapRadius(scale = 1) {
  return [
    'interpolate',
    ['exponential', 1.5],
    ['zoom'],
    ...scaledStops(RADIUS_STOPS, scale),
  ]
}

export function heatmapPaint({radiusScale = 1, intensityScale = 1} = {}) {
  return {
    'heatmap-weight': ['coalesce', ['get', 'heat'], 0],
    'heatmap-intensity': heatmapIntensity(intensityScale),
    'heatmap-radius': heatmapRadius(radiusScale),
    'heatmap-color': [
      'interpolate',
      ['linear'],
      ['heatmap-density'],
      ...HEATMAP_COLORS.flat(),
    ],
    'heatmap-opacity': [
      'interpolate',
      ['linear'],
      ['zoom'],
      HEATMAP_FADE_START,
      0.85,
      HEATMAP_FADE_END,
      0,
    ],
  }
}

// The opacity of the place points in the given mode. In the heat map mode the
// points fade in as the heat map fades out, except a highlighted place, which
// shows at every zoom level.
export function pointsOpacity(opacity, mode) {
  if (mode !== PLACES_HEATMAP) return opacity
  return [
    'interpolate',
    ['linear'],
    ['zoom'],
    HEATMAP_FADE_START,
    ['case', ['boolean', ['get', 'highlighted'], false], opacity, 0],
    HEATMAP_FADE_END,
    opacity,
  ]
}

// Whether a point can be hovered and clicked: in the heat map mode only once
// the points show, or if it is highlighted.
export function isPointInteractive(mode, zoom, highlighted) {
  return (
    mode !== PLACES_HEATMAP || highlighted || zoom >= HEATMAP_POINTS_MIN_ZOOM
  )
}
