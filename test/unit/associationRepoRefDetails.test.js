import {describe, it, expect, vi} from 'vitest'
import {html, render} from 'lit'
import '../../src/components/GrampsjsAssociations.js'
import '../../src/components/GrampsjsRepositories.js'

const appState = {
  i18n: {strings: {}, lang: 'en'},
  permissions: {},
  settings: {},
  apiGet: async () => ({}),
}

async function mount(template) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  render(template, container)
  const el = container.firstElementChild
  await el.updateComplete
  return el
}

function renderForm(form) {
  const container = document.createElement('div')
  render(form.renderForm(), container)
  return container
}

const formData = (id, data) => ({
  composedPath: () => [{id}],
  detail: {data},
  preventDefault: () => {},
  stopPropagation: () => {},
})

const people = [
  {handle: 'p1', gramps_id: 'I0001', primary_name: {first_name: 'Ann'}},
  {handle: 'p2', gramps_id: 'I0002', primary_name: {first_name: 'Bob'}},
]

const associations = [
  {
    _class: 'PersonRef',
    ref: 'p1',
    rel: 'Godfather',
    citation_list: ['c1', 'c2'],
    note_list: ['n1'],
  },
  {_class: 'PersonRef', ref: 'p2', rel: 'Friend'},
]

const mountAssociations = (edit = false) =>
  mount(
    html`<grampsjs-associations
      hasEdit
      ?edit="${edit}"
      .appState="${appState}"
      .data="${associations}"
      .extended="${people}"
    ></grampsjs-associations>`
  )

describe('citations and notes of an association', () => {
  it('are counted on the row of an association that has any', async () => {
    const list = await mountAssociations()
    const rows = [...list.renderRoot.querySelectorAll('md-list-item')]
    expect(rows).toHaveLength(2)
    const counts = rows[0].querySelector('button.ref-counts')
    expect(
      [...counts.querySelectorAll('span')].map(span => span.textContent)
    ).to.deep.equal(['2', '1'])
    expect(rows[1].querySelector('button.ref-counts')).toBe(null)
  })

  it('open in a dialog without following the link of the row', async () => {
    const list = await mountAssociations()
    const click = new MouseEvent('click', {bubbles: true, cancelable: true})
    const rowClick = vi.fn()
    list.renderRoot
      .querySelector('md-list-item')
      .addEventListener('click', rowClick)
    list.renderRoot.querySelector('button.ref-counts').dispatchEvent(click)
    await list.updateComplete
    expect(click.defaultPrevented).toBe(true)
    expect(rowClick).not.toHaveBeenCalled()
    const details = list.renderRoot.querySelector('grampsjs-ref-details')
    expect(details.dialogTitle).toBe('Association')
    expect(details.intro).toBe(
      'The information below applies to the association with this person.'
    )
    expect(details.citations).to.deep.equal(['c1', 'c2'])
    expect(details.notes).to.deep.equal(['n1'])
    expect(details.attributes).to.deep.equal([])
  })

  it('open the edit dialog of the association in edit mode', async () => {
    const list = await mountAssociations(true)
    list.renderRoot.querySelector('button.ref-counts').click()
    await list.updateComplete
    expect(list.renderRoot.querySelector('grampsjs-ref-details')).toBe(null)
    const form = list.renderRoot.querySelector('grampsjs-form-edit-association')
    expect(form.data).toBe(associations[0])
    expect(form.person).toBe(people[0])
  })

  it('are picked in the edit dialog', async () => {
    const list = await mountAssociations(true)
    list._selectedIndex = 0
    list._handleEdit()
    await list.updateComplete
    const form = list.renderRoot.querySelector('grampsjs-form-edit-association')
    const content = renderForm(form)
    expect(content.querySelector('#ref-citation-select')).not.toBe(null)
    expect(content.querySelector('#ref-note-select')).not.toBe(null)
    form._handleFormData(formData('ref-citation-select-list', ['c2']))
    form._handleFormData(formData('ref-note-select-list', undefined))
    expect(form.data).to.deep.equal({
      ...associations[0],
      citation_list: ['c2'],
      note_list: [],
    })
  })
})

const repositories = [
  {handle: 'r1', gramps_id: 'R0001', name: 'Library'},
  {handle: 'r2', gramps_id: 'R0002', name: 'Archive'},
]

const repoRefs = [
  {
    _class: 'RepoRef',
    ref: 'r1',
    call_number: 'A 12',
    media_type: 'Book',
    note_list: ['n1', 'n2'],
  },
  {_class: 'RepoRef', ref: 'r2', call_number: '', media_type: 'Book'},
]

const mountRepositories = (edit = false) =>
  mount(
    html`<grampsjs-repositories
      ?edit="${edit}"
      .appState="${appState}"
      .data="${repoRefs}"
      .extended="${repositories}"
    ></grampsjs-repositories>`
  )

describe('notes of a repository link', () => {
  it('are counted on the row of a link that has any', async () => {
    const list = await mountRepositories()
    const rows = [...list.renderRoot.querySelectorAll('md-list-item')]
    expect(rows).toHaveLength(2)
    const counts = rows[0].querySelector('button.ref-counts')
    expect(
      [...counts.querySelectorAll('span')].map(span => span.textContent)
    ).to.deep.equal(['2'])
    expect(rows[1].querySelector('button.ref-counts')).toBe(null)
  })

  it('open in a dialog', async () => {
    const list = await mountRepositories()
    list.renderRoot.querySelector('button.ref-counts').click()
    await list.updateComplete
    const details = list.renderRoot.querySelector('grampsjs-ref-details')
    expect(details.dialogTitle).toBe('Repository')
    expect(details.intro).toBe(
      'The information below applies to this repository for this source.'
    )
    expect(details.citations).to.deep.equal([])
    expect(details.notes).to.deep.equal(['n1', 'n2'])
  })

  it('are picked in the edit dialog, which has no citations', async () => {
    const list = await mountRepositories(true)
    list.renderRoot.querySelector('button.ref-counts').click()
    await list.updateComplete
    const form = list.renderRoot.querySelector('grampsjs-form-reporef')
    expect(form.data).toBe(repoRefs[0])
    const content = renderForm(form)
    expect(content.querySelector('#ref-note-select')).not.toBe(null)
    expect(content.querySelector('#ref-citation-select')).toBe(null)
    form._handleFormData(formData('ref-note-select-list', ['n2', 'n3']))
    expect(form.data).to.deep.equal({...repoRefs[0], note_list: ['n2', 'n3']})
  })
})
