/* eslint-disable no-bitwise */
import {html} from 'lit'
import dayjs from 'dayjs/esm'
import relativeTime from 'dayjs/esm/plugin/relativeTime'

import {
  mdiOpenInNew,
  mdiAccount,
  mdiAccountMultiple,
  mdiArchive,
  mdiCalendar,
  mdiMapMarker,
  mdiBookmark,
  mdiImage,
  mdiTextBox,
  mdiLabel,
  mdiCradle,
  mdiCoffin,
  mdiGraveStone,
  mdiChurch,
  mdiStarDavid,
  mdiClipboardList,
  mdiSchool,
  mdiFerry,
  mdiHammer,
  mdiHandCoin,
  mdiHome,
  mdiRing,
  mdiMedicalBag,
  mdiSwordCross,
  mdiPassport,
  mdiFleurDeLis,
  mdiScaleBalance,
  mdiGavel,
  mdiVote,
  mdiFireplace,
  mdiFileCertificate,
  mdiFileDocument,
  mdiHumanCane,
  mdiHandsPray,
  mdiWater,
  mdiDivision,
  mdiSkullCrossbones,
  mdiAccountChild,
  mdiFlag,
  mdiCity,
  mdiHomeGroup,
  mdiRoad,
  mdiBarn,
  mdiBookOpenVariant,
  mdiFile,
  mdiFileMusic,
  mdiFileVideo,
  mdiMap,
} from '@mdi/js'
import {renderIconSvg, ringsIconPath} from './icons.js'
import './components/GrampsjsIcon.js'
import {frontendLanguages} from './strings.js'
import {getSymbols} from './symbols.js'

dayjs.extend(relativeTime)

export const emptyDate = {
  _class: 'Date',
  calendar: 0,
  modifier: 0,
  quality: 0,
  dateval: [0, 0, 0, false],
  sortval: 0,
}

// Whether the tree holds no objects of any kind, per the object counts in
// /api/metadata/. Unknown counts are not taken for an empty tree.
export function treeIsEmpty(dbInfo) {
  const counts = dbInfo?.object_counts
  if (!counts) {
    return false
  }
  return Object.values(counts).every(count => !count)
}

export function translate(strings, s) {
  if (s === undefined) {
    return ''
  }
  if (s in strings) {
    return strings[s].replace('_', '')
  }
  return s.replace('_', '')
}

export function personTitleFromProfile(personProfile) {
  return `${personProfile.name_given || '…'} ${
    personProfile.name_surname || '…'
  } ${personProfile.name_suffix || ''}`.trim()
}

export function personProfileDisplayName(profile) {
  return (
    [profile?.name_given, profile?.name_surname].filter(Boolean).join(' ') ||
    profile?.name ||
    ''
  )
}

// Handles of a person's own events and of the events of the families the
// person is a parent in, without repeats. Family events need
// `person.extended.families`, i.e. the person fetched with `extend=family_list`.
export function personAndFamilyEventHandles(person) {
  const refs = [
    ...(person?.event_ref_list ?? []),
    ...(person?.extended?.families ?? []).flatMap(
      family => family?.event_ref_list ?? []
    ),
  ]
  return [...new Set(refs.map(ref => ref.ref).filter(Boolean))]
}

function displaySurname(surname) {
  return `${surname.prefix} ${surname.surname} ${surname.connector}`.trim()
}

export function personDisplayName(person, options = {givenfirst: true}) {
  const suffix = person.primary_name?.suffix ?? ''
  const given = person.primary_name?.first_name ?? '…'
  const surname =
    person.primary_name?.surname_list?.map(displaySurname)?.join(' ') ?? '…'
  return options.givenfirst
    ? `${given} ${surname} ${suffix}`.trim()
    : `${surname}, ${given} ${suffix}`.trim()
}

export function reportSelectItemLabel(
  optionString,
  translate = value => value
) {
  const parts = `${optionString}`.split(/\t+/).map(v => v.trim())
  const labelKey = parts.length === 1 ? parts[0] : parts[1]
  return translate(labelKey)
}

/**
 * Returns the value to submit to the API for a report option item.
 * Takes the first tab-separated column and strips any trailing colon
 * (Gramps appends a colon to family handles in some contexts).
 */
export function reportSelectItemValue(optionString) {
  const parts = `${optionString}`.split(/\t+/).map(v => v.trim())
  return parts[0].replace(/:\s*$/, '')
}

export function familyTitleFromProfile(familyProfile) {
  if (!familyProfile.father && !familyProfile.mother) {
    return ''
  }
  return `${personTitleFromProfile(
    familyProfile.father || {}
  )} & ${personTitleFromProfile(familyProfile.mother || {})}`
}

export function citationTitleFromProfile(citationProfile) {
  if (!citationProfile.source?.title) {
    return ''
  }
  const {title} = citationProfile.source
  return citationProfile.page ? `${title} (${citationProfile.page})` : title
}

export function eventTitleFromProfile(eventProfile, date = true) {
  if (!eventProfile.summary) {
    return ''
  }
  return date && eventProfile.date
    ? `${eventProfile.summary} (${eventProfile.date})`
    : eventProfile.summary
}

export function getName(obj, type) {
  switch (type) {
    case 'person':
      return obj?.primary_name?.first_name
    case 'event':
      return obj.type
    case 'family':
      return ''
    case 'place':
      return obj?.name?.value || obj.title
    case 'source':
      return obj.title
    case 'repository':
      return obj.name
    case 'citation':
      return obj.page
    case 'media':
      return obj.desc
    default:
      return ''
  }
}

// The Gramps primary object types, which have pages of their own
export const primaryObjectTypes = [
  'person',
  'family',
  'event',
  'place',
  'source',
  'citation',
  'repository',
  'note',
  'media',
]

export const objectIconPath = {
  person: mdiAccount,
  family: mdiAccountMultiple,
  event: mdiCalendar,
  place: mdiMapMarker,
  source: mdiBookOpenVariant,
  citation: mdiBookmark,
  repository: mdiArchive,
  note: mdiTextBox,
  media: mdiImage,
  tag: mdiLabel,
}

export const objectTypeSingular = {
  person: 'Person',
  family: 'Family',
  event: 'Event',
  place: 'Place',
  source: 'Source',
  citation: 'Citation',
  repository: 'Repository',
  note: 'Note',
  media: 'Media Object',
  tag: 'Tag',
}

export const objectTypePlural = {
  person: 'People',
  family: 'Families',
  event: 'Events',
  place: 'Places',
  source: 'Sources',
  citation: 'Citations',
  repository: 'Repositories',
  note: 'Notes',
  media: 'Media',
  tag: 'Tags',
}

export const placeTypeIconPath = {
  Unknown: null,
  Custom: null,
  Country: mdiFlag,
  State: mdiFlag,
  County: null,
  City: mdiCity,
  Parish: mdiChurch,
  Locality: mdiHomeGroup,
  Street: mdiRoad,
  Province: null,
  Region: null,
  Department: null,
  Neighborhood: mdiHomeGroup,
  District: null,
  Borough: mdiCity,
  Municipality: mdiCity,
  Town: mdiCity,
  Village: mdiHomeGroup,
  Hamlet: mdiHomeGroup,
  Farm: mdiBarn,
  Building: mdiHome,
  Number: mdiHome,
}

export const eventTypeIconPath = {
  Unknown: null,
  Custom: null,
  Adopted: mdiAccountChild,
  Birth: mdiCradle,
  Death: mdiCoffin,
  'Adult Christening': mdiWater,
  Baptism: mdiWater,
  'Bar Mitzvah': mdiStarDavid,
  'Bas Mitzvah': mdiStarDavid,
  Blessing: mdiHandsPray,
  Burial: mdiGraveStone,
  'Cause Of Death': mdiSkullCrossbones,
  Census: mdiClipboardList,
  Christening: mdiWater,
  Confirmation: mdiChurch,
  Cremation: mdiFireplace,
  Degree: mdiSchool,
  Education: mdiSchool,
  Elected: mdiVote,
  Emigration: mdiFerry,
  'First Communion': mdiHandCoin,
  Immigration: mdiFerry,
  Graduation: mdiSchool,
  'Medical Information': mdiMedicalBag,
  'Military Service': mdiSwordCross,
  Naturalization: mdiPassport,
  'Nobility Title': mdiFleurDeLis,
  'Number of Marriages': ringsIconPath,
  Occupation: mdiHammer,
  Ordination: mdiChurch,
  Probate: mdiGavel,
  Property: mdiHome,
  Religion: mdiHandsPray,
  Residence: mdiHome,
  Retirement: mdiHumanCane,
  Will: mdiFileDocument,
  Marriage: ringsIconPath,
  'Marriage Settlement': mdiFileCertificate,
  'Marriage License': mdiFileCertificate,
  'Marriage Contract': mdiFileCertificate,
  'Marriage Banns': mdiFileCertificate,
  Engagement: mdiRing,
  Divorce: mdiDivision,
  'Divorce Filing': mdiFileDocument,
  Annulment: mdiScaleBalance,
  'Alternate Marriage': ringsIconPath,
  Stillbirth: null,
}

export const objectTypeToEndpoint = {
  person: 'people',
  family: 'families',
  event: 'events',
  place: 'places',
  source: 'sources',
  citation: 'citations',
  repository: 'repositories',
  note: 'notes',
  media: 'media',
  tag: 'tags',
  object: 'objects',
}

// Strip the keys the API adds to an object it returns, leaving the object as
// Gramps stores it, ready to send back in a PUT
export function toWritableObject(obj) {
  const {extended, profile, backlinks, formatted, ...writable} = obj
  return writable
}

/*
Change the references to an event in a participant's event list.

`change` is one of
- `{action: 'add', role}`: add a reference with this role
- `{action: 'update', occurrence, data}`: merge data into a reference
- `{action: 'remove', occurrence}`: remove a reference

`occurrence` counts the references to this event in the list, which may
refer to it more than once. Returns the new list, or null if there is no
such reference.
*/
export function changeParticipantRefs(refList, eventHandle, change) {
  const list = refList || []
  if (change.action === 'add') {
    return [...list, {_class: 'EventRef', ref: eventHandle, role: change.role}]
  }
  const indexes = list
    .map((el, i) => (el?.ref === eventHandle ? i : -1))
    .filter(i => i !== -1)
  const index = indexes[change.occurrence]
  if (index === undefined) {
    return null
  }
  if (change.action === 'remove') {
    return list.filter((_el, i) => i !== index)
  }
  return list.map((el, i) => (i === index ? {...el, ...change.data} : el))
}

// Gramps object class names, as used e.g. by the change history API
export const endpointToObjectClass = {
  people: 'Person',
  families: 'Family',
  events: 'Event',
  places: 'Place',
  sources: 'Source',
  citations: 'Citation',
  repositories: 'Repository',
  notes: 'Note',
  media: 'Media',
  tags: 'Tag',
}

export const eventTypeStrings = {
  '-1': 'Unknown',
  0: 'Custom',
  1: 'Marriage',
  2: 'Marriage Settlement',
  3: 'Marriage License',
  4: 'Marriage Contract',
  5: 'Marriage Banns',
  6: 'Engagement',
  7: 'Divorce',
  8: 'Divorce Filing',
  9: 'Annulment',
  10: 'Alternate Marriage',
  11: 'Adopted',
  12: 'Birth',
  13: 'Death',
  14: 'Adult Christening',
  15: 'Baptism',
  16: 'Bar Mitzvah',
  17: 'Bas Mitzvah',
  18: 'Blessing',
  19: 'Burial',
  20: 'Cause Of Death',
  21: 'Census',
  22: 'Christening',
  23: 'Confirmation',
  24: 'Cremation',
  25: 'Degree',
  26: 'Education',
  27: 'Elected',
  28: 'Emigration',
  29: 'First Communion',
  30: 'Immigration',
  31: 'Graduation',
  32: 'Medical Information',
  33: 'Military Service',
  34: 'Naturalization',
  35: 'Nobility Title',
  36: 'Number of Marriages',
  37: 'Occupation',
  38: 'Ordination',
  39: 'Probate',
  40: 'Property',
  41: 'Religion',
  42: 'Residence',
  43: 'Retirement',
  44: 'Will',
  45: 'Stillbirth',
}

export const noteTypeStrings = {
  '-1': 'Unknown',
  0: 'Custom',
  1: 'General',
  2: 'Research',
  3: 'Transcript',
  4: 'Person Note',
  5: 'Attribute Note',
  6: 'Address Note',
  7: 'Association Note',
  8: 'LDS Note',
  9: 'Family Note',
  10: 'Event Note',
  11: 'Event Reference Note',
  12: 'Source Note',
  13: 'Source Reference Note',
  14: 'Place Note',
  15: 'Repository Note',
  16: 'Repository Reference Note',
  17: 'Media Note',
  18: 'Media Reference Note',
  19: 'Child Reference Note',
  20: 'Name Note',
  21: 'Source text',
  22: 'Citation',
  23: 'Report',
  24: 'Html code',
  25: 'To Do',
  26: 'Link',
  27: 'Analysis',
}

// First line of a note's text, shortened to 100 characters
function noteFirstLine(note) {
  const firstLine = note?.text?.string?.match(/[^\r\n]+/)?.[0]?.trim() || ''
  return firstLine.length > 100 ? `${firstLine.slice(0, 100)}…` : firstLine
}

// Untranslated string of a Gramps type, given as a string or a type object
export function typeString(type) {
  return typeof type === 'string' ? type : type?.string || ''
}

// Untranslated note type
function noteTypeString(note) {
  return typeof note?.type === 'string'
    ? note.type
    : note?.type?.string || noteTypeStrings[note?.type?.value] || ''
}

export function objectDescription(type, obj, strings) {
  switch (type) {
    case 'person':
      return personDisplayName(obj)
    case 'family':
      return html`${familyTitleFromProfile(obj.profile || {}) ||
      translate(strings, 'Family')}`
    case 'event':
      return html`${eventTitleFromProfile(obj.profile || {}, false) ||
      translate(
        strings,
        typeof obj.type === 'string'
          ? obj.type
          : obj.type.string || eventTypeStrings[obj.type.value] || type
      )}`
    case 'place':
      return html`${obj?.profile?.name ||
      obj?.name?.value ||
      obj.title ||
      type}`
    case 'source':
      return html`${getName(obj, type) || type}`
    case 'citation':
      return html`${citationTitleFromProfile(obj.profile || {}) ||
      translate(strings, 'Citation')}`
    case 'repository':
      return html`${getName(obj, type) || type}`
    case 'note':
      return html`${noteFirstLine(obj) ||
      translate(strings, noteTypeString(obj) || type)}`
    case 'media':
      return html`${getName(obj, type) || translate(strings, 'Media Object')}`
    case 'tag':
      return html`${obj.name}`
    default:
      return `unknown type: ${type}`
  }
}

// Event profile as "<symbol> <date>, <place>"; empty without date and place
function eventSummary(symbol, eventProfile) {
  const parts = [
    eventProfile?.date,
    eventProfile?.place_name || eventProfile?.place,
  ].filter(Boolean)
  return parts.length ? `${symbol} ${parts.join(', ')}` : ''
}

export function objectDetail(type, obj, strings, settings = {}) {
  const symbols = getSymbols(settings, value => translate(strings, value))
  switch (type) {
    case 'person':
      return [
        eventSummary(symbols.birthSymbol, obj?.profile?.birth),
        eventSummary(symbols.deathSymbol, obj?.profile?.death),
      ]
        .filter(Boolean)
        .join(' ')
    case 'family':
      return eventSummary(symbols.marriageSymbol, obj?.profile?.marriage)
    case 'event':
      return `
    ${obj?.profile?.date || ''}${
        obj?.profile?.place && obj?.profile?.date ? ', ' : ''
      }${obj?.profile?.place_name || obj?.profile?.place || ''}
    `
    case 'place':
      return `
    ${obj?.profile?.type ? obj.profile.type : ''}
    `
    case 'source':
      return obj?.author || obj?.profile?.author || ''
    case 'citation':
      return obj?.profile?.date || ''
    case 'repository':
      return `
    ${
      obj.type
        ? translate(
            strings,
            typeof obj.type === 'string' ? obj.type : obj.type.string || ''
          )
        : ''
    }
    `
    case 'note': {
      // The type is the title of an empty note; General says nothing
      const noteType = noteTypeString(obj)
      return noteFirstLine(obj) && noteType !== 'General'
        ? translate(strings, noteType)
        : ''
    }
    case 'media':
      if (obj.mime?.startsWith('audio')) {
        return translate(strings, 'Audio')
      }
      if (obj.mime?.startsWith('video')) {
        return translate(strings, 'Video')
      }
      if (obj.mime?.startsWith('image')) {
        return translate(strings, 'Image')
      }
      if (obj.mime === 'application/pdf') {
        return translate(strings, 'PDF')
      }
      return obj.mime || ''
    // case 'tag':
    //   return ''
    default:
      return ''
  }
}

export function prettyTimeDiffTimestamp(timestamp, locale) {
  // pt_PT is the only locale we have to rename
  const dayjsLocale = locale === 'pt_PT' ? 'pt' : locale
  dayjs.locale(dayjsLocale.toLowerCase().replace('_', '-'))
  return dayjs.unix(timestamp).fromNow()
}

// Search query matching the last word as a prefix. Queries ending in
// anything but a letter or digit (a wildcard, phrase quote, bracket or
// space) are sent as typed.
export function prefixSearchQuery(query) {
  return /[\p{L}\p{N}]$/u.test(query) ? `${query}*` : query
}

export function debounce(func, wait) {
  let timeout
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout)
      func(...args)
    }
    clearTimeout(timeout)
    timeout = setTimeout(later, wait)
  }
}

// Name of an object as plain text, from its profile; empty if it has none
export function getNameFromProfile(obj, type) {
  switch (type) {
    case 'person':
      return personTitleFromProfile(obj)
    case 'event':
      return eventTitleFromProfile(obj)
    case 'family':
      return familyTitleFromProfile(obj)
    case 'place':
      return obj.name || ''
    case 'source':
      return obj.title || ''
    case 'repository':
      return obj.name || ''
    case 'citation':
      return citationTitleFromProfile(obj)
    case 'media':
      return obj.desc || ''
    default:
      return ''
  }
}

// Like Gramps desktop, a place that other places are enclosed by can't be
// deleted, or they would point to a place that no longer exists. Places that
// are deleted along with it, including itself, don't count.
export async function getEnclosingPlaces(appState, handles) {
  const results = await Promise.all(
    handles.map(handle =>
      appState.apiGet(`/api/places/${handle}?backlinks=true`)
    )
  )
  return enclosingPlaces(
    handles.map((handle, i) => ({
      handle,
      backlinks: results[i]?.data?.backlinks,
    }))
  )
}

// Returns the handles of the places, given with their backlinks, that
// enclose a place outside of them
export function enclosingPlaces(places) {
  const deleted = new Set(places.map(place => place.handle))
  return places
    .filter(place =>
      (place.backlinks?.place ?? []).some(ref => !deleted.has(ref))
    )
    .map(place => place.handle)
}

export function fireEvent(target, name, detail) {
  target.dispatchEvent(
    new CustomEvent(name, {bubbles: true, composed: true, detail})
  )
}

// Shows `message` under a required md text field while it is empty and
// clears it once the field has a value. Give the field supporting-text="&nbsp;"
// so the message line keeps its height and the layout does not shift. Focus
// stays where the user put it, so other fields can be filled in first.
export function reportRequiredField(field, message) {
  // eslint-disable-next-line no-param-reassign
  field.errorText = message
  // eslint-disable-next-line no-param-reassign
  field.error = !field.value
}

function uuidv4() {
  return ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c =>
    (
      c ^
      (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))
    ).toString(16)
  )
}

export function makeHandle() {
  return uuidv4()
}

export function getBrowserLanguage() {
  // get browser language and replace all '-' with '_'
  // since the strings from backend comes with underscore
  const browserLang = navigator.language.replaceAll('-', '_')
  if (frontendLanguages.includes(browserLang)) {
    return browserLang
  }
  if (frontendLanguages.includes(browserLang.split('_')[0])) {
    return browserLang.split('_')[0]
  }
  return null
}

// return translated date span
export function dateSpanLocal(date1, date2, lang) {
  const localStrings = {
    ar: 'بين 1111 و 2222',
    bg: 'между 1111 и 2222',
    ca: 'entre 1111 i 2222',
    cs: 'mezi 1111 a 2222',
    da: 'mellem 1111 og 2222',
    de: 'zwischen 1111 und 2222',
    el: 'μεταξύ 1111 και 2222',
    en: 'between 1111 and 2222',
    en_GB: 'between 1111 and 2222',
    es: 'entre 1111 y 2222',
    fi: '1111 ja 2222 välillä',
    fr: 'entre 1111 et 2222',
    hr: 'između 1111 i 2222',
    hu: '1111 és 2222 között',
    is: 'milli 1111 og 2222',
    it: 'tra 1111 e 2222',
    ja: '1111と2222の間',
    lt: 'tarp 1111 ir 2222',
    nb: 'mellom 1111 og 2222',
    nl: 'tussen 1111 en 2222',
    nn: 'mellom 1111 og 2222',
    pl: 'między 1111 a 2222',
    pt_BR: 'entre 1111 e 2222',
    pt_PT: 'entre 1111 e 2222',
    ru: 'между 1111 и 2222',
    sk: 'medzi 1111 a 2222',
    sl: 'med 1111 in 2222',
    sr: 'између 1111 и 2222',
    sv: 'mellan 1111 och 2222',
    uk: 'між 1111 та 2222',
    zh_CN: ' 介于 1111 与 2222 之间',
    zh_HK: ' 介于 1111 与 2222 之间',
    zh_TW: ' 介于 1111 与 2222 之间',
  }
  let str = localStrings[lang]
  if (!str) {
    const candidates = Object.keys(localStrings).filter(key =>
      key.startsWith(lang)
    )
    if (candidates.length === 0) {
      return null
    }
    str = localStrings[candidates[0]]
  }
  return str.replace('1111', date1).replace('2222', date2)
}

export const personFilter = {
  IsFemale: 'Females',
  HasUnknownGender: 'People with unknown gender',
  IsMale: 'Males',
  HasAlternateName: 'People with an alternate name',
  HasNickname: 'People with a nickname',
  HaveAltFamilies: 'Adopted people',
  HaveChildren: 'People with children',
  IncompleteNames: 'People with incomplete names',
  NeverMarried: 'People with no marriage records',
  MultipleMarriages: 'People with multiple marriage records',
  NoBirthdate: 'People without a known birth date',
  NoDeathdate: 'People without a known death date',
  PersonWithIncompleteEvent: 'People with incomplete events',
  FamilyWithIncompleteEvent: 'Families with incomplete events',
  MissingParent: 'People missing parents',
  Disconnected: 'Disconnected people',
}

export const filterCounts = {
  citations: {
    HasGallery: 'Citations with <count> media',
    HasNote: 'Citations having <count> notes',
  },
  events: {
    HasGallery: 'Events with <count> media',
    HasNote: 'Events having <count> notes',
    HasSourceCount: 'Events with <count> sources',
  },
  families: {
    HasGallery: 'Families with <count> media',
    HasNote: 'Families having <count> notes',
    HasSourceCount: 'Families with <count> sources',
  },
  media: {HasSourceCount: 'Media with <count> sources'},
  notes: {},
  people: {
    HavePhotos: 'People with <count> media',
    HasNote: 'People having <count> notes',
    HasSourceCount: 'People with <count> sources',
    HasAddress: 'People with <count> addresses',
    HasAssociation: 'People with <count> associations',
  },
  places: {
    HasGallery: 'Places with <count> media',
    HasNote: 'Places having <count> notes',
    HasSourceCount: 'Place with <count> sources',
  },
  repositories: {},
  sources: {
    HasGallery: 'Sources with <count> media',
    HasNote: 'Sources having <count> notes',
    HasRepository: 'Sources with <count> Repository references',
  },
}

export const filterMime = {
  'image/': 'Image',
  'audio/': 'Audio',
  'video/': 'Video',
  'text/': 'Text',
  'application/pdf': 'PDF',
}

// Geodata types that browsers often report as empty, text/xml,
// application/json or application/zip. The backend takes the MIME type from
// the upload's Content-Type and derives the stored file extension from it.
const MIME_BY_EXTENSION = {
  geojson: 'application/geo+json',
  gpx: 'application/gpx+xml',
  kml: 'application/vnd.google-earth.kml+xml',
  kmz: 'application/vnd.google-earth.kmz',
}

const GEODATA_MIMES = [
  'application/geo+json',
  'application/gpx+xml',
  'application/vnd.google-earth.kml+xml',
  'application/vnd.google-earth.kmz',
]

export function isGeodataMime(mime) {
  return GEODATA_MIMES.includes(mime)
}

// Whether the backend makes thumbnails for media of type `mime`. Media of
// unknown type count as images.
export function hasThumbnail(mime) {
  return (
    !mime ||
    mime.startsWith('image') ||
    mime.startsWith('video') ||
    mime === 'application/pdf'
  )
}

// The icon for media of type `mime`
export function mediaIconPath(mime) {
  if (!mime || mime.startsWith('image')) {
    return objectIconPath.media
  }
  if (mime.startsWith('audio')) {
    return mdiFileMusic
  }
  if (mime.startsWith('video')) {
    return mdiFileVideo
  }
  if (isGeodataMime(mime)) {
    return mdiMap
  }
  return mdiFile
}

export function fileWithMimeType(file) {
  const extension = file.name.split('.').pop().toLowerCase()
  const type = MIME_BY_EXTENSION[extension]
  if (!type || file.type === type) return file
  return new File([file], file.name, {type, lastModified: file.lastModified})
}

export const reportCategoryIcon = {
  0: 'description', // text
  1: 'pie_chart', // draw
  // 2: '',  // code
  // 3: '',  // web
  // 4: '',  // book
  5: 'account_tree', // graphviz
  // 6: '',  // tree
}

export function arrayEqual(A, B) {
  return A.length === B.length && A.every(e => B.includes(e))
}

// move the element with index i in the array to index j
export function moveTo(array, i, j) {
  if (i < 0 || i >= array.length || j < 0 || j >= array.length || i === j) {
    return array
  }
  const result = [...array]
  const [element] = result.splice(i, 1)
  result.splice(j, 0, element)
  return result
}

function _toNumber(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function _clampPercent(value) {
  return Math.max(0, Math.min(100, Math.round(value)))
}

export function normalizeRect(rect) {
  if (!Array.isArray(rect) || rect.length !== 4) {
    return null
  }
  const parsedRect = rect.map(_toNumber)
  if (parsedRect.some(value => value === null)) {
    return null
  }
  const [x1, y1, x2, y2] = parsedRect.map(_clampPercent)
  const left = Math.min(x1, x2)
  const top = Math.min(y1, y2)
  const right = Math.max(x1, x2)
  const bottom = Math.max(y1, y2)
  if (right <= left || bottom <= top) {
    return null
  }
  return [left, top, right, bottom]
}

export function isValidRect(rect) {
  return normalizeRect(rect) !== null
}

// Object types whose media list can reference a region of an image
export const mediaRegionObjectTypes = [
  'person',
  'family',
  'event',
  'place',
  'source',
  'citation',
]

// Whether two rectangles have the same coordinates, in the same order
export function rectEqual(A, B) {
  return (
    Array.isArray(A) &&
    Array.isArray(B) &&
    A.length === B.length &&
    A.every((e, i) => e === B[i])
  )
}

function _rectArea([left, top, right, bottom]) {
  return Math.max(0, right - left) * Math.max(0, bottom - top)
}

// Intersection over union of two rectangles, between 0 and 1
export function rectOverlap(A, B) {
  const intersection = _rectArea([
    Math.max(A[0], B[0]),
    Math.max(A[1], B[1]),
    Math.min(A[2], B[2]),
    Math.min(A[3], B[3]),
  ])
  const union = _rectArea(A) + _rectArea(B) - intersection
  return union > 0 ? intersection / union : 0
}

function _clamp(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

// Rectangle moved (handle 'move') or resized by one of its corners (handle
// 'nw', 'ne', 'sw' or 'se') by dx and dy percent, kept inside the image and
// at least 1 percent wide and high
export function modifyRect(rect, handle, dx, dy) {
  const [left, top, right, bottom] = rect
  if (handle === 'move') {
    const width = right - left
    const height = bottom - top
    const newLeft = _clamp(Math.round(left + dx), 0, 100 - width)
    const newTop = _clamp(Math.round(top + dy), 0, 100 - height)
    return [newLeft, newTop, newLeft + width, newTop + height]
  }
  const newLeft = handle.includes('w')
    ? _clamp(Math.round(left + dx), 0, right - 1)
    : left
  const newRight = handle.includes('e')
    ? _clamp(Math.round(right + dx), left + 1, 100)
    : right
  const newTop = handle.includes('n')
    ? _clamp(Math.round(top + dy), 0, bottom - 1)
    : top
  const newBottom = handle.includes('s')
    ? _clamp(Math.round(bottom + dy), top + 1, 100)
    : bottom
  return [newLeft, newTop, newRight, newBottom]
}

// Regions of an image, collected from the media references of its backlinks.
// An object can reference several regions of the same image.
export function getMediaRegions(media) {
  const backlinks = media?.extended?.backlinks || {}
  const references = media?.profile?.references || {}
  return Object.keys(backlinks).flatMap(key =>
    backlinks[key].flatMap((obj, index) => {
      const refs = references[key] || []
      const label =
        refs.length > index
          ? getNameFromProfile(refs[index] || {}, key) || obj.gramps_id
          : '...'
      return (obj?.media_list || [])
        .filter(mobj => mobj.ref === media.handle && mobj.rect?.length > 0)
        .map(mobj => ({
          rect: mobj.rect,
          type: key,
          label,
          grampsId: obj.gramps_id,
          handle: obj.handle,
        }))
    })
  )
}

// Media list with a reference to a region of an image appended, unless the
// list already references that region
export function addMediaRegion(mediaList, mediaHandle, rect) {
  const exists = mediaList.some(
    mobj =>
      mobj.ref === mediaHandle &&
      mobj.rect?.length > 0 &&
      rectEqual(mobj.rect, rect)
  )
  return exists ? mediaList : [...mediaList, {ref: mediaHandle, rect}]
}

// Media list with the first reference to a region of an image moved to a new
// rectangle
export function replaceMediaRegion(mediaList, mediaHandle, oldRect, rect) {
  const index = mediaList.findIndex(
    mobj => mobj.ref === mediaHandle && rectEqual(mobj.rect, oldRect)
  )
  if (index === -1) {
    return mediaList
  }
  return mediaList.map((mobj, i) => (i === index ? {...mobj, rect} : mobj))
}

// Media list without the references to a region of an image
export function removeMediaRegion(mediaList, mediaHandle, rect) {
  return mediaList.filter(
    mobj => mobj.ref !== mediaHandle || !rectEqual(mobj.rect, rect)
  )
}

export function clickKeyHandler(event) {
  if (event.code === 'Enter' || event.code === 'Space') {
    event.target.click()
    event.preventDefault()
    event.stopPropagation()
  }
}

export function dateIsEmpty(date) {
  if (date === undefined) {
    return true
  }
  if (date.modifier === 6) {
    // Text Only Date is never empty
    return false
  }
  if (JSON.stringify(date.dateval.slice(0, 4)) !== '[0,0,0,false]') {
    return false
  }
  if (
    date.dateval.length > 4 &&
    JSON.stringify(date.dateval.slice(4)) !== '[0,0,0,false]'
  ) {
    return false
  }
  return true
}

const urlChar = '[-A-Z0-9+&@#/%?=~_|!:,.;]'
// a URL must not end on punctuation that more likely closes the sentence
const urlEndChar = '[-A-Z0-9+&@#/%=~_|]'
// URLs may contain parentheses, but only balanced ones: a ")" without an
// opening counterpart inside the URL belongs to the surrounding text, as in
// "Found on Google (https://www.google.com)"
const balancedParens = `\\(${urlChar}*\\)`

// the URL starts at the beginning of the text or after whitespace or "("
const urlRegex = new RegExp(
  `((?<![^\\s(])https?://(?:${urlChar}|${balancedParens})*(?:${urlEndChar}|${balancedParens}))`,
  'gi'
)

export function linkUrls(text, textOnly = true) {
  if (textOnly) {
    return text.replace(
      urlRegex,
      url => `<a href="${url}" target="_blank">${url}</a>`
    )
  }
  const parts = text.split(urlRegex)
  return html`${parts.map(part =>
    part.match(urlRegex)
      ? html`<a href="${part}" target="_blank">${part}</a>
          <md-icon class="linkicon"
            >${renderIconSvg(
              mdiOpenInNew,
              'var(--grampsjs-color-link-font)'
            )}</md-icon
          > `
      : part
  )}`
}

export function getGregorianYears(date) {
  const MOD_TEXTONLY = 6
  if (
    date === undefined ||
    dateIsEmpty(date) ||
    date.modifier === MOD_TEXTONLY
  ) {
    return [undefined, undefined]
  }

  let year1 = date.dateval[2]
  let year2 = date.dateval[6] ?? year1

  // handle different calendars.
  // we appoximate to +/- 1 year, so we ignore the difference
  // between Gregorian, Julian, and Swedish, and use simple
  // linear approximations to the Islamic, Persian, and Hebrew calendars.
  const CAL_HEBREW = 2
  const CAL_FRENCH = 3
  const CAL_PERSIAN = 4
  const CAL_ISLAMIC = 5
  if (date.calendar === CAL_HEBREW) {
    year1 -= 3760
    year2 -= 3760
  } else if (date.calendar === CAL_FRENCH) {
    year1 += 1791
    year2 += 1791
  } else if (date.calendar === CAL_PERSIAN) {
    year1 += 621
    year2 += 621
  } else if (date.calendar === CAL_ISLAMIC) {
    year1 = Math.floor(0.97022 * year1 + 621.565)
    year2 = Math.floor(0.97022 * year2 + 621.565)
  }
  return [year1, year2]
}

export function isDateBetweenYears(date, yearMin, yearMax) {
  const MOD_BEFORE = 1
  const MOD_AFTER = 2
  const MOD_ABOUT = 3
  const MOD_TEXTONLY = 6
  const MOD_FROM = 7
  const MOD_TO = 8

  const RANGE_ABOUT = 50
  const RANGE_BEFORE = 50
  const RANGE_AFTER = 50

  if (
    date === undefined ||
    dateIsEmpty(date) ||
    date.modifier === MOD_TEXTONLY
  ) {
    return false
  }

  let [year1, year2] = getGregorianYears(date)
  if (year1 === undefined) {
    return false
  }

  if (date.modifier === MOD_BEFORE || date.modifier === MOD_TO) {
    year1 -= RANGE_BEFORE
  }
  if (date.modifier === MOD_AFTER || date.modifier === MOD_FROM) {
    year2 += RANGE_AFTER
  }
  if (date.modifier === MOD_ABOUT) {
    year1 -= RANGE_ABOUT
    year2 += RANGE_ABOUT
  }
  return yearMin <= year2 && year1 <= yearMax
}

export function stripHtml(input) {
  const parser = new DOMParser()
  const doc = parser.parseFromString(input, 'text/html')
  return doc.body.textContent || ''
}

export const chartNameDisplayFormat = {
  surnameThenGiven: 'Surname First',
  givenThenSurname: 'Given Name First',
}

// Colour for each value of a person profile's `sex`
export const sexColor = {
  F: 'var(--color-girl)',
  M: 'var(--color-boy)',
  X: 'var(--color-other)',
  U: 'var(--color-unknown)',
}

export function apiVersionAtLeast(dbInfo, major, minor, patch = 0) {
  const version = dbInfo?.gramps_webapi?.version
  if (!version) return false
  const [maj, min, pat = 0] = version.split('.').map(Number)
  if (maj !== major) return maj > major
  if (min !== minor) return min > minor
  return pat >= patch
}

// Returns whether a key event comes from a text field, a select, a list item
// or a dialog, where keys are not shortcuts
export function isKeyEventInInput(e) {
  const path = e.composedPath()
  const target = path[0]
  return (
    ['input', 'textarea', 'select', 'option', 'md-dialog', 'dialog'].includes(
      target?.tagName?.toLowerCase()
    ) ||
    Boolean(target?.getAttribute?.('contenteditable')) ||
    // Selects and menus jump to an entry when letters are typed
    path.some(el =>
      ['md-filled-select', 'md-menu'].includes(el.tagName?.toLowerCase())
    )
  )
}

// Returns a `close-menu` handler for md-menu that calls `select` with the menu
// item chosen by click, Enter or Space. A menu item chosen with a key closes
// the menu without a click event, and closing with Escape selects nothing.
export function menuSelectionHandler(select) {
  return e => {
    const {initiator, reason} = e.detail ?? {}
    if (
      initiator &&
      (reason?.kind === 'click-selection' ||
        ['Enter', 'Space'].includes(reason?.key))
    ) {
      select(initiator)
    }
  }
}

// Result of a finished task status as an object. Uses `result_object` and
// falls back to the JSON string in `result`.
export function getTaskResult(status) {
  if (status?.result_object) {
    return status.result_object
  }
  try {
    return JSON.parse(status?.result || '{}') ?? {}
  } catch {
    return {}
  }
}

// Returns the error message of a failed task: the message an aborted task
// stores in its result, else the status info
export function taskErrorMessage(status) {
  return status?.result_object?.error?.message || status?.info || ''
}

const RATE_LIMIT_UNITS = [
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
]

// Formats a rate limit window in seconds in the largest whole unit, as
// "day" for a single unit and "2 days" for several.
function formatRateLimitWindow(seconds, locale) {
  const [unit, unitSeconds] = RATE_LIMIT_UNITS.find(
    ([, s]) => seconds % s === 0
  )
  const count = seconds / unitSeconds
  if (count === 1) {
    return new Intl.DisplayNames(locale, {type: 'dateTimeField'}).of(unit)
  }
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit,
    unitDisplay: 'long',
  }).format(count)
}

// Formats structured rate limits from the metadata endpoint, a list of
// `{amount, window_seconds}`, as e.g. "1/day, 100/2 hours".
export function formatRateLimit(limits, lang = 'en') {
  const valid = (limits ?? []).filter(
    l =>
      Number.isInteger(l?.amount) &&
      Number.isInteger(l?.window_seconds) &&
      l.window_seconds > 0
  )
  if (!valid.length) {
    return ''
  }
  let locale = (lang || 'en').replace('_', '-')
  try {
    Intl.getCanonicalLocales(locale)
  } catch {
    locale = 'en'
  }
  return valid
    .map(
      l =>
        `${new Intl.NumberFormat(locale).format(
          l.amount
        )}/${formatRateLimitWindow(l.window_seconds, locale)}`
    )
    .join(', ')
}

// The Intl locale for a Gramps language code such as "pt_PT".
export function intlLocale(lang) {
  const locale = (lang || 'en').replace('_', '-')
  try {
    Intl.getCanonicalLocales(locale)
  } catch {
    return 'en'
  }
  return locale
}

const RTL_LANGUAGES = new Set([
  'ar',
  'ckb',
  'dv',
  'fa',
  'he',
  'ps',
  'sd',
  'ug',
  'ur',
  'yi',
])

// Text direction of a language code such as "he" or "pt_BR"
export function textDirection(lang) {
  const base = (lang || '').split(/[-_]/)[0].toLowerCase()
  return RTL_LANGUAGES.has(base) ? 'rtl' : 'ltr'
}

// Formats a number of bytes with a decimal prefix, e.g. "1.5 MB".
export function formatBytes(bytes) {
  if (bytes === null) {
    return null
  }
  if (bytes === 0) {
    return '0 B'
  }
  const prefixes = ['', 'k', 'M', 'G', 'T', 'P', 'E', 'Z', 'Y']
  const base = 1000
  const exponent = Math.floor(Math.log10(bytes) / Math.log10(base))

  return `${(bytes / base ** exponent).toFixed(1)} ${prefixes[exponent]}B`
}

//
