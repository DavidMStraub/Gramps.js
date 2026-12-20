import {describe, it, expect, beforeEach, vi} from 'vitest'

import {getMapLayerSettings, saveMapLayerSettings} from '../../src/api.js'
import {GrampsjsViewMap} from '../../src/views/GrampsjsViewMap.js'

const LAYER = {
  handle: 'M1',
  desc: 'Old town map',
  checksum: 'abc',
  mime: 'image/jpeg',
  attribute_list: [{type: 'map:bounds', value: '[[49.4, 8.6], [49.5, 8.8]]'}],
}

beforeEach(() => {
  localStorage.removeItem('grampsjs_map_layers')
})

describe('map layer settings', () => {
  it('round-trips the overlay opacity', () => {
    saveMapLayerSettings({
      style: 'ohm',
      hiddenOverlays: ['X'],
      overlayOpacity: {M1: 0.4},
      placesMode: 'heatmap',
      heatmapRadius: 1.5,
      heatmapIntensity: 0.7,
    })
    expect(getMapLayerSettings()).to.deep.equal({
      style: 'ohm',
      hiddenOverlays: ['X'],
      overlayOpacity: {M1: 0.4},
      placesMode: 'heatmap',
      heatmapRadius: 1.5,
      heatmapIntensity: 0.7,
    })
  })

  it('defaults the opacity map', () => {
    localStorage.setItem(
      'grampsjs_map_layers',
      JSON.stringify({unknown: {style: 'base', hiddenOverlays: []}})
    )
    expect(getMapLayerSettings()).to.deep.equal({
      style: 'base',
      hiddenOverlays: [],
      overlayOpacity: {},
    })
  })

  it('ignore malformed opacity map', () => {
    localStorage.setItem(
      'grampsjs_map_layers',
      JSON.stringify({
        unknown: {style: 'base', hiddenOverlays: [], overlayOpacity: 'no'},
      })
    )
    expect(getMapLayerSettings().overlayOpacity).to.deep.equal({})
  })
})

describe('map view places mode', () => {
  function viewWithSettings(settings) {
    localStorage.setItem(
      'grampsjs_map_layers',
      JSON.stringify({
        unknown: {style: 'base', hiddenOverlays: [], ...settings},
      })
    )
    return new GrampsjsViewMap()
  }

  it('shows points for settings saved before the heat map', () => {
    const view = viewWithSettings({})
    expect(view._placesMode).to.equal('points')
    expect(view._heatmapRadius).to.equal(1)
    expect(view._heatmapIntensity).to.equal(1)
  })

  it('ignores invalid stored settings', () => {
    const view = viewWithSettings({
      placesMode: 'dots',
      heatmapRadius: 'big',
      heatmapIntensity: 9,
    })
    expect(view._placesMode).to.equal('points')
    expect(view._heatmapRadius).to.equal(1)
    expect(view._heatmapIntensity).to.equal(2)
  })

  it('does not filter the places again for another mode', () => {
    const view = new GrampsjsViewMap()
    view._applyPlaceFilter = vi.fn()
    view._handlePlacesModeChange({detail: {mode: 'heatmap'}})
    expect(view._applyPlaceFilter.mock.calls).to.have.length(0)
  })

  it('starts with points, saves the heat map and restores it', () => {
    const view = new GrampsjsViewMap()
    expect(view._placesMode).to.equal('points')
    view._handlePlacesModeChange({detail: {mode: 'heatmap'}})
    expect(view._placesMode).to.equal('heatmap')
    expect(getMapLayerSettings().placesMode).to.equal('heatmap')
    expect(new GrampsjsViewMap()._placesMode).to.equal('heatmap')
  })

  it('saves the heat map settings once a slider is released', () => {
    const view = new GrampsjsViewMap()
    expect(view._heatmapRadius).to.equal(1)
    view._handleHeatmapSettings({detail: {radius: 1.8, final: false}})
    expect(view._heatmapRadius).to.equal(1.8)
    expect(getMapLayerSettings()).to.equal(null)
    view._handleHeatmapSettings({detail: {intensity: 0.6, final: true}})
    const restored = new GrampsjsViewMap()
    expect(restored._heatmapRadius).to.equal(1.8)
    expect(restored._heatmapIntensity).to.equal(0.6)
  })
})

describe('map view heat weights', () => {
  it('weighs each place by its matching events', () => {
    const view = new GrampsjsViewMap()
    view._dataPlaces = [{handle: 'P1', profile: {name: 'A', lat: 1, long: 2}}]
    view._eventsByPlace = new Map([['P1', [{handle: 'E1'}, {handle: 'E2'}]]])
    view._placesMode = 'heatmap'
    view._applyPlaceFilter()
    expect(view._placeWeights.get('P1')).to.equal(2)
  })
})

describe('map view overlay opacity', () => {
  function makeView() {
    const view = new GrampsjsViewMap()
    view.appState = {
      i18n: {lang: 'en', strings: {}},
      apiGet: vi.fn().mockResolvedValue({data: {}}),
      dbInfo: {},
    }
    view._dataLayers = [LAYER]
    view._bounds = {}
    view._isLayerVisible = () => true
    return view
  }

  it('starts fully opaque and lists the opacity for only tile overlays', () => {
    const view = makeView()
    const [overlay] = view._getOverlaysForLayerSwitcher()
    expect(overlay.handle).to.equal('M1')
    expect(overlay.opacity).to.equal(1)
    const external = view
      ._getOverlaysForLayerSwitcher()
      .filter(o => o.group === 'external')
    external.forEach(o => expect(o.opacity).to.equal(undefined))
  })

  it('saves changed opacity and restores it in a new view', () => {
    const view = makeView()
    view._handleOverlayOpacity({
      detail: {overlay: {handle: 'M1'}, opacity: 0.35, final: true},
    })
    expect(view._getOverlaysForLayerSwitcher()[0].opacity).to.equal(0.35)
    expect(getMapLayerSettings().overlayOpacity).to.deep.equal({M1: 0.35})

    const restored = makeView()
    expect(restored._overlayOpacity).to.deep.equal({M1: 0.35})
    expect(restored._getOverlaysForLayerSwitcher()[0].opacity).to.equal(0.35)
  })

  it('does not store opacity while the slider is dragged', () => {
    const view = makeView()
    view._handleOverlayOpacity({
      detail: {overlay: {handle: 'M1'}, opacity: 0.35, final: false},
    })
    expect(view._overlayOpacity).to.deep.equal({})
    expect(getMapLayerSettings()).to.equal(null)
  })
})
