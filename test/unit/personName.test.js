import {describe, it, expect} from 'vitest'
import {
  familyProfileName,
  nameText,
  personName,
  personProfileName,
} from '../../src/personName.js'

describe('personProfileName', () => {
  it('combines given name and surname', () => {
    expect(personProfileName({name_given: 'John', name_surname: 'Smith'})).toBe(
      'John Smith'
    )
  })

  it('includes the suffix', () => {
    expect(
      personProfileName({
        name_given: 'John',
        name_surname: 'Smith',
        name_suffix: 'Jr.',
      })
    ).toBe('John Smith Jr.')
  })

  it('shows a missing given name or surname as an ellipsis', () => {
    expect(personProfileName({name_surname: 'Smith'})).toBe('… Smith')
    expect(personProfileName({name_given: 'John'})).toBe('John …')
  })

  it('shows a person without a name as an ellipsis', () => {
    expect(personProfileName({})).toBe('…')
    expect(personProfileName(undefined)).toBe('…')
    expect(personProfileName({name_given: '', name_surname: ''})).toBe('…')
  })

  it('shows a person without a name as `unnamed`', () => {
    expect(personProfileName({}, {unnamed: ''})).toBe('')
    expect(personProfileName({name_given: 'John'}, {unnamed: ''})).toBe(
      'John …'
    )
  })

  it('keeps the suffix of a name without given name and surname', () => {
    expect(personProfileName({name_suffix: 'Jr.'})).toBe('… … Jr.')
    expect(personProfileName({name_suffix: 'Jr.'}, {unnamed: ''})).toBe(
      '… … Jr.'
    )
    expect(personProfileName({name_suffix: 'Jr.'}, {surnameFirst: true})).toBe(
      '…, … Jr.'
    )
    expect(nameText({suffix: 'Jr.'})).toBe('… … Jr.')
  })

  it('puts the surname first', () => {
    expect(
      personProfileName(
        {name_given: 'John', name_surname: 'Smith', name_suffix: 'Jr.'},
        {surnameFirst: true}
      )
    ).toBe('Smith, John Jr.')
    expect(personProfileName({name_given: 'John'}, {surnameFirst: true})).toBe(
      '…, John'
    )
    expect(personProfileName({}, {surnameFirst: true})).toBe('…')
  })
})

describe('nameText', () => {
  it('combines given name, surnames and suffix', () => {
    expect(
      nameText({
        first_name: 'John',
        surname_list: [{prefix: '', surname: 'Smith', connector: ''}],
        suffix: 'Jr.',
      })
    ).toBe('John Smith Jr.')
  })

  it('includes surname prefixes and connectors', () => {
    expect(
      nameText({
        first_name: 'Juan',
        surname_list: [
          {prefix: 'de', surname: 'García', connector: 'y'},
          {prefix: '', surname: 'López', connector: ''},
        ],
      })
    ).toBe('Juan de García y López')
  })

  it('skips empty surnames', () => {
    expect(
      nameText({
        first_name: 'John',
        surname_list: [
          {prefix: '', surname: '', connector: ''},
          {prefix: '', surname: 'Smith', connector: ''},
        ],
      })
    ).toBe('John Smith')
  })

  it('shows an empty name as an ellipsis', () => {
    expect(nameText({type: 'Birth Name'})).toBe('…')
    expect(nameText(undefined)).toBe('…')
  })
})

describe('personName', () => {
  const primaryName = {
    first_name: 'Johann',
    surname_list: [{prefix: '', surname: 'Schmidt', connector: ''}],
  }

  it('uses the profile when the person has one', () => {
    expect(
      personName({
        primary_name: primaryName,
        profile: {name_given: 'John', name_surname: 'Smith'},
      })
    ).toBe('John Smith')
  })

  it('uses the primary name without a profile', () => {
    expect(personName({primary_name: primaryName})).toBe('Johann Schmidt')
  })

  it('passes the options on', () => {
    expect(personName({primary_name: primaryName}, {surnameFirst: true})).toBe(
      'Schmidt, Johann'
    )
    expect(personName({}, {unnamed: ''})).toBe('')
  })

  it('shows a person without a name as an ellipsis', () => {
    expect(personName({})).toBe('…')
    expect(personName(undefined)).toBe('…')
  })
})

describe('familyProfileName', () => {
  it('combines father and mother', () => {
    expect(
      familyProfileName({
        father: {name_given: 'John', name_surname: 'Smith'},
        mother: {name_given: 'Jane', name_surname: 'Doe'},
      })
    ).toBe('John Smith & Jane Doe')
  })

  it('shows a missing parent as an ellipsis', () => {
    expect(
      familyProfileName({father: {name_given: 'John', name_surname: 'Smith'}})
    ).toBe('John Smith & …')
    expect(
      familyProfileName({
        father: {},
        mother: {name_given: 'Jane', name_surname: 'Doe'},
      })
    ).toBe('… & Jane Doe')
  })

  it('is empty without parents', () => {
    expect(familyProfileName({})).toBe('')
    expect(familyProfileName(undefined)).toBe('')
  })
})
