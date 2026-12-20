/*
Filters for the places on the map view: by time, event type and event handles.
A place is shown if one of its events matches all active filters.
*/

import {eventTypeStrings, isDateBetweenYears} from './util.js'

// Spans in years that the time filter offers around the selected year.
export const TIME_SPANS = [1, 10, 25, 50, 100]

// Event types come as strings or as Gramps type objects, where standard types
// only carry their numeric value.
export function eventTypeKey(type) {
  if (typeof type === 'string') return type
  return type?.string || eventTypeStrings[type?.value] || ''
}

// The years the time filter covers, or null while it is off.
export function yearRange(year, span, enabled) {
  if (!enabled || !(year > 0)) return null
  return {min: year - span, max: year + span}
}

export function eventMatches(event, {years, eventTypes}) {
  if (years && !isDateBetweenYears(event?.date, years.min, years.max)) {
    return false
  }
  if (eventTypes.size > 0 && !eventTypes.has(eventTypeKey(event?.type))) {
    return false
  }
  return true
}

// Match each event once so the markers and place details can use the same result.
export function filterPlaces(
  places,
  eventsByPlace,
  {years, eventTypes, eventHandles}
) {
  const eventHandlesByPlace = new Map()
  const filters = {years, eventTypes: new Set(eventTypes)}
  if (!years && filters.eventTypes.size === 0 && eventHandles == null) {
    return {places, eventHandlesByPlace}
  }

  const matchingPlaces = []
  for (const place of places) {
    const handles = new Set()
    for (const event of eventsByPlace.get(place.handle) ?? []) {
      if (
        (eventHandles == null || eventHandles.has(event.handle)) &&
        eventMatches(event, filters)
      ) {
        handles.add(event.handle)
      }
    }
    if (handles.size > 0) {
      matchingPlaces.push(place)
      eventHandlesByPlace.set(place.handle, handles)
    }
  }
  return {places: matchingPlaces, eventHandlesByPlace}
}

// The number of events at each of the places that filterPlaces returned,
// counting only the matching events while a filter is on.
export function countPlaceEvents(places, eventsByPlace, eventHandlesByPlace) {
  return new Map(
    places.map(({handle}) => [
      handle,
      eventHandlesByPlace.get(handle)?.size ??
        eventsByPlace.get(handle)?.length ??
        0,
    ])
  )
}

// The event types occurring in the events, most frequent first.
export function countEventTypes(events) {
  const counts = new Map()
  for (const event of events) {
    const type = eventTypeKey(event?.type)
    if (type) counts.set(type, (counts.get(type) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([type, count]) => ({type, count}))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type))
}
