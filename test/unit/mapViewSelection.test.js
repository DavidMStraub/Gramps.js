import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest'
import {render} from 'lit'

import {GrampsjsViewMap} from '../../src/views/GrampsjsViewMap.js'
import {WIKIDATA_LAYER_HANDLE} from '../../src/components/GrampsjsMapWikidataLayer.js'

const PLACES = [
  {handle: 'P1', profile: {name: 'Heidelberg', lat: 49.4, long: 8.7}},
  {handle: 'P2', profile: {name: 'Berlin', lat: 52.5, long: 13.4}},
  {handle: 'P3', profile: {name: 'Nowhere', lat: null, long: null}},
]

const PERSON = {
  handle: 'I1',
  gramps_id: 'I0001',
  profile: {name_given: 'Anna', name_surname: 'Muster'},
}

const PERSON_DATA = {
  ...PERSON,
  event_ref_list: [{ref: 'E1'}],
  extended: {events: [{handle: 'E1', place: 'P1'}]},
}

// A Gramps date object for 1 January of the given year.
const date = year => ({
  calendar: 0,
  modifier: 0,
  quality: 0,
  dateval: [1, 1, year, false],
  sortval: 1,
  text: '',
})

const EVENTS = [
  {handle: 'E1', place: 'P1', type: 'Birth', date: date(1900)},
  {handle: 'E2', place: 'P2', type: 'Marriage', date: date(1900)},
  {handle: 'E3', place: 'P2', type: 'Birth', date: date(1830)},
  {handle: 'E4', place: 'P3', type: 'Birth', date: date(1830)},
  {handle: 'E5', place: 'P2', type: 'Birth', date: date(1900)},
]
const visiblePlaces = view => view._placesForMap.map(place => place.handle)
const routeEvents = view => view._personRouteEvents.map(event => event.handle)

function seedEvents(view, events) {
  view._dataEvents = events
  view._eventsByPlace = new Map()
  for (const event of events) {
    const group = view._eventsByPlace.get(event.place) ?? []
    group.push(event)
    view._eventsByPlace.set(event.place, group)
  }
}

const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0))

function deferred() {
  let resolvePromise
  const promise = new Promise(resolve => {
    resolvePromise = resolve
  })
  return {promise, resolve: resolvePromise}
}

// Keep the view detached and use stubs for the search box and map.
function makeView() {
  const view = new GrampsjsViewMap()
  const map = {
    flyTo: vi.fn(),
    fitBounds: vi.fn(),
    jumpTo: vi.fn(),
    _map: {resize: vi.fn()},
  }
  const searchbox = {
    showDetails: vi.fn(),
    focus: vi.fn(),
    clear: vi.fn(() => view._handleSearchClear()),
  }
  Object.defineProperty(view, '_mapEl', {value: map})
  Object.defineProperty(view, '_searchbox', {value: searchbox})
  view.appState = {
    i18n: {lang: 'en', strings: {}},
    apiGet: vi.fn().mockResolvedValue({data: {}}),
    dbInfo: {},
  }
  view._dataPlaces = PLACES
  view._filteredPlaces = PLACES
  seedEvents(view, EVENTS)
  return {view, map, searchbox}
}

async function selectLoadedPerson(view, personData = PERSON_DATA) {
  view.appState.apiGet.mockImplementation(async url => {
    if (url.startsWith('/api/events/?handles=')) {
      const eventHandles = new URL(url, 'http://localhost').searchParams
        .get('handles')
        .split(',')
      return {data: EVENTS.filter(event => eventHandles.includes(event.handle))}
    }
    return {data: personData}
  })
  view._handlePersonSelected(PERSON)
  await flushPromises()
}

beforeEach(() => {
  localStorage.removeItem('grampsjs_map_viewport')
  localStorage.removeItem('grampsjs_map_layers')
})

describe('map view: places', () => {
  it('selects a place from the search, highlights it and flies there', () => {
    const {view, map, searchbox} = makeView()
    view._handlePlaceSelected(PLACES[0])
    expect(view._selection).to.deep.equal({
      type: 'place',
      handle: 'P1',
      name: 'Heidelberg',
    })
    expect(view._highlightedHandles).to.deep.equal(['P1'])
    expect(view._valueSearch).to.equal('Heidelberg')
    expect(searchbox.showDetails).toHaveBeenCalled()
    expect(map.flyTo).toHaveBeenCalledWith(49.4, 8.7)
  })

  it('selects a clicked marker without flying', () => {
    const {view, map} = makeView()
    view._handleMapMarkerClicked({detail: {handle: 'P2'}})
    expect(view._selection).to.deep.equal({
      type: 'place',
      handle: 'P2',
      name: 'Berlin',
    })
    expect(map.flyTo).not.toHaveBeenCalled()
  })

  it('shows a selected place that the time filter hides', () => {
    const {view} = makeView()
    view._filteredPlaces = [PLACES[1]]
    view._handlePlaceSelected(PLACES[0])
    expect(view._placesForMap.map(p => p.handle)).to.have.members(['P1', 'P2'])
  })

  it('selects a place opened from another page', async () => {
    const {view} = makeView()
    view._handleExternalPlaceSelected({detail: PLACES[1]})
    await vi.waitFor(() =>
      expect(view._selection).to.deep.equal({
        type: 'place',
        handle: 'P2',
        name: 'Berlin',
      })
    )
  })
})

describe('map view: place map files', () => {
  const KML_MEDIA = {handle: 'M1', mime: 'application/vnd.google-earth.kml+xml'}
  const IMAGE_MEDIA = {handle: 'M2', mime: 'image/jpeg'}
  const GEOJSON = {
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [8, 49],
          [9, 49],
          [9, 50],
          [8, 49],
        ],
      ],
    },
    properties: {},
  }
  const KML = `<?xml version="1.0"?>
    <kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark>
      <name>Parish</name>
      <LineString><coordinates>8,49 9,50</coordinates></LineString>
    </Placemark></Document></kml>`

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function stubPlace(view, media) {
    view.appState.apiGet.mockResolvedValue({data: {extended: {media}}})
  }

  function stubFiles(files) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async url => {
        const handle = Object.keys(files).find(h => url.includes(`/${h}/`))
        return handle
          ? {ok: true, text: async () => files[handle]}
          : {ok: false, text: async () => ''}
      })
    )
  }

  it('draws the KML files of the selected place', async () => {
    const {view, map} = makeView()
    stubPlace(view, [KML_MEDIA, IMAGE_MEDIA, KML_MEDIA])
    stubFiles({M1: KML})
    view._handlePlaceSelected(PLACES[0])
    await vi.waitFor(() => expect(view._placeVectors.layers[0]?.data).to.be.ok)
    expect(view._placeVectors.layers.map(l => l.handle)).to.deep.equal(['M1'])
    expect(
      view._placeVectors.layers[0].data.features[0].properties.name
    ).to.equal('Parish')
    // A place with coordinates is flown to; its files don't move the map.
    expect(map.flyTo).toHaveBeenCalledWith(49.4, 8.7)
    expect(map.fitBounds).not.toHaveBeenCalled()
  })

  it('selects a place without coordinates and fits its files', async () => {
    const {view, map} = makeView()
    const geojson = {handle: 'M3', mime: 'application/json', path: 'p.geojson'}
    stubPlace(view, [geojson])
    stubFiles({M3: JSON.stringify(GEOJSON)})
    view._handlePlaceSelected(PLACES[2])
    await vi.waitFor(() => expect(map.fitBounds).toHaveBeenCalled())
    expect(map.fitBounds).toHaveBeenCalledWith([
      [8, 49],
      [9, 50],
    ])
    expect(map.flyTo).not.toHaveBeenCalled()
    expect(view._selection).to.deep.equal({
      type: 'place',
      handle: 'P3',
      name: 'Nowhere',
    })
  })

  it('drops the files when the selection changes', async () => {
    const {view} = makeView()
    stubPlace(view, [KML_MEDIA])
    stubFiles({M1: KML})
    view._handlePlaceSelected(PLACES[0])
    await vi.waitFor(() => expect(view._placeVectors.layers[0]?.data).to.be.ok)
    view._handleSearchClear()
    expect(view._placeVectors.layers).to.deep.equal([])
  })

  it('ignores files that arrive after another selection', async () => {
    const {view} = makeView()
    const request = deferred()
    view.appState.apiGet.mockReturnValueOnce(request.promise)
    stubFiles({M1: KML})
    view._handlePlaceSelected(PLACES[0])
    view._handlePlaceSelected(PLACES[1])
    request.resolve({data: {extended: {media: [KML_MEDIA]}}})
    await flushPromises()
    expect(view._selection.handle).to.equal('P2')
    expect(view._placeVectors.layers).to.deep.equal([])
  })

  it('lists the files in the layer switcher while loading', async () => {
    const {view} = makeView()
    stubPlace(view, [{...KML_MEDIA, desc: 'Parish boundary'}])
    const download = deferred()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => download.promise)
    )
    view._handlePlaceSelected(PLACES[0])
    await vi.waitFor(() =>
      expect(view._placeVectors.layers[0]?.loading).to.equal(true)
    )
    const ownOverlays = () =>
      view._getOverlaysForLayerSwitcher().filter(o => o.group === 'own')
    expect(ownOverlays()).to.deep.equal([
      {
        handle: 'M1',
        desc: 'Parish boundary',
        visible: true,
        group: 'own',
        thumbnail: {handle: 'M1', checksum: undefined, mime: KML_MEDIA.mime},
        status: 'Loading...',
      },
    ])
    download.resolve({ok: true, text: async () => KML})
    await vi.waitFor(() => expect(view._placeVectors.layers[0].data).to.be.ok)
    expect(ownOverlays()[0].status).to.equal('')
  })

  it('downloads a hidden file only once it is switched on', async () => {
    const {view} = makeView()
    view._hiddenOverlaysHandles = ['M1']
    stubPlace(view, [KML_MEDIA])
    stubFiles({M1: KML})
    view._handlePlaceSelected(PLACES[0])
    await vi.waitFor(() => expect(view._placeVectors.layers).to.have.length(1))
    await flushPromises()
    expect(fetch).not.toHaveBeenCalled()
    expect(view._getOverlaysForLayerSwitcher()[0].visible).to.equal(false)

    view._handleOverlayToggle({
      detail: {overlay: {handle: 'M1'}, visible: true},
    })
    await vi.waitFor(() => expect(view._placeVectors.layers[0].data).to.be.ok)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(view._hiddenOverlaysHandles).to.deep.equal([])
  })

  it('remembers a hidden file', () => {
    const {view} = makeView()
    view._handleOverlayToggle({
      detail: {overlay: {handle: 'M1'}, visible: false},
    })
    expect(new GrampsjsViewMap()._hiddenOverlaysHandles).to.include('M1')
  })

  it('does not fit a place without coordinates to hidden files', async () => {
    const {view, map} = makeView()
    view._hiddenOverlaysHandles = ['M1']
    stubPlace(view, [KML_MEDIA])
    stubFiles({M1: KML})
    view._handlePlaceSelected(PLACES[2])
    await vi.waitFor(() => expect(view._placeVectors.layers).to.have.length(1))
    await flushPromises()
    expect(map.fitBounds).not.toHaveBeenCalled()
  })

  it('closes the selection when the place no longer exists', async () => {
    const {view, searchbox} = makeView()
    view.appState.apiGet.mockResolvedValue({
      error: 'Not found',
      errorDetail: {status: 404},
    })
    view._handlePlaceSelected(PLACES[0])
    await flushPromises()
    expect(searchbox.clear).toHaveBeenCalled()
    expect(view._selection).to.equal(null)
  })

  it('keeps the selection when the place fails to load', async () => {
    const {view, searchbox} = makeView()
    view.appState.apiGet.mockResolvedValue({
      error: 'Network error',
      errorDetail: {},
    })
    view._handlePlaceSelected(PLACES[0])
    await flushPromises()
    expect(searchbox.clear).not.toHaveBeenCalled()
    expect(view._selection.handle).to.equal('P1')
  })

  it('fits a place without coordinates to a file switched on', async () => {
    const {view, map} = makeView()
    view._hiddenOverlaysHandles = ['M1']
    stubPlace(view, [KML_MEDIA])
    stubFiles({M1: KML})
    view._handlePlaceSelected(PLACES[2])
    await vi.waitFor(() => expect(view._placeVectors.layers).to.have.length(1))
    view._handleOverlayToggle({
      detail: {overlay: {handle: 'M1'}, visible: true},
    })
    await vi.waitFor(() => expect(map.fitBounds).toHaveBeenCalled())
    expect(map.fitBounds).toHaveBeenCalledWith([
      [8, 49],
      [9, 50],
    ])
  })

  it('labels a file without description by its Gramps ID', async () => {
    const {view} = makeView()
    stubPlace(view, [{...KML_MEDIA, desc: '', gramps_id: 'O0001'}])
    stubFiles({M1: KML})
    view._handlePlaceSelected(PLACES[0])
    await vi.waitFor(() => expect(view._placeVectors.layers).to.have.length(1))
    expect(view._getOverlaysForLayerSwitcher()[0].desc).to.equal('O0001')
  })
})

describe('map view: persons', () => {
  function withFamilyEvents(person, ...handles) {
    return {
      ...person,
      extended: {
        ...person.extended,
        families: [{event_ref_list: handles.map(ref => ({ref}))}],
      },
    }
  }

  it('selects a person immediately and derives the route from the shared event data', async () => {
    const {view, map} = makeView()
    const request = deferred()
    view.appState.apiGet.mockReturnValue(request.promise)
    view._handlePersonSelected(PERSON)
    expect(view._selection.type).to.equal('person')
    expect(view._personFilter.eventHandles).to.equal(null)
    expect(view._valueSearch).to.equal('Anna Muster')

    request.resolve({data: PERSON_DATA})
    await flushPromises()
    expect(view._personFilter.mode).to.equal('self')
    expect(routeEvents(view)).to.deep.equal(['E1'])
    expect(visiblePlaces(view)).to.deep.equal(['P1'])
    expect(map.flyTo).toHaveBeenCalledWith(49.4, 8.7)
  })

  it('combines the person scope, year and type for both the markers and individual route', async () => {
    const {view} = makeView()
    await selectLoadedPerson(
      view,
      withFamilyEvents(PERSON_DATA, 'E1', 'E2', 'E3')
    )
    expect(routeEvents(view)).to.deep.equal(['E1', 'E2', 'E3'])
    expect(view.appState.apiGet).toHaveBeenCalledWith(
      '/api/events/?handles=E2,E3&profile=self&locale=en'
    )

    setTimeFilter(view, 1900, 1)
    view._handleFilterChange({detail: {eventTypes: ['Birth']}})
    expect(view._timeSliderEnabled).to.equal(true)
    expect(routeEvents(view)).to.deep.equal(['E1'])
    expect(visiblePlaces(view)).to.deep.equal(['P1'])
    expect(view.appState.apiGet).toHaveBeenCalledTimes(2)
  })

  it('highlights a hovered place and clears that highlight on a new selection', async () => {
    const {view} = makeView()
    await selectLoadedPerson(view)
    view._handlePlaceActive({detail: {handle: 'P1'}})
    expect(view._highlightedHandles).to.deep.equal(['P1'])
    view._handlePlaceActive({detail: {}})
    expect(view._highlightedHandles).to.deep.equal([])

    view._handlePlaceActive({detail: {handle: 'P1'}})
    view._handlePlaceSelected(PLACES[1])
    expect(view._hoveredPlace).to.equal('')
    expect(view._highlightedHandles).to.deep.equal(['P2'])
  })

  it('keeps individual route events if family events fail to load', async () => {
    const {view} = makeView()
    view.appState.apiGet
      .mockResolvedValueOnce({data: withFamilyEvents(PERSON_DATA, 'E2')})
      .mockResolvedValueOnce({error: 'Network error'})
    view._handlePersonSelected(PERSON)
    await flushPromises()
    expect(routeEvents(view)).to.deep.equal(['E1'])
    expect(visiblePlaces(view)).to.deep.equal(['P1'])
  })

  it.each(['person', 'family'])(
    'ignores a pending %s lookup after selecting a place',
    async stage => {
      const {view, map} = makeView()
      const request = deferred()
      if (stage === 'family') {
        view.appState.apiGet.mockResolvedValueOnce({
          data: withFamilyEvents(PERSON_DATA, 'E2'),
        })
      }
      view.appState.apiGet.mockReturnValueOnce(request.promise)
      view._handlePersonSelected(PERSON)
      await flushPromises()
      view._handlePlaceSelected(PLACES[1])
      request.resolve({data: stage === 'person' ? PERSON_DATA : [EVENTS[1]]})
      await flushPromises()
      expect(view._personFilter).to.equal(null)
      expect(view._selection.handle).to.equal('P2')
      expect(routeEvents(view)).to.deep.equal([])
      expect(map.flyTo).toHaveBeenCalledTimes(1)
      expect(map.flyTo).toHaveBeenCalledWith(52.5, 13.4)
    }
  )

  it('selects a person opened from another page', async () => {
    const {view} = makeView()
    view.appState.apiGet.mockResolvedValue({data: PERSON_DATA})
    view._handleExternalPersonSelected({detail: {person: PERSON}})
    await vi.waitFor(() => expect(routeEvents(view)).to.deep.equal(['E1']))
    expect(view._personFilter.mode).to.equal('self')
  })
})

describe('map view: ancestors', () => {
  const marriage = {event_ref_list: [{ref: 'E2'}]}
  const branch = [
    PERSON_DATA,
    {
      handle: 'I2',
      event_ref_list: [{ref: 'E3'}],
      extended: {families: [marriage]},
    },
    {
      handle: 'I3',
      event_ref_list: [{ref: 'E4'}],
      extended: {families: [marriage]},
    },
  ]

  async function makeAncestorView() {
    const result = makeView()
    await selectLoadedPerson(result.view)
    result.view.appState.apiGet.mockClear()
    result.view.appState.apiGet.mockResolvedValue({data: branch})
    return result
  }

  it('switches from the person route to one point per branch place', async () => {
    const {view, map} = await makeAncestorView()
    expect(visiblePlaces(view)).to.deep.equal(['P1'])
    expect(routeEvents(view)).to.deep.equal(['E1'])

    const request = deferred()
    view.appState.apiGet.mockReturnValueOnce(request.promise)
    view._handleShowAncestors()
    expect(view._personFilter.mode).to.equal('ancestors')
    expect(view._personFilter.eventHandles).to.equal(null)
    expect(visiblePlaces(view)).to.deep.equal([])
    expect(routeEvents(view)).to.deep.equal([])

    expect(view.appState.apiGet).toHaveBeenCalledTimes(1)
    const [url] = view.appState.apiGet.mock.calls[0]
    const params = new URL(url, 'http://localhost').searchParams
    expect(url).toMatch(/^\/api\/people\/\?/)
    expect(JSON.parse(params.get('rules'))).to.deep.equal({
      rules: [
        {name: 'IsLessThanNthGenerationAncestorOf', values: ['I0001', 100]},
      ],
    })
    expect(params.get('extend')).to.equal('family_list')
    expect(params.get('keys')).to.equal('handle,event_ref_list,extended')

    request.resolve({data: branch})
    await flushPromises()
    expect(visiblePlaces(view)).to.deep.equal(['P1', 'P2'])
    expect(view._eventHandlesByPlace.get('P2')).to.deep.equal(
      new Set(['E2', 'E3'])
    )
    expect(map.fitBounds).toHaveBeenCalledWith([
      [8.7, 49.4],
      [13.4, 52.5],
    ])
  })

  it('keeps opening ordinary place details when an explicit place is excluded by the branch', async () => {
    const {view} = await makeAncestorView()
    view._handleShowAncestors()
    await flushPromises()
    view._handleMapMarkerClicked({detail: {handle: 'P2'}})
    const selection = view._selection
    expect(selection.handle).to.equal('P2')

    setTimeFilter(view, 1900, 1)
    expect(view._timeSliderEnabled).to.equal(true)
    const panel = document.createElement('div')
    render(view._renderPlaceDetails(), panel)
    expect(
      panel.querySelector('grampsjs-place-box').eventHandles
    ).to.deep.equal(new Set(['E2']))

    view._handleFilterChange({detail: {eventTypes: ['Birth']}})
    expect(handles(view)).to.deep.equal(['P1'])
    expect(visiblePlaces(view)).to.have.members(['P1', 'P2'])
    expect(view._eventHandlesByPlace.get('P1')).to.deep.equal(new Set(['E1']))
    render(view._renderPlaceDetails(), panel)
    expect(panel.querySelector('grampsjs-place-box').eventHandles).to.equal(
      null
    )

    const value = view._valueSearch
    view._handleFilterChange({detail: {clearPersonFilter: true}})
    expect(view._personFilter).to.equal(null)
    expect(view._selection).to.equal(selection)
    expect(view._valueSearch).to.equal(value)
    expect(view._timeFilter).to.equal(true)
    expect(view._eventTypes).to.deep.equal(['Birth'])
    expect(handles(view)).to.include('P2')
  })

  it('uses a fresh place panel when another branch marker is opened', async () => {
    const {view} = await makeAncestorView()
    view._handleShowAncestors()
    await flushPromises()
    const panel = document.createElement('div')

    view._handleMapMarkerClicked({detail: {handle: 'P1'}})
    render(view._renderPlaceDetails(), panel)
    const first = panel.querySelector('grampsjs-place-box')
    expect(first.handle).to.equal('P1')

    view._handleMapMarkerClicked({detail: {handle: 'P2'}})
    render(view._renderPlaceDetails(), panel)
    const second = panel.querySelector('grampsjs-place-box')
    expect(second).not.to.equal(first)
    expect(second.handle).to.equal('P2')
    expect(second.eventHandles).to.deep.equal(new Set(['E2', 'E3']))
  })

  it('ignores a response for a previous start person', async () => {
    const {view} = await makeAncestorView()
    const first = deferred()
    view.appState.apiGet.mockReturnValueOnce(first.promise)
    view._handleShowAncestors()

    const nextPerson = {
      handle: 'I2',
      gramps_id: 'I0002',
      profile: {name: 'Sam'},
    }
    view.appState.apiGet.mockResolvedValueOnce({
      data: {...nextPerson, extended: {events: [EVENTS[2]]}},
    })
    view._handlePersonSelected(nextPerson)
    await flushPromises()
    expect(visiblePlaces(view)).to.deep.equal(['P2'])

    first.resolve({data: branch})
    await flushPromises()
    expect(view._personFilter.mode).to.equal('self')
    expect(visiblePlaces(view)).to.deep.equal(['P2'])
  })

  it.each(['chip', 'search'])(
    'ignores a response after clearing via the %s',
    async clear => {
      const {view} = await makeAncestorView()
      const request = deferred()
      view.appState.apiGet.mockReturnValueOnce(request.promise)
      view._handleShowAncestors()
      if (clear === 'chip') {
        view._handleFilterChange({detail: {clearPersonFilter: true}})
      } else {
        view._handleSearchClear()
      }
      request.resolve({data: branch})
      await flushPromises()
      expect(view._personFilter).to.equal(null)
      expect(view._eventHandlesByPlace.size).to.equal(0)
      if (clear === 'search') {
        expect(view._selection).to.equal(null)
        expect(view._valueSearch).to.equal('')
      }
    }
  )

  it('reports the active lookup error through the standard error event', async () => {
    const {view} = await makeAncestorView()
    const onError = vi.fn()
    view.addEventListener('grampsjs:error', onError)
    view.appState.apiGet.mockResolvedValueOnce({error: 'Network error'})
    view._handleShowAncestors()
    await flushPromises()
    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError.mock.calls[0][0].detail.message).to.equal('Network error')
  })

  it('refreshes branch membership along with the map data after the tree changes', async () => {
    const {view} = await makeAncestorView()
    view._handleShowAncestors()
    await flushPromises()
    expect(visiblePlaces(view)).to.deep.equal(['P1', 'P2'])
    view.appState.apiGet.mockImplementation(async url => {
      if (url.startsWith('/api/people/?')) return {data: [branch[0]]}
      if (url.startsWith('/api/events/?')) return {data: EVENTS}
      if (url === '/api/places/coordinates/') {
        return {
          data: PLACES.map(({handle, profile}) => ({handle, ...profile})),
        }
      }
      return {data: []}
    })

    view.handleUpdateStaleData()
    await flushPromises()
    expect(visiblePlaces(view)).to.deep.equal(['P1'])
  })
})

describe('map view: other selections', () => {
  it('clears the selection for a Nominatim result and flies there', () => {
    const {view, map} = makeView()
    view._handlePlaceSelected(PLACES[0])
    view._handleExternalSelected({lat: '50.1', long: '9.2', name: 'Town'})
    expect(view._selection).to.equal(null)
    expect(view._valueSearch).to.equal('Town')
    expect(map.flyTo).toHaveBeenLastCalledWith(50.1, 9.2)
  })

  it('selects a Wikidata building and replaces it with a place', () => {
    const {view, searchbox} = makeView()
    view._handleWikidataClicked({detail: {qid: 'Q1', label: 'Old house'}})
    expect(view._selection).to.deep.equal({
      type: 'wikidata',
      qid: 'Q1',
      label: 'Old house',
      lat: null,
      long: null,
    })
    expect(view._highlightedHandles).to.deep.equal([])
    expect(searchbox.showDetails).toHaveBeenCalled()
    view._handlePlaceSelected(PLACES[0])
    expect(view._selection.type).to.equal('place')
  })

  it('selects the place created for or linked to a building', () => {
    const {view, map} = makeView()
    view._handleWikidataClicked({detail: {qid: 'Q1', label: 'Old house'}})
    view._handleWikidataPlaceSelected({
      detail: {handle: 'P1', name: 'Old house'},
    })
    expect(view._selection).to.deep.equal({
      type: 'place',
      handle: 'P1',
      name: 'Heidelberg',
    })
    expect(map.flyTo).not.toHaveBeenCalled()
    view._handleWikidataPlaceSelected({detail: {handle: 'NEW', name: 'Mill'}})
    expect(view._selection).to.deep.equal({
      type: 'place',
      handle: 'NEW',
      name: 'Mill',
    })
  })

  it('finds the place at a selected building', () => {
    const {view} = makeView()
    view._wikidata.buildings = [
      {qid: 'Q1', label: 'Old house', lat: 49.4, long: 8.7},
      {qid: 'Q2', label: 'New house', lat: 49.5, long: 8.7},
    ]
    view._handleWikidataClicked({detail: {qid: 'Q1', label: 'Old house'}})
    expect(view._placeAtBuilding(view._selection)).to.equal('P1')
    view._handleWikidataClicked({detail: {qid: 'Q2', label: 'New house'}})
    expect(view._placeAtBuilding(view._selection)).to.equal('')
    view._handleWikidataClicked({detail: {qid: 'Q3', label: 'Not loaded'}})
    expect(view._placeAtBuilding(view._selection)).to.equal('')
  })

  it('closes a selected building when its layer is switched off', () => {
    const {view, searchbox} = makeView()
    view._handleWikidataClicked({detail: {qid: 'Q1', label: 'Old house'}})
    view._handleOverlayToggle({
      detail: {overlay: {handle: WIKIDATA_LAYER_HANDLE}, visible: false},
    })
    expect(searchbox.clear).toHaveBeenCalled()
    expect(view._selection).to.equal(null)
  })

  it('clears everything when the search is cleared', async () => {
    const {view} = makeView()
    await selectLoadedPerson(view)
    view._handlePlaceActive({detail: {handle: 'P1'}})
    view._handleSearchClear()
    expect(view._selection).to.equal(null)
    expect(view._highlightedHandles).to.deep.equal([])
    expect(view._valueSearch).to.equal('')
  })
})

describe('map view: loading places', () => {
  it('centres a first visit on the places', async () => {
    const {view, map} = makeView()
    view._getPlaces = vi.fn().mockResolvedValue({data: PLACES})
    await view._fetchPlaces()
    expect(map.jumpTo).toHaveBeenCalledWith(
      expect.any(Number),
      expect.any(Number),
      6
    )
  })

  it('does not move the map when a place is selected', async () => {
    const {view, map} = makeView()
    view._handlePlaceSelected(PLACES[0])
    view._getPlaces = vi.fn().mockResolvedValue({data: PLACES})
    await view._fetchPlaces()
    expect(map.jumpTo).not.toHaveBeenCalled()
  })

  it('fits a selected person only once as the initial event and place data arrive', async () => {
    const {view, map} = makeView()
    view._dataPlaces = []
    seedEvents(view, [])
    const places = deferred()
    const events = deferred()
    view._getPlaces = vi
      .fn()
      .mockReturnValueOnce(places.promise)
      .mockResolvedValue({data: PLACES})
    view.appState.apiGet.mockReturnValueOnce(events.promise)
    const loadEvents = view._fetchEvents()
    const loadPlaces = view._fetchPlaces()
    await selectLoadedPerson(view)
    expect(map.flyTo).not.toHaveBeenCalled()

    places.resolve({data: PLACES})
    await loadPlaces
    expect(map.flyTo).not.toHaveBeenCalled()
    events.resolve({data: EVENTS})
    await loadEvents
    expect(map.flyTo).toHaveBeenCalledWith(49.4, 8.7)
    expect(map.jumpTo).not.toHaveBeenCalled()

    await view._fetchPlaces()
    expect(map.flyTo).toHaveBeenCalledTimes(1)
  })
})

function withEvents(view) {
  // P1 has a birth in 1850 and a death in 1950, P2 a birth in 1950, P3 none.
  seedEvents(view, [
    {handle: 'E1', place: 'P1', type: 'Birth', date: date(1850)},
    {handle: 'E2', place: 'P1', type: 'Death', date: date(1950)},
    {handle: 'E3', place: 'P2', type: 'Birth', date: date(1950)},
  ])
}

// Sets the time filter as the filters panel and the slider do.
function setTimeFilter(view, year, span) {
  view._handleFilterChange({detail: {timeFilter: true, yearSpan: span}})
  view._handleTimeSliderChange({detail: {value: year}})
}

const handles = view => view._filteredPlaces.map(p => p.handle)

describe('map view: filters', () => {
  it('starts without filters, showing all places', () => {
    const {view} = makeView()
    withEvents(view)
    view._applyPlaceFilter()
    expect(view._timeFilter).to.equal(false)
    expect(handles(view)).to.deep.equal(['P1', 'P2', 'P3'])
  })

  it('filters places to the selected years', () => {
    const {view} = makeView()
    withEvents(view)
    setTimeFilter(view, 1860, 25)
    expect(handles(view)).to.deep.equal(['P1'])
  })

  it('shows all places again when the time filter is off, keeping the span', () => {
    const {view} = makeView()
    withEvents(view)
    setTimeFilter(view, 1860, 25)
    view._handleFilterChange({detail: {timeFilter: false}})
    expect(handles(view)).to.deep.equal(['P1', 'P2', 'P3'])
    expect(view._yearSpan).to.equal(25)
  })

  it('filters places by event type', () => {
    const {view} = makeView()
    withEvents(view)
    view._handleFilterChange({detail: {eventTypes: ['Death']}})
    expect(handles(view)).to.deep.equal(['P1'])
    view._handleFilterChange({detail: {eventTypes: []}})
    expect(handles(view)).to.deep.equal(['P1', 'P2', 'P3'])
  })

  it('combines the filters per event', () => {
    const {view} = makeView()
    withEvents(view)
    // P1 has a death, and an event around 1860, but no death around 1860.
    view._handleFilterChange({detail: {eventTypes: ['Death']}})
    setTimeFilter(view, 1860, 25)
    expect(handles(view)).to.deep.equal([])
  })

  it('opens only matching events in ordinary place details under the map filters', () => {
    const {view} = makeView()
    withEvents(view)
    setTimeFilter(view, 1950, 1)
    view._handleMapMarkerClicked({detail: {handle: 'P1'}})
    const panel = document.createElement('div')
    render(view._renderPlaceDetails(), panel)
    expect(
      panel.querySelector('grampsjs-place-box').eventHandles
    ).to.deep.equal(new Set(['E2']))

    view._handleFilterChange({
      detail: {timeFilter: false, eventTypes: ['Birth']},
    })
    render(view._renderPlaceDetails(), panel)
    expect(
      panel.querySelector('grampsjs-place-box').eventHandles
    ).to.deep.equal(new Set(['E1']))
  })

  it('lists the event types of the tree, most frequent first', async () => {
    const {view} = makeView()
    view.appState.apiGet.mockResolvedValue({
      data: [
        {handle: 'E1', place: 'P1', type: 'Death'},
        {handle: 'E2', place: 'P1', type: 'Birth'},
        {handle: 'E3', place: 'P2', type: 'Birth'},
        {handle: 'E4', place: '', type: 'Census'},
      ],
    })
    await view._fetchEvents()
    expect(view.appState.apiGet).toHaveBeenCalledWith(
      '/api/events/?keys=date,handle,place,type'
    )
    expect(view._availableEventTypes).to.deep.equal([
      {type: 'Birth', count: 2},
      {type: 'Death', count: 1},
    ])
  })
})

describe('map view: time slider', () => {
  it('is disabled without time filter on the base map', () => {
    const {view} = makeView()
    expect(view._timeSliderEnabled).to.equal(false)
  })

  it('is enabled while the time filter is on', () => {
    const {view} = makeView()
    setTimeFilter(view, 1860, 25)
    expect(view._timeSliderEnabled).to.equal(true)
  })

  it('is enabled on the historical map', () => {
    const {view} = makeView()
    view._handleLayerChange({detail: {style: 'ohm'}})
    expect(view._timeSliderEnabled).to.equal(true)
  })
})

describe('map view: layer settings', () => {
  it('starts with the base map and the building layer off', () => {
    const {view} = makeView()
    expect(view._mapStyle).to.equal('base')
    expect(view._wikidataVisible).to.equal(false)
  })

  it('remembers the building layer and the map style', () => {
    const {view} = makeView()
    view._handleOverlayToggle({
      detail: {overlay: {handle: WIKIDATA_LAYER_HANDLE}, visible: true},
    })
    view._handleLayerChange({detail: {style: 'ohm'}})

    const {view: reloaded} = makeView()
    expect(reloaded._wikidataVisible).to.equal(true)
    expect(reloaded._mapStyle).to.equal('ohm')
  })

  it('remembers a hidden map overlay', () => {
    const {view} = makeView()
    view._handleOverlayToggle({
      detail: {overlay: {handle: 'M1'}, visible: false},
    })
    const {view: reloaded} = makeView()
    expect(reloaded._hiddenOverlaysHandles).to.include('M1')
  })
})

describe('map view: building status', () => {
  const bounds = {
    getWest: () => 8,
    getSouth: () => 49,
    getEast: () => 9,
    getNorth: () => 50,
  }
  const buildings = [
    {
      qid: 'Q1',
      lat: 49.5,
      long: 8.5,
      inceptionYear: 1900,
      demolishedYear: null,
    },
    {
      qid: 'Q2',
      lat: 49.5,
      long: 8.5,
      inceptionYear: null,
      demolishedYear: null,
    },
    {qid: 'Q3', lat: 51, long: 8.5, inceptionYear: null, demolishedYear: null},
  ]

  function makeZoomedView() {
    const {view} = makeView()
    view._bounds = bounds
    view._zoom = 15
    view._wikidata.buildings = buildings
    return view
  }

  it('asks to zoom in below the minimum zoom', () => {
    const view = makeZoomedView()
    view._zoom = 12
    expect(view._wikidataStatus).to.equal('Zoom in to see Wikidata buildings')
  })

  it('shows that buildings are loading', () => {
    const view = makeZoomedView()
    view._wikidata.loading = true
    expect(view._wikidataStatus).to.equal('Loading...')
  })

  it('shows no status while buildings are in view', () => {
    const view = makeZoomedView()
    expect(view._wikidataStatus).to.equal('')
  })

  it('says so when no building is in view', () => {
    const view = makeZoomedView()
    view._wikidata.buildings = [buildings[2]]
    expect(view._wikidataStatus).to.equal('No buildings here')
  })

  it('counts only buildings matching the time filter', () => {
    const view = makeZoomedView()
    view._wikidata.buildings = [buildings[0]]
    setTimeFilter(view, 1850, 25)
    expect(view._wikidataStatus).to.equal('No buildings here')
  })
})
