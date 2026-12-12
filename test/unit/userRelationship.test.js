import {describe, it, expect, afterEach} from 'vitest'
import {render} from 'lit'
import '../../src/components/GrampsjsUsers.js'

const person = (handle, grampsId) => ({
  handle,
  gramps_id: grampsId,
  primary_name: {first_name: handle, surname_list: []},
})

const people = {A: person('A', 'I1'), B: person('B', 'I2')}

const users = [
  {name: 'me', role: 4, person_handle: 'A'},
  {name: 'cousin', role: 1, person_handle: 'B'},
]

const containers = []

// The person cell of the users list, rendered on its own
function cell(props, shown) {
  const el = document.createElement('grampsjs-users')
  Object.assign(
    el,
    {personlink: true, people, data: users, ownName: 'me'},
    props
  )
  const container = document.createElement('div')
  containers.push(container)
  render(el._renderPerson(shown), container)
  return container.querySelector('grampsjs-person-relationship')
}

afterEach(() => {
  containers.splice(0).forEach(container => render('', container))
})

describe('relationship in the users list', () => {
  it('shows the relationship to the person of the signed-in user', () => {
    const relationship = cell({}, people.B)
    expect(relationship.getAttribute('person1')).toBe('A')
    expect(relationship.getAttribute('person2')).toBe('B')
    expect(relationship.hasAttribute('hide-unrelated')).toBe(true)
    expect(relationship.hasAttribute('blood-first')).toBe(true)
  })

  it('shows none for the own person', () => {
    expect(cell({}, people.A)).toBeNull()
  })

  it('shows none if the signed-in user is not linked', () => {
    const data = [{name: 'me', role: 4}, users[1]]
    expect(cell({data}, people.B)).toBeNull()
  })

  it('shows none without a signed-in user in the list', () => {
    expect(cell({ownName: ''}, people.B)).toBeNull()
  })
})
