// Helpers for finding citations and notes attached to an object's sub-items

import {
  familyProfileName,
  nameText,
  personName,
  personProfileName,
} from '../personName.js'
import {typeString} from '../util.js'
import {addressSummary} from './GrampsjsAddresses.js'
import {participantRefRows} from './GrampsjsParticipants.js'

const LISTS = ['citation_list', 'note_list']

// Builds a label showing where a citation or note is attached
export function whereLabel(translate, kind, text) {
  return [translate(kind), text].filter(Boolean).join(': ')
}

/*
Collects all citations and notes attached to sub-items shown on an object's page,
in the order they appear. Returns {handle, label} pairs showing where each one lives
*/
export function subObjectRefs(data, translate = string => string) {
  const refs = {citations: [], notes: []}
  const add = (lists, kind, text) => {
    const label = whereLabel(translate, kind, text)
    refs.citations.push(
      ...(lists?.citations ?? []).map(handle => ({handle, label}))
    )
    refs.notes.push(...(lists?.notes ?? []).map(handle => ({handle, label})))
  }
  const addAll = (objects, kind, text) =>
    (objects ?? []).forEach((obj, i) =>
      add(
        {citations: obj?.citation_list, notes: obj?.note_list},
        kind,
        text(obj, i)
      )
    )
  const {extended = {}, profile = {}} = data ?? {}

  addAll(data?.child_ref_list, 'Child', (ref, i) =>
    personProfileName(profile.children?.[i])
  )
  if (profile.participants) {
    participantRefRows(
      profile.participants,
      [
        ...(extended.backlinks?.family ?? []),
        ...(extended.backlinks?.person ?? []),
      ],
      data.handle
    ).forEach(row => add(row, 'Participant', row.title))
  }
  addAll(data?.media_list, 'Media', (ref, i) => extended.media?.[i]?.desc)
  addAll(
    [data?.primary_name, ...(data?.alternate_names ?? [])].filter(Boolean),
    'Name',
    name => nameText(name)
  )
  addAll(data?.attribute_list, 'Attribute', attribute =>
    translate(typeString(attribute?.type))
  )
  addAll(data?.address_list, 'Address', address => addressSummary(address))
  addAll(data?.person_ref_list, 'Association', (ref, i) =>
    personName(extended.people?.[i])
  )
  addAll(
    data?.reporef_list,
    'Repository',
    (ref, i) => extended.repositories?.[i]?.name
  )
  return refs
}

// Counts how many citation or note lists anywhere inside `value` contain `handle`
function countHolders(value, handle) {
  if (Array.isArray(value)) {
    return value.reduce((count, el) => count + countHolders(el, handle), 0)
  }
  if (!value || typeof value !== 'object') {
    return 0
  }
  return Object.entries(value).reduce(
    (count, [key, el]) =>
      count +
      (LISTS.includes(key)
        ? Number(Array.isArray(el) && el.includes(handle))
        : countHolders(el, handle)),
    0
  )
}

// Finds a person's or family's event links that contain the given citation or note `handle`
export function eventLinksHolding(obj, handle) {
  const refs = (obj?.event_ref_list ?? []).filter(ref =>
    LISTS.some(key => (ref?.[key] ?? []).includes(handle))
  )
  return {
    refs,
    only: refs.length > 0 && countHolders(obj, handle) === refs.length,
  }
}

/*
Groups all objects that reference a citation or note `handle` as [type, objects],
with each object's profile merged in. If a person or family only references it through
an event link, show the event instead (labeled with the participant).If they also
reference it elsewhere, keep both. `events` maps event handles to event objects.
*/
export function referenceGroups(
  backlinks,
  profiles,
  handle,
  events,
  translate = string => string
) {
  const groups = Object.fromEntries(
    Object.entries(backlinks ?? {}).map(([type, objects]) => [
      type,
      objects.map((object, i) => ({
        object,
        merged: {...object, profile: profiles?.[type]?.[i] || {}},
      })),
    ])
  )
  const links = ['family', 'person'].flatMap(type =>
    (groups[type] ?? [])
      .map(row => ({type, row, ...eventLinksHolding(row.object, handle)}))
      .filter(link => link.refs.length > 0)
  )
  if (links.every(link => link.refs.every(ref => events?.[ref.ref]))) {
    links.forEach(({type, row, refs, only}) => {
      if (only) {
        groups[type] = groups[type].filter(el => el !== row)
      }
      const name =
        type === 'family'
          ? familyProfileName(row.merged.profile)
          : personProfileName(row.merged.profile)
      groups.event = [
        ...(groups.event ?? []),
        ...refs.map(ref => ({
          object: events[ref.ref],
          merged: events[ref.ref],
          label: whereLabel(translate, 'Participant', name),
        })),
      ]
    })
  }
  return Object.entries(groups).filter(([, rows]) => rows.length > 0)
}

// Returns the unique event handles that referenceGroups needs
export function referenceEventHandles(backlinks, handle) {
  return [
    ...new Set(
      ['family', 'person'].flatMap(type =>
        (backlinks?.[type] ?? []).flatMap(object =>
          eventLinksHolding(object, handle).refs.map(ref => ref.ref)
        )
      )
    ),
  ]
}
