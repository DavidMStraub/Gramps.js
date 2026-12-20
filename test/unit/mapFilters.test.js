import {describe, it, expect} from 'vitest'

import {
  countEventTypes,
  countPlaceEvents,
  eventMatches,
  eventTypeKey,
  filterPlaces,
  yearRange,
} from '../../src/mapFilters.js'

// A Gramps date object for 1 January of the given year.
const date = year => ({
  calendar: 0,
  modifier: 0,
  quality: 0,
  dateval: [1, 1, year, false],
  sortval: 1,
  text: '',
})

describe('eventTypeKey', () => {
  it('accepts strings and type objects', () => {
    expect(eventTypeKey('Birth')).to.equal('Birth')
    expect(eventTypeKey({string: 'Birth'})).to.equal('Birth')
    expect(eventTypeKey(undefined)).to.equal('')
  })

  it('names standard types given by their numeric value', () => {
    expect(eventTypeKey({string: '', value: 12})).to.equal('Birth')
    expect(eventTypeKey({value: 0})).to.equal('Custom')
  })
})

describe('yearRange', () => {
  it('spans the year in both directions while enabled', () => {
    expect(yearRange(1900, 25, true)).to.deep.equal({min: 1875, max: 1925})
  })

  it('is null while disabled or without a year', () => {
    expect(yearRange(1900, 25, false)).to.equal(null)
    expect(yearRange(-1, 25, true)).to.equal(null)
  })
})

describe('eventMatches', () => {
  const event = {type: 'Birth', date: date(1900)}

  it('matches without filters', () => {
    expect(eventMatches(event, {years: null, eventTypes: new Set()})).to.equal(
      true
    )
  })

  it('checks years and type together', () => {
    const years = {min: 1890, max: 1910}
    expect(
      eventMatches(event, {years, eventTypes: new Set(['Birth'])})
    ).to.equal(true)
    expect(
      eventMatches(event, {years, eventTypes: new Set(['Death'])})
    ).to.equal(false)
    expect(
      eventMatches(event, {
        years: {min: 1950, max: 1960},
        eventTypes: new Set(),
      })
    ).to.equal(false)
  })
})

describe('filterPlaces', () => {
  const places = [{handle: 'P2'}, {handle: 'P1'}, {handle: 'P3'}]
  const birth = {handle: 'E1', type: 'Birth', date: date(1900)}
  const eventsByPlace = new Map([
    ['P1', [birth, birth, {handle: 'E2', type: 'Death', date: date(1900)}]],
    [
      'P2',
      [
        {handle: 'E3', type: 'Birth', date: date(1900)},
        {handle: 'E4', type: 'Marriage', date: date(1900)},
        {handle: 'E5', type: 'Birth', date: date(1830)},
      ],
    ],
  ])
  const years = {min: 1890, max: 1910}

  it('returns all places, including those without events, without filters', () => {
    const result = filterPlaces(places, eventsByPlace, {
      years: null,
      eventTypes: [],
    })
    expect(result.places).to.equal(places)
    expect(result.eventHandlesByPlace.size).to.equal(0)
  })

  it('groups unique matches by type in place order', () => {
    const result = filterPlaces(places, eventsByPlace, {
      years: null,
      eventTypes: ['Birth'],
    })
    expect(result.places.map(place => place.handle)).to.deep.equal(['P2', 'P1'])
    expect(result.eventHandlesByPlace).to.deep.equal(
      new Map([
        ['P2', new Set(['E3', 'E5'])],
        ['P1', new Set(['E1'])],
      ])
    )
  })

  it('groups matches by year across event types', () => {
    const result = filterPlaces(places, eventsByPlace, {years, eventTypes: []})
    expect(result.eventHandlesByPlace).to.deep.equal(
      new Map([
        ['P2', new Set(['E3', 'E4'])],
        ['P1', new Set(['E1', 'E2'])],
      ])
    )
  })

  it('uses the event handles alone and treats an empty set as restrictive', () => {
    const result = filterPlaces(places, eventsByPlace, {
      years: null,
      eventTypes: [],
      eventHandles: new Set(['E2']),
    })
    expect(result.places).to.deep.equal([{handle: 'P1'}])
    expect(result.eventHandlesByPlace).to.deep.equal(
      new Map([['P1', new Set(['E2'])]])
    )
    expect(
      filterPlaces(places, eventsByPlace, {
        years: null,
        eventTypes: [],
        eventHandles: new Set(),
      })
    ).to.deep.equal({places: [], eventHandlesByPlace: new Map()})
  })

  it('requires the handle, year and type to match the same event', () => {
    const result = filterPlaces(places, eventsByPlace, {
      years,
      eventTypes: ['Birth'],
      eventHandles: new Set(['E1', 'E4', 'E5']),
    })
    expect(result.places).to.deep.equal([{handle: 'P1'}])
    expect(result.eventHandlesByPlace).to.deep.equal(
      new Map([['P1', new Set(['E1'])]])
    )
  })
})

describe('countPlaceEvents', () => {
  const places = [{handle: 'P1'}, {handle: 'P2'}, {handle: 'P3'}]
  const eventsByPlace = new Map([
    ['P1', [{handle: 'E1'}, {handle: 'E2'}, {handle: 'E3'}]],
    ['P2', [{handle: 'E4'}]],
  ])

  it('counts all events of each place without filters', () => {
    const counts = countPlaceEvents(places, eventsByPlace, new Map())
    expect([...counts]).to.deep.equal([
      ['P1', 3],
      ['P2', 1],
      ['P3', 0],
    ])
  })

  it('counts only the matching events while a filter is on', () => {
    const result = filterPlaces(
      places,
      new Map([
        [
          'P1',
          [
            {handle: 'E1', type: 'Birth'},
            {handle: 'E2', type: 'Death'},
          ],
        ],
        ['P2', [{handle: 'E4', type: 'Death'}]],
      ]),
      {years: null, eventTypes: ['Birth']}
    )
    const counts = countPlaceEvents(
      result.places,
      eventsByPlace,
      result.eventHandlesByPlace
    )
    expect([...counts]).to.deep.equal([['P1', 1]])
  })
})

describe('countEventTypes', () => {
  it('counts types, most frequent first, then by name', () => {
    expect(
      countEventTypes([
        {type: 'Death'},
        {type: 'Birth'},
        {type: 'Birth'},
        {type: 'Census'},
        {type: ''},
      ])
    ).to.deep.equal([
      {type: 'Birth', count: 2},
      {type: 'Census', count: 1},
      {type: 'Death', count: 1},
    ])
  })
})
