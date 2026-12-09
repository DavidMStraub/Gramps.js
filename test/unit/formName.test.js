import {describe, it, expect, afterEach} from 'vitest'
import '../../src/components/GrampsjsFormString.js'
import '../../src/components/GrampsjsFormName.js'

const mounted = []

async function mount(tag, props = {}) {
  const el = document.createElement(tag)
  Object.assign(el, props)
  document.body.appendChild(el)
  mounted.push(el)
  await el.updateComplete
  return el
}

afterEach(() => {
  mounted.splice(0).forEach(el => el.remove())
})

// types `text` into the native input of a grampsjs-form-string
async function type(formString, text) {
  const field = formString.shadowRoot.querySelector('md-filled-text-field')
  await field.updateComplete
  const input = field.shadowRoot.querySelector('input')
  input.value = text
  input.dispatchEvent(new Event('input', {bubbles: true, composed: true}))
  await formString.updateComplete
  await field.updateComplete
  return field
}

describe('string field', () => {
  it('shows a value set from outside after the user typed', async () => {
    const formString = await mount('grampsjs-form-string', {value: 'Smith'})
    const field = await type(formString, 'Miller')
    expect(field.value).to.equal('Miller')

    formString.value = 'Jones'
    await formString.updateComplete
    expect(field.value).to.equal('Jones')
  })

  it('keeps what the user typed when it re-renders', async () => {
    const formString = await mount('grampsjs-form-string', {value: 'Smith'})
    const field = await type(formString, 'Miller')
    formString.label = 'Surname'
    await formString.updateComplete
    expect(field.value).to.equal('Miller')
  })

  it('is empty after a reset', async () => {
    const formString = await mount('grampsjs-form-string', {value: 'Smith'})
    const field = await type(formString, 'Miller')
    formString.reset()
    await formString.updateComplete
    expect(formString.value).to.equal('')
    expect(field.value).to.equal('')
  })
})

describe('surname list', () => {
  const surnames = () => [{surname: 'A'}, {surname: 'B'}, {surname: 'C'}]

  async function nameForm(surnameList) {
    const form = await mount('grampsjs-form-name', {
      data: {_class: 'Name', surname_list: surnameList},
    })
    const fired = []
    form.addEventListener('formdata:changed', e => fired.push(e.detail.data))
    return {form, fired}
  }

  it('reports a move without changing the old list', async () => {
    const list = surnames()
    const {form, fired} = await nameForm(list)
    form._handleUpSurname(2)
    expect(fired.at(-1).surname_list.map(s => s.surname)).to.deep.equal([
      'A',
      'C',
      'B',
    ])
    expect(list.map(s => s.surname)).to.deep.equal(['A', 'B', 'C'])
    form._handleDownSurname(0)
    expect(fired.at(-1).surname_list.map(s => s.surname)).to.deep.equal([
      'C',
      'A',
      'B',
    ])
  })

  it('reports a deletion without changing the old list', async () => {
    const list = surnames()
    const {form, fired} = await nameForm(list)
    form._handleDeleteSurname(1)
    expect(fired.at(-1).surname_list.map(s => s.surname)).to.deep.equal([
      'A',
      'C',
    ])
    expect(list).to.have.length(3)
  })

  it('reports an added surname', async () => {
    const {form, fired} = await nameForm(surnames())
    form._handleAddSurname()
    expect(fired.at(-1).surname_list).to.have.length(4)
  })

  it('shows typed surnames in their new order after a move', async () => {
    const {form} = await nameForm([{surname: 'A'}, {surname: 'B'}, {}])
    const surnameField = i =>
      form.shadowRoot
        .getElementById(`surnames${i}`)
        .shadowRoot.getElementById('surname')
    await form.shadowRoot.getElementById('surnames2').updateComplete
    const field = await type(surnameField(2), 'C')
    await form.updateComplete

    form._handleUpSurname(2)
    await form.updateComplete
    await form.shadowRoot.getElementById('surnames2').updateComplete
    await surnameField(2).updateComplete
    expect(surnameField(1).value).to.equal('C')
    expect(field.value).to.equal('B')
  })
})
