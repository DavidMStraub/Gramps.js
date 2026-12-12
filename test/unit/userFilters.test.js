import {describe, it, expect} from 'vitest'
import {
  filterUsers,
  isPending,
  userFilterDefinitions,
} from '../../src/userFilters.js'

const _ = s => s

const users = [
  {name: 'jane', full_name: 'Jane Doe', email: 'jane@example.com', role: 4},
  {name: 'bob', full_name: '', email: '', role: 1},
  {name: 'old', full_name: 'Old Account', email: 'old@example.org', role: -1},
]

const [textSection, roleSection] = userFilterDefinitions(_)
const text = value => ({name: textSection.rule, values: [value]})
const role = value =>
  roleSection.entries.find(entry => entry.rule.values[0] === String(value)).rule

const names = list => list.map(user => user.name)

describe('userFilterDefinitions', () => {
  it('filters only locally', () => {
    expect(textSection.local).toBe(true)
    expect(roleSection.local).toBe(true)
  })

  it('offers the roles of the users that are not pending, lowest first', () => {
    expect(roleSection.entries.map(entry => entry.rule.values[0])).toEqual([
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
    ])
  })
})

describe('filterUsers', () => {
  it('keeps all users without rules', () => {
    expect(names(filterUsers(users, []))).toEqual(['jane', 'bob', 'old'])
  })

  it('matches username, full name and e-mail, ignoring case', () => {
    expect(names(filterUsers(users, [text('BOB')]))).toEqual(['bob'])
    expect(names(filterUsers(users, [text('doe')]))).toEqual(['jane'])
    expect(names(filterUsers(users, [text('example.org')]))).toEqual(['old'])
  })

  it('matches the name of the linked person', () => {
    const personNameOf = user => (user.name === 'bob' ? 'Robert Smith' : '')
    expect(names(filterUsers(users, [text('smith')], personNameOf))).toEqual([
      'bob',
    ])
  })

  it('keeps users with any of the checked roles', () => {
    expect(names(filterUsers(users, [role(4), role(1)]))).toEqual([
      'jane',
      'bob',
    ])
  })

  it('combines text and roles', () => {
    expect(names(filterUsers(users, [text('example'), role(4)]))).toEqual([
      'jane',
    ])
  })
})

describe('isPending', () => {
  it('is true for disabled and unconfirmed users only', () => {
    expect(names(users.filter(isPending))).toEqual(['old'])
    expect(isPending({role: -2})).toBe(true)
    expect(isPending({role: 0})).toBe(false)
  })
})
