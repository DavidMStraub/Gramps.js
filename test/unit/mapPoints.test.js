import {createExpression} from '@maplibre/maplibre-gl-style-spec'
import {describe, expect, it} from 'vitest'

import {
  POINT_HIGHLIGHT_EXTRA,
  POINT_RADIUS_MAX,
  POINT_RADIUS_MIN,
  pointRadius,
  pointSortKey,
} from '../../src/mapPoints.js'

function evaluate(expression, properties) {
  const {result, value} = createExpression(expression, 'layers[0]')
  if (result !== 'success') throw new Error(JSON.stringify(value))
  return value.evaluate({zoom: 5}, {type: 'Point', properties})
}

const radius = (weight, highlighted = false) =>
  evaluate(pointRadius, {weight, highlighted})
const sortKey = (weight, highlighted = false) =>
  evaluate(pointSortKey, {weight, highlighted})

describe('pointRadius', () => {
  it('is smallest for places with one event or none', () => {
    expect(radius(0)).toBe(POINT_RADIUS_MIN)
    expect(radius(1)).toBe(POINT_RADIUS_MIN)
    expect(evaluate(pointRadius, {})).toBe(POINT_RADIUS_MIN)
  })

  it('grows by the same step for each factor of ten', () => {
    expect(radius(100) - radius(10)).toBeCloseTo(radius(10) - radius(1))
    expect(radius(10)).toBeGreaterThan(radius(1))
  })

  it('stops growing at the maximum', () => {
    expect(radius(1000)).toBeCloseTo(POINT_RADIUS_MAX)
    expect(radius(50000)).toBe(POINT_RADIUS_MAX)
  })

  it('is larger for the highlighted place', () => {
    expect(radius(10, true)).toBeCloseTo(radius(10) + POINT_HIGHLIGHT_EXTRA)
  })
})

describe('pointSortKey', () => {
  it('puts small points above large ones', () => {
    expect(sortKey(1)).toBeGreaterThan(sortKey(100))
  })

  it('puts the highlighted place above all', () => {
    expect(sortKey(1000, true)).toBeGreaterThan(sortKey(0))
  })
})
