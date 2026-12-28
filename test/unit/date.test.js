import {describe, it, expect} from 'vitest'
import {
  DATE_FORMAT_OPTIONS,
  DATE_FORMAT_QUERY_MIN_VERSION,
  DATE_FORMATS_ENDPOINT_MIN_VERSION,
  getDateFormat,
  getDateYear,
  supportsDateFormat,
  toDate,
  withDateFormat,
} from '../../src/date.js'

describe('toDate', () => {
  it('formats a normal date', () => {
    expect(toDate([15, 6, 1985])).to.equal('1985-6-15')
  })

  it('formats day/month zero (year only)', () => {
    expect(toDate([0, 0, 1900])).to.equal('1900-0-0')
  })

  it('returns empty string for undefined', () => {
    expect(toDate(undefined)).to.equal('')
  })

  it('returns empty string for null', () => {
    expect(toDate(null)).to.equal('')
  })

  it('returns empty string for empty array', () => {
    expect(toDate([])).to.equal('undefined-undefined-undefined')
  })
})

describe('getDateFormat', () => {
  it('keeps ISO as the default for every language', () => {
    const germanOptions = [...DATE_FORMAT_OPTIONS, {format: 6, label: 'German'}]
    expect(getDateFormat({lang: 'de'}, germanOptions)).to.equal(0)
    expect(getDateFormat({lang: 'de_AT'}, germanOptions)).to.equal(0)
    expect(getDateFormat({}, DATE_FORMAT_OPTIONS)).to.equal(0)
  })

  it('respects a saved supported format and falls back to ISO otherwise', () => {
    const options = [
      ...DATE_FORMAT_OPTIONS,
      {format: 2, label: 'locale format'},
    ]
    expect(getDateFormat({lang: 'de', dateFormat: 2}, options)).to.equal(2)
    expect(getDateFormat({lang: 'de', dateFormat: null}, options)).to.equal(0)
  })

  it('ignores a saved format not supported by the effective locale', () => {
    const swedishOptions = [
      ...DATE_FORMAT_OPTIONS,
      {format: 3, label: 'locale format'},
    ]
    expect(getDateFormat({lang: 'sv', dateFormat: 4}, swedishOptions)).to.equal(
      0
    )
    expect(getDateFormat({lang: 'de', dateFormat: 6}, swedishOptions)).to.equal(
      0
    )
  })
})

describe('supportsDateFormat', () => {
  it('validates indices against the provided locale options', () => {
    const options = [
      ...DATE_FORMAT_OPTIONS,
      {format: 1, label: 'locale format'},
    ]
    expect(supportsDateFormat(1, options)).to.be.true
    expect(supportsDateFormat(4, options)).to.be.false
    expect(supportsDateFormat(7, options)).to.be.false
  })
})

describe('getDateYear', () => {
  it('extracts years from display dates regardless of their position', () => {
    expect(getDateYear('1946-04-22')).to.equal('1946')
    expect(getDateYear('22.04.1946')).to.equal('1946')
    expect(getDateYear('April 22, 1946')).to.equal('1946')
    expect(getDateYear('no date')).to.equal('')
  })

  it('prefers the year from a structured Gramps date', () => {
    expect(getDateYear({dateval: [22, 4, 1946, false]})).to.equal('1946')
    expect(getDateYear({date: {dateval: [0, 0, 0, false]}})).to.equal('')
    expect(
      getDateYear({
        dateval: [22, 4, 1946, false],
        date: '22.04.1947',
      })
    ).to.equal('1946')
    expect(getDateYear({date: '22.04.1946'})).to.equal('1946')
  })
})

describe('withDateFormat', () => {
  it('adds the selected format only when the request already has a locale', () => {
    const format = getDateFormat({dateFormat: 6}, [
      ...DATE_FORMAT_OPTIONS,
      {format: 6, label: 'German format'},
    ])
    expect(
      withDateFormat('/api/people/?locale=de&profile=all', format)
    ).to.equal('/api/people/?locale=de&profile=all&date_format=6')
    expect(withDateFormat('/api/new-date-endpoint?locale=en', 0)).to.equal(
      '/api/new-date-endpoint?locale=en&date_format=0'
    )
    expect(withDateFormat('/api/notes/handle?profile=self', 0)).to.equal(
      '/api/notes/handle?profile=self'
    )
  })

  it('does not overwrite an existing format or add invalid formats', () => {
    expect(withDateFormat('/api/people/?locale=de&date_format=4', 6)).to.equal(
      '/api/people/?locale=de&date_format=4'
    )
    expect(withDateFormat('/api/people/', -1)).to.equal('/api/people/')
  })

  it('supports date format queries only on compatible APIs and object endpoints', () => {
    const oldDbInfo = {gramps_webapi: {version: '3.25.9'}}
    const newDbInfo = {gramps_webapi: {version: '3.26.0'}}
    expect(DATE_FORMAT_QUERY_MIN_VERSION).to.deep.equal([3, 26, 0])
    expect(DATE_FORMATS_ENDPOINT_MIN_VERSION).to.deep.equal([3, 27, 0])
    expect(
      withDateFormat('/api/people/?locale=de', 6, oldDbInfo)
    ).not.to.contain('date_format=')
    expect(withDateFormat('/api/people/?locale=de', 6, newDbInfo)).to.contain(
      'date_format=6'
    )
  })

  it('does not add date format to unsupported locale endpoints', () => {
    const dbInfo = {gramps_webapi: {version: '3.27.0'}}
    for (const endpoint of [
      '/api/relations/person1/person2/paths?max=5&locale=en',
      '/api/people/p1/dna/matches?locale=en',
      '/api/people/p1/ydna?locale=en',
      '/api/filters/people?locale=en',
    ]) {
      expect(withDateFormat(endpoint, 3, dbInfo)).not.to.contain('date_format=')
    }
    expect(
      withDateFormat('/api/search/?query=test&locale=en', 3, dbInfo)
    ).to.contain('date_format=3')
  })
})
