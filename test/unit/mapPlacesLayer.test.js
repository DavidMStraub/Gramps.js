import {describe, expect, it} from 'vitest'

import '../../src/components/GrampsjsMapPlacesLayer.js'
import {PLACES_HEATMAP, PLACES_POINTS} from '../../src/mapHeatmap.js'

const places = [
  {handle: 'a', name: 'Alpha', lat: 50, long: 8, weight: 1},
  {handle: 'b', name: 'Beta', lat: 51, long: 9, weight: 10},
]

function layer(mode) {
  const el = document.createElement('grampsjs-map-places-layer')
  el.places = places
  el.mode = mode
  return el
}

describe('GrampsjsMapPlacesLayer', () => {
  it('leaves out the heat of the places when showing points', () => {
    const {features} = layer(PLACES_POINTS)._buildGeoJSON()
    expect(features.map(f => f.properties.heat)).toEqual([undefined, undefined])
  })

  it('passes on the number of events when showing points', () => {
    const {features} = layer(PLACES_POINTS)._buildGeoJSON()
    expect(features.map(f => f.properties.weight)).toEqual([1, 10])
  })

  it('weighs the places by their events in the heat map', () => {
    const {features} = layer(PLACES_HEATMAP)._buildGeoJSON()
    expect(features.map(f => f.properties.heat)).toEqual([0.25, 1])
  })

  describe('visible point of a mouse event', () => {
    const hidden = {properties: {handle: 'a', highlighted: false}}
    const selected = {properties: {handle: 'b', highlighted: true}}

    function featureAt(mode, zoom, features) {
      const el = layer(mode)
      el._map = {getZoom: () => zoom}
      return el._interactiveFeature({features})
    }

    it('finds the highlighted place below a hidden point', () => {
      expect(featureAt(PLACES_HEATMAP, 5, [hidden, selected])).toBe(selected)
    })

    it('finds nothing where all points are hidden', () => {
      expect(featureAt(PLACES_HEATMAP, 5, [hidden])).toBe(null)
      expect(featureAt(PLACES_HEATMAP, 5, undefined)).toBe(null)
    })

    it('finds the top point where the points show', () => {
      expect(featureAt(PLACES_HEATMAP, 11, [hidden, selected])).toBe(hidden)
      expect(featureAt(PLACES_POINTS, 5, [hidden, selected])).toBe(hidden)
    })
  })
})
