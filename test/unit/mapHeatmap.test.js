import {describe, it, expect} from 'vitest'

import {
  HEATMAP_COLORS,
  HEATMAP_FADE_END,
  HEATMAP_FADE_START,
  HEATMAP_SCALE_MAX,
  HEATMAP_SCALE_MIN,
  HEAT_MIN,
  PLACES_HEATMAP,
  PLACES_POINTS,
  heatWeight,
  heatWeights,
  heatmapIntensity,
  heatmapPaint,
  heatmapRadius,
  heatmapScale,
  heatmapScaleLabel,
  heatmapScaleToSlider,
  heatmapSliderToScale,
  isPointInteractive,
  placesDisplayMode,
  pointsOpacity,
} from '../../src/mapHeatmap.js'

describe('placesDisplayMode', () => {
  it('keeps the heat map and falls back to points', () => {
    expect(placesDisplayMode('heatmap')).to.equal(PLACES_HEATMAP)
    expect(placesDisplayMode('points')).to.equal(PLACES_POINTS)
    expect(placesDisplayMode(undefined)).to.equal(PLACES_POINTS)
    expect(placesDisplayMode('dots')).to.equal(PLACES_POINTS)
  })
})

describe('heatWeight', () => {
  it('is 1 for the place with the most events', () => {
    expect(heatWeight(40, 40)).to.equal(1)
    expect(heatWeight(1, 1)).to.equal(1)
  })

  it('is 0 for a place without events', () => {
    expect(heatWeight(0, 40)).to.equal(0)
    expect(heatWeight(undefined, 40)).to.equal(0)
  })

  it('gives a single event the minimum heat', () => {
    expect(heatWeight(1, 400)).to.equal(HEAT_MIN)
  })

  it('grows logarithmically from the minimum to 1', () => {
    const half = HEAT_MIN + (1 - HEAT_MIN) / 2
    expect(heatWeight(20, 400)).to.be.closeTo(half, 1e-9)
  })
})

describe('heatWeights', () => {
  it('weighs the places relative to the heaviest one', () => {
    const weights = heatWeights([{weight: 4}, {weight: 0}, {}, {weight: 16}])
    expect(weights).to.deep.equal([HEAT_MIN + (1 - HEAT_MIN) / 2, 0, 0, 1])
  })

  it('handles no places', () => {
    expect(heatWeights([])).to.deep.equal([])
  })

  it('handles more places than a function takes arguments', () => {
    const places = Array.from({length: 200000}, (_, i) => ({weight: i % 50}))
    const weights = heatWeights(places)
    expect(weights).to.have.length(200000)
    expect(weights[0]).to.equal(0)
    expect(weights[49]).to.equal(1)
  })
})

describe('heatmapPaint', () => {
  const paint = heatmapPaint()

  it('reads the heat of each place', () => {
    expect(paint['heatmap-weight']).to.deep.equal([
      'coalesce',
      ['get', 'heat'],
      0,
    ])
  })

  it('grows the radius with the zoom level', () => {
    const [, , input, ...stops] = paint['heatmap-radius']
    expect(input).to.deep.equal(['zoom'])
    const radii = stops.filter((_, i) => i % 2 === 1)
    radii.slice(1).forEach((r, i) => expect(r).to.be.greaterThan(radii[i]))
  })

  it('fades out between the fade zoom levels', () => {
    expect(paint['heatmap-opacity'].slice(2)).to.deep.equal([
      ['zoom'],
      HEATMAP_FADE_START,
      0.85,
      HEATMAP_FADE_END,
      0,
    ])
  })

  it('colors from transparent to the hottest color by density', () => {
    const color = paint['heatmap-color']
    expect(color[2]).to.deep.equal(['heatmap-density'])
    expect(color.slice(3)).to.deep.equal(HEATMAP_COLORS.flat())
    expect(HEATMAP_COLORS[0][0]).to.equal(0)
    expect(HEATMAP_COLORS[0][1]).to.match(/, 0\)$/)
    expect(HEATMAP_COLORS.at(-1)[0]).to.equal(1)
  })
})

describe('pointsOpacity', () => {
  it('leaves the points as they are', () => {
    expect(pointsOpacity(0.9, PLACES_POINTS)).to.equal(0.9)
  })

  it('fades the points in with the zoom level in the heat map mode', () => {
    expect(pointsOpacity(0.9, PLACES_HEATMAP)).to.deep.equal([
      'interpolate',
      ['linear'],
      ['zoom'],
      HEATMAP_FADE_START,
      ['case', ['boolean', ['get', 'highlighted'], false], 0.9, 0],
      HEATMAP_FADE_END,
      0.9,
    ])
  })
})

describe('isPointInteractive', () => {
  it('always lets points be clicked', () => {
    expect(isPointInteractive(PLACES_POINTS, 3, false)).to.equal(true)
  })

  it('lets hidden points of the heat map mode not be clicked', () => {
    expect(isPointInteractive(PLACES_HEATMAP, 3, false)).to.equal(false)
    expect(isPointInteractive(PLACES_HEATMAP, 3, true)).to.equal(true)
    expect(
      isPointInteractive(PLACES_HEATMAP, HEATMAP_FADE_END, false)
    ).to.equal(true)
  })
})

describe('heatmapScale', () => {
  it('is 1 without a number', () => {
    expect(heatmapScale(undefined)).to.equal(1)
    expect(heatmapScale('2')).to.equal(1)
    expect(heatmapScale(NaN)).to.equal(1)
  })

  it('keeps the factor in the range of the sliders', () => {
    expect(heatmapScale(1.5)).to.equal(1.5)
    expect(heatmapScale(0.1)).to.equal(HEATMAP_SCALE_MIN)
    expect(heatmapScale(5)).to.equal(HEATMAP_SCALE_MAX)
  })
})

describe('heatmap radius and intensity', () => {
  const values = expression => expression.slice(3).filter((_, i) => i % 2)
  const zooms = expression => expression.slice(3).filter((_, i) => !(i % 2))

  it('multiplies the values at each zoom level by the factor', () => {
    const radius = values(heatmapRadius())
    expect(values(heatmapRadius(2))).to.deep.equal(radius.map(r => r * 2))
    const intensity = values(heatmapIntensity())
    expect(values(heatmapIntensity(0.5))).to.deep.equal(
      intensity.map(r => r * 0.5)
    )
    expect(zooms(heatmapRadius(2))).to.deep.equal(zooms(heatmapRadius()))
  })

  it('clamps the factor', () => {
    expect(heatmapRadius(10)).to.deep.equal(heatmapRadius(HEATMAP_SCALE_MAX))
  })

  it('applies the factors to the paint', () => {
    const paint = heatmapPaint({radiusScale: 1.5, intensityScale: 0.5})
    expect(paint['heatmap-radius']).to.deep.equal(heatmapRadius(1.5))
    expect(paint['heatmap-intensity']).to.deep.equal(heatmapIntensity(0.5))
  })
})

describe('heatmap sliders', () => {
  it('puts the default in the middle and halving and doubling at the ends', () => {
    expect(heatmapScaleToSlider(1)).to.equal(0)
    expect(heatmapScaleToSlider(0.5)).to.equal(-10)
    expect(heatmapScaleToSlider(2)).to.equal(10)
    expect(heatmapScaleToSlider(undefined)).to.equal(0)
  })

  it('turns slider positions into factors and back', () => {
    expect(heatmapSliderToScale(0)).to.equal(1)
    expect(heatmapSliderToScale(-10)).to.equal(0.5)
    expect(heatmapSliderToScale('10')).to.equal(2)
    expect(heatmapSliderToScale(5)).to.equal(1.41)
    for (let position = -10; position <= 10; position += 1) {
      expect(heatmapScaleToSlider(heatmapSliderToScale(position))).to.equal(
        position
      )
    }
  })

  it('labels the factor', () => {
    expect(heatmapScaleLabel(1)).to.equal('1×')
    expect(heatmapScaleLabel(1.41)).to.equal('1.4×')
    expect(heatmapScaleLabel(undefined)).to.equal('1×')
  })
})
