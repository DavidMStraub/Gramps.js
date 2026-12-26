import {describe, expect, it} from 'vitest'
import {placeDisplayText} from '../../src/placeDisplay.js'

describe('place titles in list columns', () => {
  it('shows the full hierarchy when the name is ambiguous', () => {
    expect(
      placeDisplayText({
        place: 'Springfield, Sangamon, Illinois, United States',
        place_name: 'Springfield',
      })
    ).toBe('Springfield, Sangamon, Illinois, United States')
  })

  it('falls back to the name when the full title is unavailable', () => {
    expect(placeDisplayText({place_name: 'Springfield'})).toBe('Springfield')
    expect(placeDisplayText({place: '', place_name: 'Springfield'})).toBe(
      'Springfield'
    )
  })

  it('handles profiles with only a full title', () => {
    expect(placeDisplayText({place: 'Springfield, Illinois'})).toBe(
      'Springfield, Illinois'
    )
  })

  it('leaves missing places empty', () => {
    expect(placeDisplayText(undefined)).toBe('')
    expect(placeDisplayText(null)).toBe('')
    expect(placeDisplayText({})).toBe('')
  })
})
