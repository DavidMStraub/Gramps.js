import {html} from 'lit'
import {mdiLock, mdiLockOutline} from '@mdi/js'

import {tagColorToCss} from './color.js'
import {familyProfileName, personName} from './personName.js'
import {
  eventTitleFromProfile,
  citationTitleFromProfile,
  getName,
  translate,
  objectIconPath,
  eventTypeStrings,
  noteTypeStrings,
  hasThumbnail,
  mediaIconPath,
} from './util.js'
import './components/GrampsjsObjectLink.js'
import './components/GrampsjsImg.js'
import './components/GrampsjsIcon.js'

export function showObject(type, obj, strings) {
  switch (type) {
    case 'person':
      return html`
        <grampsjs-icon
          class="inline ${obj.gender === 1 ? 'male' : 'female'}"
          path="${objectIconPath.person}"
          color="currentColor"
        ></grampsjs-icon>
        <grampsjs-object-link object-type="person" gramps-id="${obj.gramps_id}"
          >${personName(obj)}
        </grampsjs-object-link>
      `
    case 'family':
      return html`
        <grampsjs-icon
          class="inline"
          path="${objectIconPath.family}"
          color="currentColor"
        ></grampsjs-icon>
        <grampsjs-object-link object-type="family" gramps-id="${obj.gramps_id}"
          >${familyProfileName(obj.profile) || type}
        </grampsjs-object-link>
      `
    case 'event':
      return html`
        <grampsjs-icon
          class="inline"
          path="${objectIconPath.event}"
          color="currentColor"
        ></grampsjs-icon>
        <a href="/${type}/${obj.gramps_id}"
          >${eventTitleFromProfile(obj.profile || {}) ||
          (typeof obj.type === 'string'
            ? obj.type
            : obj.type?.string || eventTypeStrings[obj.type?.value] || type)}
        </a>
      `
    case 'place':
      return html`
        <grampsjs-icon
          class="inline"
          path="${objectIconPath.place}"
          color="currentColor"
        ></grampsjs-icon>
        <grampsjs-object-link object-type="place" gramps-id="${obj.gramps_id}"
          >${obj?.profile?.name || obj?.name?.value || obj.title || type}
        </grampsjs-object-link>
      `
    case 'source':
      return html`
        <grampsjs-icon
          class="inline"
          path="${objectIconPath.source}"
          color="currentColor"
        ></grampsjs-icon>
        <a href="/${type}/${obj.gramps_id}">${getName(obj, type) || type} </a>
      `
    case 'citation':
      return html`
        <grampsjs-icon
          class="inline"
          path="${objectIconPath.citation}"
          color="currentColor"
        ></grampsjs-icon>
        <a href="/${type}/${obj.gramps_id}"
          >${citationTitleFromProfile(obj.profile || {}) || type}
        </a>
      `
    case 'repository':
      return html`
        <grampsjs-icon
          class="inline"
          path="${objectIconPath.repository}"
          color="currentColor"
        ></grampsjs-icon>
        <a href="/${type}/${obj.gramps_id}">${getName(obj, type) || type} </a>
      `
    case 'note':
      return html`
        <grampsjs-icon
          class="inline"
          path="${objectIconPath.note}"
          color="currentColor"
        ></grampsjs-icon>
        <a href="/${type}/${obj.gramps_id}"
          >${translate(
            strings,
            typeof obj.type === 'string'
              ? obj.type
              : obj.type?.string || noteTypeStrings[obj.type?.value] || ''
          ) || type}
        </a>
      `
    case 'media':
      return html`
        <grampsjs-icon
          class="inline"
          path="${objectIconPath.media}"
          color="currentColor"
        ></grampsjs-icon>
        <a href="/media/${obj.gramps_id}">${getName(obj, type) || type} </a>
      `
    case 'tag':
      return html``
    default:
      return `unknown type: ${type}`
  }
}

function _getMediaHandle(obj) {
  if (obj.object_type === 'media') {
    return obj.object.handle
  }
  if (obj.object?.media_list?.length) {
    return obj.object.media_list[0].ref
  }
  return ''
}

function _getMediaRect(obj) {
  if (obj.object?.media_list?.length) {
    return obj.object.media_list[0].rect
  }
  return []
}

// The checksum of a media object's own thumbnail. The picture of another
// object, such as a person, goes without one: the person avatars in lists and
// the charts rarely know it, and the same picture would be cached twice, once
// with and once without the checksum.
function _getMediaChecksum(obj) {
  if (obj.object_type === 'media') {
    return obj.object.checksum || ''
  }
  return ''
}

export function renderIcon(obj, slot = 'graphic', iconPath = null) {
  const handle = _getMediaHandle(obj)
  const rect = _getMediaRect(obj)
  const checksum = _getMediaChecksum(obj)
  const mime = obj.object_type === 'media' ? obj.object?.mime ?? '' : ''
  if (handle && hasThumbnail(mime)) {
    return html`<grampsjs-img
      handle="${handle}"
      slot="${slot}"
      circle
      square
      size="40"
      .rect="${rect}"
      mime=""
      checksum="${checksum}"
      fallbackIcon="${obj.object_type === 'media'
        ? mediaIconPath(mime)
        : objectIconPath[obj.object_type]}"
    ></grampsjs-img>`
  }
  if (obj.object_type === 'media') {
    return html`<grampsjs-icon
      slot="${slot}"
      path="${iconPath || mediaIconPath(mime)}"
      color="var(--grampsjs-color-icon)"
    ></grampsjs-icon>`
  }
  if (obj.object_type === 'tag') {
    return html`<grampsjs-icon
      slot="${slot}"
      path="${objectIconPath[obj.object_type]}"
      color="${tagColorToCss(obj.object?.color)}"
    ></grampsjs-icon>`
  }
  return html`<grampsjs-icon
    slot="${slot}"
    path="${iconPath || objectIconPath[obj.object_type]}"
    color="var(--grampsjs-color-icon)"
  ></grampsjs-icon>`
}

/*
Privacy of a row in a list of secondary objects: 'private' when the item, or
the object it links to, is private, 'link' when only the link is, '' otherwise.
*/
export function rowPrivacy(item, link = null) {
  if (item?.private) {
    return 'private'
  }
  return link?.private ? 'link' : ''
}

/*
Small icon for a row privacy, shown to users who can view private data.
Inline, it follows the title after a space and a margin, centred on the
capital height of the surrounding text (about 0.72em) at any font size.
*/
export function renderPrivacyIcon(privacy, appState, {inline = true} = {}) {
  if (!privacy || !appState?.permissions?.canViewPrivate) {
    return ''
  }
  return html`<grampsjs-icon
    width="16"
    height="16"
    style="${inline
      ? 'vertical-align: calc(0.36em - 8px); margin-left: 3px'
      : ''}"
    path="${privacy === 'link' ? mdiLockOutline : mdiLock}"
    color="var(--grampsjs-body-font-color-30)"
    role="img"
    aria-label="${translate(appState.i18n?.strings ?? {}, 'Private')}"
  ></grampsjs-icon>`
}
