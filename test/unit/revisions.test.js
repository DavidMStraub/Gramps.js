import {describe, it, expect, vi} from 'vitest'
import {render} from 'lit'
import {
  groupByDay,
  countChanges,
  endOfDay,
} from '../../src/views/GrampsjsViewRevisions.js'
import '../../src/views/GrampsjsViewRevision.js'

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
