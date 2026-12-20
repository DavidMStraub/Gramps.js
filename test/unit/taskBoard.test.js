import {describe, it, expect} from 'vitest'
import {
  compareBoardTasks,
  groupTaskList,
  isGroupedSort,
  collapseKey,
  groupTasksByStatus,
  hideOldDoneTasks,
  isOldDone,
} from '../../src/taskBoard.js'
import {visibleTaskTags} from '../../src/taskConstants.js'

const DAY = 24 * 60 * 60
// a fixed time in milliseconds
const NOW = 1_800_000_000_000

function task(handle, {status, priority, change = 0} = {}) {
  const attributes = []
  if (status !== undefined) {
    attributes.push({type: 'Status', value: status})
  }
  if (priority !== undefined) {
    attributes.push({type: 'Priority', value: priority})
  }
  return {handle, change, attribute_list: attributes}
}

const handles = tasks => tasks.map(t => t.handle)

describe('groupTasksByStatus', () => {
  it('has a column for each status in order, also empty ones', () => {
    const columns = groupTasksByStatus([task('a', {status: 'Done'})])
    expect(columns.map(c => c.status)).toEqual([
      'Open',
      'In Progress',
      'Blocked',
      'Done',
    ])
    expect(handles(columns[3].tasks)).toEqual(['a'])
    expect(columns[0].tasks).toEqual([])
  })

  it('puts other statuses and missing ones before Done', () => {
    const columns = groupTasksByStatus([
      task('a', {status: 'Waiting'}),
      task('b'),
      task('c', {status: 'Open'}),
    ])
    expect(columns.map(c => c.status)).toEqual([
      'Open',
      'In Progress',
      'Blocked',
      'Waiting',
      '',
      'Done',
    ])
    expect(handles(columns[3].tasks)).toEqual(['a'])
    expect(handles(columns[4].tasks)).toEqual(['b'])
  })

  it('sorts a column by priority, then by last change', () => {
    const columns = groupTasksByStatus([
      task('low', {status: 'Open', priority: '9', change: 50}),
      task('none', {status: 'Open', change: 90}),
      task('high-old', {status: 'Open', priority: '1', change: 10}),
      task('high-new', {status: 'Open', priority: '1', change: 20}),
      task('medium', {status: 'Open', priority: '5', change: 5}),
    ])
    expect(handles(columns[0].tasks)).toEqual([
      'high-new',
      'high-old',
      'medium',
      'low',
      'none',
    ])
  })
})

describe('groupTaskList', () => {
  it('keeps the order of the tasks and leaves out empty groups', () => {
    const groups = groupTaskList([
      task('low', {status: 'Open', priority: '9'}),
      task('high', {status: 'Open', priority: '1'}),
      task('w', {status: 'Waiting'}),
      task('d', {status: 'Done'}),
    ])
    expect(groups.map(g => g.key)).toEqual(['Open', 'Waiting', 'Done'])
    expect(handles(groups[0].tasks)).toEqual(['low', 'high'])
  })

  it('keeps an empty Done group while done tasks are hidden', () => {
    const tasks = [task('a', {status: 'Open'})]
    expect(groupTaskList(tasks).map(g => g.key)).toEqual(['Open'])
    expect(groupTaskList(tasks, {hiddenDone: 3}).map(g => g.key)).toEqual([
      'Open',
      'Done',
    ])
  })
})

describe('groupTaskList by priority', () => {
  it('groups High, Medium, Low and then tasks without priority', () => {
    const groups = groupTaskList(
      [
        task('none', {}),
        task('low', {priority: '9'}),
        task('high', {priority: '1'}),
        task('high2', {priority: '3'}),
        task('odd', {priority: 'abc'}),
      ],
      {by: 'priority'}
    )
    expect(groups.map(g => g.key)).toEqual(['High', 'Low', ''])
    expect(groups.map(g => g.label)).toEqual(['High', 'Low', 'None'])
    expect(handles(groups[0].tasks)).toEqual(['high', 'high2'])
    expect(handles(groups[2].tasks)).toEqual(['none', 'odd'])
    expect(groups[0].icon.path).toBeTruthy()
    expect(groups[2].icon.path).toBeTruthy()
  })

  it('never keeps empty priority groups', () => {
    expect(groupTaskList([], {by: 'priority', hiddenDone: 2})).toEqual([])
  })
})

describe('isGroupedSort', () => {
  it('groups by status and priority only', () => {
    expect(isGroupedSort('status')).toBe(true)
    expect(isGroupedSort('priority')).toBe(true)
    expect(isGroupedSort('title')).toBe(false)
    expect(isGroupedSort('change')).toBe(false)
  })

  it('keeps the collapsed groups of each grouping apart', () => {
    expect(collapseKey('status', 'Open')).not.toBe(
      collapseKey('priority', 'Open')
    )
  })
})

describe('compareBoardTasks', () => {
  it('sorts non-numeric priorities last', () => {
    const tasks = [task('x', {priority: 'abc'}), task('y', {priority: '9'})]
    expect(handles(tasks.sort(compareBoardTasks))).toEqual(['y', 'x'])
  })
})

describe('hiding old done tasks', () => {
  const recent = task('recent', {status: 'Done', change: NOW / 1000 - DAY})
  const old = task('old', {status: 'Done', change: NOW / 1000 - 20 * DAY})
  const oldOpen = task('oldOpen', {status: 'Open', change: 0})

  it('finds done tasks changed before the cutoff', () => {
    expect(isOldDone(old, 14, NOW)).toBe(true)
    expect(isOldDone(old, 30, NOW)).toBe(false)
    expect(isOldDone(recent, 14, NOW)).toBe(false)
    expect(isOldDone(oldOpen, 14, NOW)).toBe(false)
  })

  it('keeps a task changed exactly at the cutoff', () => {
    const edge = task('edge', {status: 'Done', change: NOW / 1000 - 7 * DAY})
    expect(isOldDone(edge, 7, NOW)).toBe(false)
  })

  it('hides old done tasks and counts them', () => {
    const tasks = [recent, old, oldOpen]
    expect(hideOldDoneTasks(tasks, {hide: true, days: 14}, NOW)).toEqual({
      tasks: [recent, oldOpen],
      hidden: 1,
    })
  })

  it('hides nothing when switched off', () => {
    const tasks = [recent, old]
    expect(hideOldDoneTasks(tasks, {hide: false, days: 14}, NOW)).toEqual({
      tasks,
      hidden: 0,
    })
  })
})

describe('a done task without a change time', () => {
  it('is never hidden', () => {
    const {change, ...noChange} = task('x', {status: 'Done'})
    expect(isOldDone(noChange, 1, NOW)).toBe(false)
  })
})

describe('visibleTaskTags', () => {
  const tagged = names => ({extended: {tags: names.map(name => ({name}))}})
  const names = task => visibleTaskTags(task).map(t => t.name)

  it('leaves out only the ToDo tag', () => {
    expect(names(tagged(['ToDo', 'Archive', 'Letters']))).toEqual([
      'Archive',
      'Letters',
    ])
  })

  it('copes with tasks without tags', () => {
    expect(visibleTaskTags({})).toEqual([])
  })
})
