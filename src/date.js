/*
Date utility functions
*/

import {apiVersionAtLeast} from './util.js'

export const DATE_FORMATS_ENDPOINT_MIN_VERSION = [3, 27, 0]
export const DATE_FORMAT_QUERY_MIN_VERSION = [3, 26, 0]

export const DATE_FORMAT_OPTIONS = [{format: 0, label: 'YYYY-MM-DD (ISO)'}]

export function supportsDateFormat(format, options = DATE_FORMAT_OPTIONS) {
  return (
    Number.isInteger(format) &&
    format >= 0 &&
    options.some(option => option.format === format)
  )
}

// eslint-disable-next-line class-methods-use-this
export function toDate(dateVal) {
  try {
    return `${dateVal[2]}-${dateVal[1]}-${dateVal[0]}`
  } catch {
    return ''
  }
}

export function getDateFormat(settings = {}, options = DATE_FORMAT_OPTIONS) {
  return supportsDateFormat(settings.dateFormat, options)
    ? settings.dateFormat
    : 0
}

export function getDateYear(date) {
  const dateval = date?.dateval ?? date?.date?.dateval
  const structuredYear = dateval?.[2]
  if (Number.isInteger(structuredYear) && structuredYear !== 0) {
    return `${structuredYear}`
  }

  const dateString = typeof date === 'string' ? date : date?.date
  if (typeof dateString !== 'string') {
    return ''
  }
  const match = dateString.match(/(?:^|\D)(\d{4})(?!\d)/)
  return match?.[1] || ''
}

export function withDateFormat(endpoint, dateFormat, dbInfo) {
  if (
    dbInfo?.gramps_webapi?.version &&
    !apiVersionAtLeast(dbInfo, ...DATE_FORMAT_QUERY_MIN_VERSION)
  ) {
    return endpoint
  }

  const unsupportedEndpoint =
    /\/api\/(?:relations|filters)\//.test(endpoint) ||
    /\/(?:dna\/matches|ydna)(?:[/?]|$)/.test(endpoint)
  const supportedObjectEndpoint =
    /^\/api\/(?:people|families|events|places|sources|citations|repositories|media|notes|tags|search)(?:\/|[?]|$)/.test(
      endpoint
    )
  if (
    dbInfo?.gramps_webapi?.version &&
    (unsupportedEndpoint || !supportedObjectEndpoint)
  ) {
    return endpoint
  }

  if (
    !/[?&]locale=/.test(endpoint) ||
    !Number.isInteger(dateFormat) ||
    dateFormat < 0 ||
    /[?&]date_format=/.test(endpoint)
  ) {
    return endpoint
  }
  return `${endpoint}&date_format=${dateFormat}`
}
