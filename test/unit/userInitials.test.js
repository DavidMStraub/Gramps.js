import {describe, it, expect} from 'vitest'
import {userInitials} from '../../src/userInitials.js'

describe('userInitials', () => {
  it('takes the first and last word of the full name', () => {
    expect(userInitials({name: 'jd', full_name: 'Jane Mary Doe'})).toBe('JD')
  })

  it('falls back to the username', () => {
    expect(userInitials({name: 'jane.doe', full_name: ''})).toBe('JD')
    expect(userInitials({name: 'admin'})).toBe('A')
  })

  it('keeps letters outside the basic plane whole', () => {
    expect(userInitials({full_name: '𝓐lice 𝓑ob'})).toBe('𝓐𝓑')
  })

  it('shows a question mark without any name', () => {
    expect(userInitials({name: ''})).toBe('?')
    expect(userInitials(null)).toBe('?')
  })
})
