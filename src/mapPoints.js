/*
The size of the place points on the map: it grows with the number of events at
the place that match the filters.
*/

// Radius in pixels of a place with this number of events. In between, the
// radius grows with the logarithm of the number, so a place with a thousand
// events doesn't cover the map and one with a single event still shows.
export const POINT_RADIUS_MIN = 6
export const POINT_RADIUS_MAX = 20
export const POINT_EVENTS_MAX = 1000

// The highlighted place is larger than the same place without highlight.
export const POINT_HIGHLIGHT_EXTRA = 5

// As a style expression, so the map computes the size where it draws the
// points, by their property `weight`.
export const pointRadius = [
  '+',
  [
    'interpolate',
    ['linear'],
    ['log10', ['max', 1, ['coalesce', ['get', 'weight'], 0]]],
    0,
    POINT_RADIUS_MIN,
    Math.log10(POINT_EVENTS_MAX),
    POINT_RADIUS_MAX,
  ],
  [
    'case',
    ['boolean', ['get', 'highlighted'], false],
    POINT_HIGHLIGHT_EXTRA,
    0,
  ],
]

// Higher keys are drawn on top: small points above large ones, so they can be
// seen and clicked, and the highlighted place above all.
export const pointSortKey = [
  'case',
  ['boolean', ['get', 'highlighted'], false],
  1,
  ['-', 0, ['coalesce', ['get', 'weight'], 0]],
]
