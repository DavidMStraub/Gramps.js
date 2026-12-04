import {afterEach, describe, expect, it} from 'vitest'

import '../../src/components/GrampsjsMapSearchbox.js'
import '../../src/components/GrampsjsPersonBox.js'
import '../../src/components/GrampsjsPlaceBox.js'

const appState = {i18n: {lang: 'en', strings: {}}, settings: {}}
const events = [
  {handle: 'other', gramps_id: 'E0001', type: 'Birth'},
  {handle: 'ancestor', gramps_id: 'E0002', type: 'Marriage'},
]
const profiles = [{summary: 'Other birth'}, {summary: 'Ancestor marriage'}]
const place = {
  gramps_id: 'P0001',
  name: {value: 'Test place'},
  lat: 51,
  long: 5,
  extended: {backlinks: {event: events}},
  profile: {references: {event: profiles}},
}

afterEach(() => {
  document.body.replaceChildren()
})

describe('map place details', () => {
  it('updates the visible events while keeping each event with its profile', async () => {
    const box = document.createElement('grampsjs-place-box')
    Object.assign(box, {appState, loading: false, _data: {data: place}})
    document.body.append(box)
    await box.updateComplete
    expect(box.renderRoot.querySelector('grampsjs-events').data).toEqual(events)

    box.eventHandles = new Set(['ancestor'])
    await box.updateComplete
    const list = box.renderRoot.querySelector('grampsjs-events')
    expect(list.data).toEqual([events[1]])
    expect(list.profile).toEqual([profiles[1]])

    box.eventHandles = new Set()
    await box.updateComplete
    expect(box.renderRoot.querySelector('grampsjs-events')).toBeNull()
    expect(box.renderRoot.querySelector('md-text-button').href).toBe(
      '/place/P0001'
    )

    box.eventHandles = null
    await box.updateComplete
    expect(box.renderRoot.querySelector('grampsjs-events').profile).toEqual(
      profiles
    )
  })
})

describe('person filters on the map', () => {
  it('clears only the person filter when its chip is clicked', async () => {
    const box = document.createElement('grampsjs-map-searchbox')
    Object.assign(box, {
      appState,
      personFilterLabel: 'Test person',
      selectedEventTypes: ['Marriage'],
      timeFilter: true,
      year: 1850,
      value: 'Test place',
    })
    box.append(document.createElement('div'))
    document.body.append(box)
    await box.updateComplete
    box.showDetails()
    await box.updateComplete

    const changes = []
    box.addEventListener('map:filter-change', e => {
      changes.push(e.detail)
      box.personFilterLabel = ''
    })
    const chips = () => [...box.renderRoot.querySelectorAll('#chips button')]
    const [personChip] = chips()
    expect(personChip.textContent).toContain('Test person')
    expect(personChip.title).toBe('Test person')
    expect(chips().filter(chip => chip.matches('.person-filter'))).toEqual([
      personChip,
    ])
    personChip.click()
    await box.updateComplete

    expect(changes).toEqual([{clearPersonFilter: true}])
    expect(box.renderRoot.getElementById('searchfield').value).toBe(
      'Test place'
    )
    expect(
      box.renderRoot.getElementById('panel').classList.contains('hidden')
    ).toBe(false)
    expect(chips()).toHaveLength(2)
    expect(chips()[0].textContent).toContain('1800–1900')
    expect(chips()[1].textContent).toContain('Marriage')
  })

  it('renders extra person actions beside the usual details link', async () => {
    const box = document.createElement('grampsjs-person-box')
    Object.assign(box, {appState, personData: {gramps_id: 'I0001'}})
    const action = document.createElement('md-outlined-button')
    action.slot = 'actions'
    action.textContent = 'Ancestors'
    box.append(action)
    document.body.append(box)
    await box.updateComplete

    const slot = box.renderRoot.querySelector('slot[name="actions"]')
    expect(slot.assignedElements()).toEqual([action])
    expect(slot.nextElementSibling.href).toBe('/person/I0001')
  })
})
