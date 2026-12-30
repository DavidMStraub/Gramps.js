import {describe, it, expect, afterEach} from 'vitest'
import '../../src/components/GrampsjsAddresses.js'
import '../../src/components/GrampsjsAttributes.js'
import '../../src/components/GrampsjsEvents.js'
import '../../src/components/GrampsjsGallery.js'
import '../../src/components/GrampsjsNames.js'
import '../../src/components/GrampsjsParticipants.js'
import '../../src/components/GrampsjsRefDetails.js'
import '../../src/components/GrampsjsSourceCitations.js'

const appState = {
  i18n: {strings: {}, lang: 'en'},
  permissions: {},
  settings: {},
  apiGet: async () => ({}),
}

const mounted = []

async function mount(tag, props) {
  const el = document.createElement(tag)
  Object.assign(el, {appState, edit: true, ...props})
  el.actions = []
  el.addEventListener('edit:action', e => el.actions.push(e.detail))
  document.body.appendChild(el)
  mounted.push(el)
  await el.updateComplete
  return el
}

afterEach(() => {
  mounted.splice(0).forEach(el => el.remove())
})

// click the remove button of a list
async function clickRemove(list, index) {
  list._selectedIndex = index
  await list.updateComplete
  list.renderRoot.querySelector('#wrap-btn-remove md-icon-button').click()
  await list.updateComplete
}

const removalDialog = el =>
  el.renderRoot.querySelector('grampsjs-ref-details[removal]')

async function answer(el, eventName) {
  removalDialog(el).dispatchEvent(new CustomEvent(eventName))
  await el.updateComplete
}

async function askedAbout(el) {
  const dialog = removalDialog(el)
  await dialog.updateComplete
  return dialog.renderRoot
    .querySelector('md-list.participant md-list-item')
    .textContent.replace(/\s+/g, ' ')
    .trim()
}

const addresses = [
  {_class: 'Address', city: 'Great Falls'},
  {
    _class: 'Address',
    city: 'Twin Falls',
    citation_list: ['c1'],
    note_list: ['n1', 'n2'],
  },
]

describe('removing a row of a list', () => {
  it('happens at once for a row without data of its own', async () => {
    const list = await mount('grampsjs-addresses', {data: addresses})
    await clickRemove(list, 0)
    expect(removalDialog(list)).toBe(null)
    expect(list.actions).to.deep.equal([{action: 'delAddress', index: 0}])
  })

  it('asks first for a row with citations or notes', async () => {
    const list = await mount('grampsjs-addresses', {data: addresses})
    await clickRemove(list, 1)
    const dialog = removalDialog(list)
    expect(dialog.dialogTitle).toBe('Are you sure?')
    expect(dialog.citations).to.deep.equal(['c1'])
    expect(dialog.notes).to.deep.equal(['n1', 'n2'])
    expect(dialog.attributes).to.deep.equal([])
    expect(list.actions).to.deep.equal([])
    expect(await askedAbout(list)).toBe('Twin Falls')
  })

  it('happens once the question is answered with Remove', async () => {
    const list = await mount('grampsjs-addresses', {data: addresses})
    await clickRemove(list, 1)
    await answer(list, 'ref-details:remove')
    expect(removalDialog(list)).toBe(null)
    expect(list.actions).to.deep.equal([{action: 'delAddress', index: 1}])
  })

  it('does not happen when the question is cancelled', async () => {
    const list = await mount('grampsjs-addresses', {data: addresses})
    await clickRemove(list, 1)
    await answer(list, 'object:cancel')
    expect(removalDialog(list)).toBe(null)
    expect(list.actions).to.deep.equal([])
  })

  it('keeps the cancelled question from a dialog around the list', async () => {
    const list = await mount('grampsjs-addresses', {data: addresses})
    const cancelled = []
    const listener = e => cancelled.push(e)
    document.body.addEventListener('object:cancel', listener)
    await clickRemove(list, 1)
    removalDialog(list).dispatchEvent(
      new CustomEvent('object:cancel', {bubbles: true, composed: true})
    )
    await list.updateComplete
    document.body.removeEventListener('object:cancel', listener)
    expect(removalDialog(list)).toBe(null)
    expect(cancelled).to.deep.equal([])
  })

  it('does not ask for the notes of a linked citation', async () => {
    const list = await mount('grampsjs-source-citations', {
      data: [{handle: 'c1', gramps_id: 'C0001', note_list: ['n1']}],
    })
    await clickRemove(list, 0)
    expect(removalDialog(list)).toBe(null)
    expect(list.actions).to.deep.equal([{action: 'delCitation', index: 0}])
  })
})

describe('removing an attribute', () => {
  const attributes = [
    {_class: 'Attribute', type: 'Age', value: '30', citation_list: ['c1']},
  ]

  it('asks first on the page of an object', async () => {
    const list = await mount('grampsjs-attributes', {data: attributes})
    await clickRemove(list, 0)
    expect(removalDialog(list).citations).to.deep.equal(['c1'])
    expect(await askedAbout(list)).toBe('30 Age')
    expect(list.actions).to.deep.equal([])
  })

  it('happens at once in a dialog, where it is not saved yet', async () => {
    const list = await mount('grampsjs-attributes', {
      data: attributes,
      nested: true,
    })
    await clickRemove(list, 0)
    expect(removalDialog(list)).toBe(null)
    expect(list.actions).to.deep.equal([{action: 'delAttr', index: 0}])
  })
})

describe('removing a name', () => {
  const names = [
    {_class: 'Name', first_name: 'Ann', surname_list: []},
    {
      _class: 'Name',
      first_name: 'Anna',
      surname_list: [],
      citation_list: ['c1'],
    },
  ]

  it('asks for a name without data of its own, as before', async () => {
    const list = await mount('grampsjs-names', {data: names})
    await clickRemove(list, 0)
    expect(removalDialog(list)).toBe(null)
    const buttons = list.renderRoot.querySelectorAll('md-dialog md-text-button')
    expect(list.actions).to.deep.equal([])
    buttons[1].click()
    await list.updateComplete
    expect(list.renderRoot.querySelector('md-dialog')).toBe(null)
    expect(list.actions).to.deep.equal([{action: 'delName', data: {index: 0}}])
  })

  it('asks once, showing its citations, for a name that has any', async () => {
    const list = await mount('grampsjs-names', {data: names})
    await clickRemove(list, 1)
    expect(removalDialog(list).citations).to.deep.equal(['c1'])
    expect(await askedAbout(list)).toContain('Anna')
    expect(list.renderRoot.querySelectorAll('md-dialog')).toHaveLength(0)
    await answer(list, 'ref-details:remove')
    expect(list.renderRoot.querySelector('md-dialog')).toBe(null)
    expect(list.actions).to.deep.equal([{action: 'delName', data: {index: 1}}])
  })
})

describe('removing a participant of an event', () => {
  const participants = {
    families: [],
    people: [
      {person: {handle: 'p1', gramps_id: 'I0001'}, role: 'Witness'},
      {person: {handle: 'p2', gramps_id: 'I0002'}, role: 'Witness'},
    ],
  }
  const backlinksPeople = [
    {handle: 'p1', event_ref_list: [{ref: 'e1', role: 'Witness'}]},
    {
      handle: 'p2',
      event_ref_list: [
        {
          ref: 'e1',
          role: 'Witness',
          attribute_list: [{_class: 'Attribute', type: 'Age', value: '30'}],
        },
      ],
    },
  ]
  const props = {data: [participants], backlinksPeople, eventHandle: 'e1'}

  it('asks only for a link with data of its own', async () => {
    const list = await mount('grampsjs-participants', props)
    await clickRemove(list, 0)
    expect(removalDialog(list)).toBe(null)
    expect(list.actions).toHaveLength(1)
    expect(list.actions[0].change).toMatchObject({action: 'remove'})
  })

  it('removes the link once the question is answered', async () => {
    const list = await mount('grampsjs-participants', props)
    await clickRemove(list, 1)
    expect(removalDialog(list).attributes).toHaveLength(1)
    expect(await askedAbout(list)).toContain('Witness')
    expect(list.actions).to.deep.equal([])
    await answer(list, 'ref-details:remove')
    expect(list.actions).to.deep.equal([
      {
        action: 'changeParticipantRef',
        change: {
          action: 'remove',
          objectType: 'person',
          handle: 'p2',
          occurrence: 0,
        },
      },
    ])
  })
})

describe('removing an event from a person', () => {
  const event = handle => ({
    handle,
    gramps_id: handle,
    type: 'Birth',
    note_list: ['event-note'],
  })
  const props = {
    data: [event('e1'), event('e2')],
    profile: [{type: 'Birth'}, {type: 'Birth'}],
    eventRef: [{ref: 'e1'}, {ref: 'e2', note_list: ['n1']}],
  }

  it('does not ask for the notes of the event', async () => {
    const list = await mount('grampsjs-events', props)
    await clickRemove(list, 0)
    expect(removalDialog(list)).toBe(null)
    expect(list.actions).to.deep.equal([{action: 'delEvent', index: 0}])
  })

  it('asks for the notes of the link to the event', async () => {
    const list = await mount('grampsjs-events', props)
    await clickRemove(list, 1)
    expect(removalDialog(list).notes).to.deep.equal(['n1'])
    expect(await askedAbout(list)).toContain('Birth')
    expect(list.actions).to.deep.equal([])
    await answer(list, 'ref-details:remove')
    expect(list.actions).to.deep.equal([{action: 'delEvent', index: 1}])
  })
})

describe('removing a media link in the gallery', () => {
  const props = {
    media: [{handle: 'm1'}, {handle: 'm2', desc: 'Portrait'}],
    mediaRef: [{ref: 'm1'}, {ref: 'm2', citation_list: ['c1']}],
  }

  it('happens at once for a link without data of its own', async () => {
    const gallery = await mount('grampsjs-gallery', props)
    gallery._handleMediaRefDel(0)
    await gallery.updateComplete
    expect(removalDialog(gallery)).toBe(null)
    expect(gallery.actions).to.deep.equal([{action: 'delMediaRef', index: 0}])
  })

  it('asks first for a link with a citation', async () => {
    const gallery = await mount('grampsjs-gallery', props)
    gallery._handleMediaRefDel(1)
    await gallery.updateComplete
    expect(removalDialog(gallery).citations).to.deep.equal(['c1'])
    expect(await askedAbout(gallery)).toBe('Portrait')
    expect(gallery.actions).to.deep.equal([])
    await answer(gallery, 'object:cancel')
    expect(removalDialog(gallery)).toBe(null)
    expect(gallery.actions).to.deep.equal([])
    gallery._handleMediaRefDel(1)
    await gallery.updateComplete
    await answer(gallery, 'ref-details:remove')
    expect(removalDialog(gallery)).toBe(null)
    expect(gallery.actions).to.deep.equal([{action: 'delMediaRef', index: 1}])
  })
})

describe('the dialog asking whether to remove', () => {
  const mountDialog = (removal, props = {}) =>
    mount('grampsjs-ref-details', {
      removal,
      dialogTitle: 'Are you sure?',
      intro: 'About this row.',
      summary: 'Twin Falls',
      notes: ['n1'],
      ...props,
    })

  const paragraphs = dialog =>
    [...dialog.renderRoot.querySelectorAll('p.intro')].map(p =>
      p.textContent.trim()
    )

  const buttonLabels = dialog =>
    [...dialog.renderRoot.querySelectorAll('md-text-button')].map(button =>
      button.textContent.trim()
    )

  it('shows the row and says that citations and notes are kept', async () => {
    const dialog = await mountDialog(true)
    expect(paragraphs(dialog)).to.deep.equal([
      'This will be removed from the list:',
      'Citations and notes listed below will be unlinked.',
    ])
    expect(
      dialog.renderRoot
        .querySelector('md-list.participant md-list-item')
        .textContent.trim()
    ).toBe('Twin Falls')
  })

  it('says that attributes are deleted', async () => {
    const attributes = [{_class: 'Attribute', type: 'Age', value: '30'}]
    const only = await mountDialog(true, {attributes, notes: []})
    expect(paragraphs(only)[1]).toBe('Attributes listed below will be deleted.')
    const both = await mountDialog(true, {attributes})
    expect(paragraphs(both)[1]).toBe(
      'Attributes listed below will be deleted. ' +
        'Citations and notes listed below will be unlinked.'
    )
  })

  it('offers to cancel or remove', async () => {
    const dialog = await mountDialog(true)
    expect(buttonLabels(dialog)).to.deep.equal(['Cancel', 'Remove'])
    const events = []
    dialog.addEventListener('object:cancel', () => events.push('cancel'))
    dialog.addEventListener('ref-details:remove', () => events.push('remove'))
    const [cancel, remove] =
      dialog.renderRoot.querySelectorAll('md-text-button')
    cancel.click()
    remove.click()
    expect(events).to.deep.equal(['cancel', 'remove'])
  })

  it('does not link to the citations and notes', async () => {
    const removal = await mountDialog(true)
    const details = await mountDialog(false)
    const list = dialog =>
      dialog.renderRoot.querySelector('grampsjs-search-result-list')
    expect(list(removal).linked).toBe(false)
    expect(list(details).linked).toBe(true)
  })

  it('is left as it was without removal', async () => {
    const dialog = await mountDialog(false)
    expect(paragraphs(dialog)).to.deep.equal(['About this row.'])
    expect(buttonLabels(dialog)).to.deep.equal(['Close'])
  })
})
