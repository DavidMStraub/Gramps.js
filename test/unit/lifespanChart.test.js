import {describe, it, expect} from 'vitest'
import {
  ageBetween,
  dateEdge,
  dateParts,
  isUncertain,
  lifeBar,
  sortvalToDate,
} from '../../src/charts/LifespanChart.js'

// A Gramps date, with its sort value as the Julian Day Number
const gDate = (year, month, day, extra = {}) => ({
  dateval: [day, month, year, false],
  modifier: 0,
  quality: 0,
  sortval: Date.UTC(year, month - 1, day) / 86400000 + 2440588,
  ...extra,
})

const year = d => d.getUTCFullYear()

describe('sortvalToDate', () => {
  it('converts a Julian Day Number to Unix time', () => {
    expect(sortvalToDate(2440588).toISOString()).toBe(
      '1970-01-01T00:00:00.000Z'
    )
  })
})

describe('dateParts', () => {
  it('reads the date value', () => {
    expect(dateParts(gDate(1900, 6, 15))).toEqual({
      day: 15,
      month: 6,
      year: 1900,
    })
  })

  it('falls back to the sort value without a date value', () => {
    const {dateval, ...date} = gDate(1900, 6, 15)
    expect(dateParts(date)).toEqual({day: 15, month: 6, year: 1900})
  })
})

describe('ageBetween', () => {
  const born = {year: 1900, month: 6, day: 15}

  it('does not count a birthday that was not reached yet', () => {
    expect(ageBetween(born, {year: 1950, month: 3, day: 1})).toBe(49)
    expect(ageBetween(born, {year: 1950, month: 6, day: 14})).toBe(49)
  })

  it('counts the birthday itself and later days', () => {
    expect(ageBetween(born, {year: 1950, month: 6, day: 15})).toBe(50)
    expect(ageBetween(born, {year: 1950, month: 12, day: 31})).toBe(50)
  })

  it('subtracts only the years if a month is missing', () => {
    expect(
      ageBetween({year: 1900, month: 0, day: 0}, {year: 1950, month: 3, day: 1})
    ).toBe(50)
    expect(ageBetween(born, {year: 1950, month: 0, day: 0})).toBe(50)
  })

  it('compares only the months if a day is missing', () => {
    expect(
      ageBetween({year: 1900, month: 6, day: 0}, {year: 1950, month: 6, day: 1})
    ).toBe(50)
    expect(
      ageBetween({year: 1900, month: 6, day: 0}, {year: 1950, month: 5, day: 1})
    ).toBe(49)
  })
})

describe('dateEdge', () => {
  it('has no extent for an exact date', () => {
    const edge = dateEdge(gDate(1900, 6, 15))
    expect(edge.faded).toBe(false)
    expect(edge.from).toEqual(edge.to)
  })

  it('covers 25 years on both sides of an "about" date', () => {
    const edge = dateEdge(gDate(1900, 1, 1, {modifier: 3}))
    expect(edge.faded).toBe(true)
    expect([year(edge.from), year(edge.to)]).toEqual([1875, 1925])
  })

  it('treats an estimated date like an "about" date', () => {
    const edge = dateEdge(gDate(1900, 1, 1, {quality: 1}))
    expect([year(edge.from), year(edge.to)]).toEqual([1875, 1925])
  })

  it('fades the 50 years before a "before" date', () => {
    const edge = dateEdge(gDate(1900, 1, 1, {modifier: 1}))
    expect([year(edge.from), year(edge.to)]).toEqual([1850, 1900])
  })

  it('fades the 50 years after an "after" date', () => {
    const edge = dateEdge(gDate(1900, 1, 1, {modifier: 2}))
    expect([year(edge.from), year(edge.to)]).toEqual([1900, 1950])
  })

  it('covers the extent of a range and of a span', () => {
    ;[4, 5].forEach(modifier => {
      const date = gDate(1760, 1, 1, {
        modifier,
        dateval: [0, 0, 1760, false, 0, 0, 1770, false],
      })
      const edge = dateEdge(date)
      expect(edge.faded).toBe(true)
      expect([year(edge.from), year(edge.to)]).toEqual([1760, 1770])
    })
  })
})

describe('isUncertain', () => {
  it('is true for every date that fades', () => {
    expect(isUncertain(gDate(1900, 1, 1, {modifier: 1}))).toBe(true)
    expect(isUncertain(gDate(1900, 1, 1, {modifier: 2}))).toBe(true)
    expect(isUncertain(gDate(1900, 1, 1, {modifier: 3}))).toBe(true)
    expect(isUncertain(gDate(1900, 1, 1, {quality: 1}))).toBe(true)
    expect(
      isUncertain(
        gDate(1760, 1, 1, {
          modifier: 4,
          dateval: [0, 0, 1760, false, 0, 0, 1770, false],
        })
      )
    ).toBe(true)
  })

  it('is false for an exact date and for no date', () => {
    expect(isUncertain(gDate(1900, 1, 1))).toBe(false)
    expect(isUncertain(null)).toBe(false)
  })
})

describe('lifeBar', () => {
  const today = new Date(Date.UTC(2026, 11, 19))

  it('has no fade between two exact dates', () => {
    const bar = lifeBar(gDate(1900, 1, 1), gDate(1970, 1, 1), false, today)
    expect([year(bar.start), year(bar.end)]).toEqual([1900, 1970])
    expect(bar.fades).toEqual([])
  })

  it('ends a living person at today', () => {
    const bar = lifeBar(gDate(1990, 1, 1), null, true, today)
    expect(bar.end).toEqual(today)
    expect(bar.fades).toEqual([])
  })

  it('has no bar for a living person without a birth date', () => {
    expect(lifeBar(null, null, true, today)).toBeNull()
  })

  it('has no bar without any date', () => {
    expect(lifeBar(null, null, false, today)).toBeNull()
  })

  it('fades in over 50 years if only the death is known', () => {
    const bar = lifeBar(null, gDate(1900, 1, 1), false, today)
    expect([year(bar.start), year(bar.end)]).toEqual([1850, 1900])
    expect(bar.fades.map(f => f.kind)).toEqual(['in'])
  })

  it('fades out over 50 years if only the birth is known', () => {
    const bar = lifeBar(gDate(1900, 1, 1), null, false, today)
    expect([year(bar.start), year(bar.end)]).toEqual([1900, 1950])
    expect(bar.fades.map(f => f.kind)).toEqual(['out'])
  })

  it('fades in around an "about" birth date', () => {
    const bar = lifeBar(
      gDate(1900, 1, 1, {modifier: 3}),
      gDate(1970, 1, 1),
      false,
      today
    )
    expect(year(bar.start)).toBe(1875)
    expect(bar.fades.map(f => [f.kind, year(f.from), year(f.to)])).toEqual([
      ['in', 1875, 1925],
    ])
  })

  it('has no solid part if both dates are approximate', () => {
    const bar = lifeBar(
      gDate(1900, 1, 1, {modifier: 3}),
      gDate(1990, 1, 1, {quality: 1}),
      false,
      today
    )
    expect([year(bar.start), year(bar.end)]).toEqual([1875, 2015])
    expect(bar.fades.map(f => f.kind)).toEqual(['in', 'out'])
    expect(bar.fades[0].to).toEqual(bar.fades[1].from)
  })

  it('fades a "before" death date out', () => {
    const bar = lifeBar(
      gDate(1900, 1, 1),
      gDate(1970, 1, 1, {modifier: 1}),
      false,
      today
    )
    expect(bar.fades.map(f => [f.kind, year(f.from), year(f.to)])).toEqual([
      ['out', 1920, 1970],
    ])
  })
})
