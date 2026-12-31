import {describe, it, expect, beforeEach, afterEach, vi} from 'vitest'
import {createHost} from '../../src/plugins/host.js'
import '../../src/components/GrampsjsPluginObjectPicker.js'

const appState = {
  i18n: {lang: 'en', strings: {}},
  apiGet: vi.fn(async () => ({data: []})),
}

const host = createHost('a')
let picker
let open

const dialog = () =>
  picker.renderRoot.querySelector('grampsjs-object-picker-dialog')

const opened = () => vi.waitFor(() => expect(open).toHaveBeenCalled())

const select = detail =>
  dialog().dispatchEvent(new CustomEvent('select-object:selected', {detail}))

// as the Material dialog does, however it was closed
const close = () =>
  dialog()
    .renderRoot.querySelector('md-dialog')
    .dispatchEvent(new Event('closed'))

beforeEach(async () => {
  open = vi
    .spyOn(
      window.customElements.get('grampsjs-object-picker-dialog').prototype,
      'open'
    )
    .mockImplementation(() => {})
  picker = document.createElement('grampsjs-plugin-object-picker')
  picker.appState = appState
  document.body.appendChild(picker)
  await picker.updateComplete
})

afterEach(() => {
  picker.remove()
  vi.restoreAllMocks()
})

describe('host.pickObject()', () => {
  it('resolves to the picked object once the dialog is closed', async () => {
    const done = vi.fn()
    const result = host.pickObject({
      types: ['person', 'family'],
      exclude: ['h0'],
      query: 'Smith',
    })
    result.then(done)
    await opened()
    expect(open).toHaveBeenCalledWith('Smith')
    expect(dialog().objectType).toBe('person,family')
    expect(dialog().excludeHandles).toEqual(['h0'])
    const object = {handle: 'h1', gramps_id: 'I1'}
    select({object_type: 'person', handle: 'h1', object, score: 1})
    await new Promise(resolve => setTimeout(resolve))
    expect(done).not.toHaveBeenCalled()
    close()
    expect(await result).toEqual({type: 'person', handle: 'h1', object})
  })

  it('resolves to null when the user picks nothing', async () => {
    const result = host.pickObject()
    await opened()
    expect(dialog().objectType).toBe('')
    close()
    expect(await result).toBeNull()
  })

  it('can be called again, starting anew', async () => {
    const first = host.pickObject({types: ['person']})
    await opened()
    const firstDialog = dialog()
    select({object_type: 'person', object: {handle: 'h1'}})
    close()
    expect((await first).handle).toBe('h1')
    open.mockClear()
    const second = host.pickObject({types: ['place']})
    await opened()
    expect(dialog()).not.toBe(firstDialog)
    close()
    expect(await second).toBeNull()
  })

  it('opens one dialog at a time', async () => {
    const first = host.pickObject()
    await opened()
    expect(await host.pickObject()).toBeNull()
    expect(open).toHaveBeenCalledTimes(1)
    close()
    await first
  })

  it('resolves to null without the app', async () => {
    picker.remove()
    expect(await host.pickObject()).toBeNull()
  })
})
