import {describe, it, expect, vi} from 'vitest'
import {render} from 'lit'
import {
  groupByDay,
  countChanges,
  endOfDay,
} from '../../src/views/GrampsjsViewRevisions.js'
import '../../src/views/GrampsjsViewRevision.js'
import '../../src/components/GrampsjsHistoryUserSelect.js'

const at = (y, m, d, h = 12) => ({
  id: `${y}-${m}-${d}-${h}`,
  timestamp: new Date(y, m, d, h).getTime() / 1000,
})

describe('revisions: day groups', () => {
  it('groups consecutive transactions of the same local day', () => {
    const txns = [
      at(2026, 10, 13, 23),
      at(2026, 10, 13, 0),
      at(2026, 10, 12, 18),
      at(2025, 10, 12, 18),
    ]
    const groups = groupByDay(txns)
    expect(groups.map(g => g.transactions.map(t => t.id))).toEqual([
      ['2026-10-13-23', '2026-10-13-0'],
      ['2026-10-12-18'],
      ['2025-10-12-18'],
    ])
    expect(groups[0].date.getDate()).toBe(13)
  })

  it('returns no groups for no transactions', () => {
    expect(groupByDay([])).toEqual([])
  })
})

describe('revisions: change counts', () => {
  it('counts changes per object class and change type', () => {
    expect(
      countChanges([
        {obj_class: 'Person', trans_type: 0},
        {obj_class: 'Person', trans_type: 0},
        {obj_class: 'Event', trans_type: 1},
      ])
    ).toEqual({Person_0: 2, Event_1: 1})
  })

  it('handles missing changes', () => {
    expect(countChanges(undefined)).toEqual({})
  })
})

describe('revisions: end of day', () => {
  it('returns the local midnight after the given day', () => {
    expect(endOfDay('2026-03-14')).toBe(new Date(2026, 2, 15).getTime() / 1000)
  })

  it('rolls over month and year ends', () => {
    expect(endOfDay('2025-12-31')).toBe(new Date(2026, 0, 1).getTime() / 1000)
  })

  it('returns null for an empty or malformed value', () => {
    expect(endOfDay('')).toBeNull()
    expect(endOfDay(undefined)).toBeNull()
    expect(endOfDay('14.03.2026')).toBeNull()
  })
})

describe('revisions: list', () => {
  it('shows "None" when no revisions match', async () => {
    const view = document.createElement('grampsjs-view-revisions')
    view.appState = {
      i18n: {lang: 'en', strings: {}},
      // the API's X-Total-Count header, as apiGet passes it on
      apiGet: vi.fn().mockResolvedValue({data: [], total_count: '0'}),
    }
    await view._fetchData()
    expect(view._totalCount).toBe(0)
    const root = document.createElement('div')
    render(view.render(), root, {host: view})
    expect(root.querySelector('p.none')?.textContent).toBe('None')
  })
})

describe('revisions: undo', () => {
  // A revision page whose undo check resolves only when `resolve` is called
  function revisionView() {
    const view = document.createElement('grampsjs-view-revision')
    let resolve
    view.appState = {
      i18n: {lang: 'en', strings: {}},
      apiGet: vi.fn().mockReturnValue(
        new Promise(_resolve => {
          resolve = _resolve
        })
      ),
    }
    view.transactionId = 5
    return {view, resolve: value => resolve(value)}
  }

  it('asks to confirm the undo of the revision that was checked', async () => {
    const {view, resolve} = revisionView()
    const click = view._handleUndoClick()
    resolve({data: {can_undo_without_force: false}})
    await click
    expect(view.appState.apiGet).toHaveBeenCalledWith(
      '/api/transactions/history/5/undo'
    )
    expect(view._undoDialogOpen).toBe(true)
    expect(view._forceRequired).toBe(true)
  })

  it('does not ask after moving to another revision meanwhile', async () => {
    const {view, resolve} = revisionView()
    const click = view._handleUndoClick()
    view.transactionId = 6
    resolve({data: {can_undo_without_force: false}})
    await click
    expect(view._undoDialogOpen).toBeFalsy()
    expect(view._undoInProgress).toBe(false)
  })
})

const dbInfo = version => ({gramps_webapi: {version}})

function listView(version = '3.27.0') {
  const view = document.createElement('grampsjs-view-revisions')
  view.appState = {
    i18n: {lang: 'en', strings: {}},
    dbInfo: dbInfo(version),
    apiGet: vi.fn().mockResolvedValue({data: [], total_count: '0'}),
  }
  return view
}

function renderInto(element, template) {
  const root = document.createElement('div')
  render(template, root, {host: element})
  return root
}

describe('revisions: user filter in the list', () => {
  it('offers the filter from API 3.27 on', () => {
    const view = listView()
    expect(
      renderInto(view, view.render()).querySelector(
        'grampsjs-history-user-select'
      )
    ).not.toBeNull()
    const old = listView('3.26.2')
    expect(
      renderInto(old, old.render()).querySelector(
        'grampsjs-history-user-select'
      )
    ).toBeNull()
  })

  it('asks for the selected user only', async () => {
    const view = listView()
    await view._fetchData()
    expect(view.appState.apiGet).toHaveBeenLastCalledWith(
      '/api/transactions/history/?sort=-id&page=1&pagesize=20'
    )
    view._handleUserChange({detail: {value: 'alice'}})
    await Promise.resolve()
    expect(view.appState.apiGet).toHaveBeenLastCalledWith(
      '/api/transactions/history/?sort=-id&page=1&pagesize=20&user=alice'
    )
  })

  it('combines the user with the date', async () => {
    const view = listView()
    view._date = '2026-03-14'
    view._user = 'alice'
    await view._fetchData()
    const before = new Date(2026, 2, 15).getTime() / 1000
    expect(view.appState.apiGet).toHaveBeenLastCalledWith(
      `/api/transactions/history/?sort=-id&page=1&pagesize=20&before=${before}&user=alice`
    )
  })

  it('goes back to the first page', () => {
    const view = listView()
    view._page = 3
    view._handleUserChange({detail: {value: 'alice'}})
    expect(view._page).toBe(1)
    expect(view._user).toBe('alice')
  })

  it('loads the users again when the history changed', async () => {
    const view = listView()
    view.active = true
    document.body.appendChild(view)
    await view.updateComplete
    const select = view.renderRoot.querySelector('grampsjs-history-user-select')
    const refresh = vi.spyOn(select, 'refresh')
    view.handleUpdateStaleData()
    expect(refresh).toHaveBeenCalled()
    view.remove()
  })
})

describe('revisions: user select', () => {
  async function userSelect(users, value = '') {
    const el = document.createElement('grampsjs-history-user-select')
    el.appState = {
      i18n: {lang: 'en', strings: {}},
      apiGet: vi.fn().mockResolvedValue({data: users}),
    }
    el.value = value
    document.body.appendChild(el)
    await el.updateComplete
    await el.appState.apiGet.mock.results[0].value
    await el.updateComplete
    return el
  }

  const alice = {name: 'alice', full_name: 'Alice A.'}
  const bob = {name: 'bob', full_name: null}

  it('lists the users who made changes', async () => {
    const el = await userSelect([alice, bob])
    expect(el.appState.apiGet).toHaveBeenCalledWith(
      '/api/transactions/history/users/'
    )
    const options = [...el.shadowRoot.querySelectorAll('md-select-option')]
    expect(options.map(option => option.value)).toEqual(['', 'alice', 'bob'])
    expect(options.map(option => option.textContent.trim())).toEqual([
      'All users',
      'Alice A.',
      'bob',
    ])
    el.remove()
  })

  it('stays hidden with a single user', async () => {
    const el = await userSelect([alice])
    expect(el.shadowRoot.querySelector('md-outlined-select')).toBeNull()
    el.remove()
  })

  it('stays visible while a user is selected', async () => {
    const el = await userSelect([alice], 'alice')
    expect(el.shadowRoot.querySelector('md-outlined-select')).not.toBeNull()
    el.remove()
  })

  it('shows users who made their first change later', async () => {
    const el = await userSelect([alice])
    el.appState.apiGet.mockResolvedValue({data: [alice, bob]})
    await el.refresh()
    await el.updateComplete
    expect(el.shadowRoot.querySelector('md-outlined-select')).not.toBeNull()
    el.remove()
  })

  it('reports a failed user list', async () => {
    const handler = vi.fn()
    document.addEventListener('grampsjs:error', handler)
    const el = document.createElement('grampsjs-history-user-select')
    el.appState = {
      i18n: {lang: 'en', strings: {}},
      apiGet: vi.fn().mockResolvedValue({error: 'Network error'}),
    }
    document.body.appendChild(el)
    await el.updateComplete
    await el.appState.apiGet.mock.results[0].value
    expect(handler.mock.calls[0][0].detail).toEqual({message: 'Network error'})
    document.removeEventListener('grampsjs:error', handler)
    el.remove()
  })

  it('reports the selected user', async () => {
    const el = await userSelect([alice, bob])
    const handler = vi.fn()
    el.addEventListener('history-user:changed', handler)
    el._handleChange({target: {value: 'bob'}})
    expect(handler.mock.calls[0][0].detail).toEqual({value: 'bob'})
    el.remove()
  })
})
