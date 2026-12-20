/*
The board of the task list, with one column per status, and the hiding of
tasks that have been done for a while
*/

import {mdiMinus} from '@mdi/js'
import {
  PRIORITY_ICONS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  priorityLabel,
  statusIcon,
  taskAttribute,
} from './taskConstants.js'

const DAY = 24 * 60 * 60

// The defaults of the task list settings, which are stored per tree as
// `tasks` in the app settings: the view, 'list' or 'board', whether done
// tasks are hidden after the given number of days, and the groups collapsed
// in the list, as `<grouping>:<group>`, e.g. `status:Open`
export const DEFAULT_TASK_SETTINGS = {
  view: 'list',
  hideDone: true,
  hideDoneDays: 14,
  collapsed: [],
}

// the choices of the number of days after which done tasks are hidden
export const HIDE_DONE_DAYS = [7, 14, 30]

// Gramps priorities run from 0 to 9, so this sorts after all of them
const NO_PRIORITY = 10

function priorityRank(task) {
  const priority = taskAttribute(task, 'Priority')
  return priorityLabel(priority) ? Number(priority) : NO_PRIORITY
}

// Highest priority first, then the latest changed first
export function compareBoardTasks(a, b) {
  return priorityRank(a) - priorityRank(b) || (b.change ?? 0) - (a.change ?? 0)
}

// The columns of the board, as [{status, tasks}]: one per status of
// TASK_STATUSES, even if empty, and one per other status of the tasks, in
// the order they first appear, before Done. Tasks without a status get a
// column with the status ''. With `sort: false`, the tasks keep their order.
export function groupTasksByStatus(tasks, {sort = true} = {}) {
  const groups = new Map(TASK_STATUSES.map(status => [status, []]))
  for (const task of tasks) {
    const status = taskAttribute(task, 'Status') ?? ''
    if (!groups.has(status)) {
      groups.set(status, [])
    }
    groups.get(status).push(task)
  }
  const statuses = [...groups.keys()].filter(status => status !== 'Done')
  return [...statuses, 'Done'].map(status => ({
    status,
    tasks: sort
      ? [...groups.get(status)].sort(compareBoardTasks)
      : groups.get(status),
  }))
}

// How the list groups its tasks, per sort key. A sort key without an
// entry leaves the list ungrouped. Each grouping has:
// - `keyOf(task)`: the group of a task
// - `order`: the groups first, `tail`: the groups last; any other group
//   comes between them, in the order the tasks have it
// - `label(key)`: the untranslated label, `icon(key)`: {path, color}
// - `keep(key, {hiddenDone})`: whether an empty group stays
export const TASK_LIST_GROUPINGS = {
  status: {
    keyOf: task => taskAttribute(task, 'Status') ?? '',
    order: TASK_STATUSES.filter(status => status !== 'Done'),
    tail: ['Done'],
    label: status => status || 'Unknown',
    icon: status => statusIcon(status, {solid: true}),
    // Done stays while done tasks are hidden, as it offers to show them
    keep: (status, {hiddenDone}) => status === 'Done' && hiddenDone > 0,
  },
  priority: {
    keyOf: task => priorityLabel(taskAttribute(task, 'Priority')),
    order: TASK_PRIORITIES.map(({label}) => label),
    tail: [''],
    label: priority => priority || 'None',
    icon: priority => PRIORITY_ICONS[priority] ?? {path: mdiMinus},
    keep: () => false,
  },
}

// whether the list sorted by `sortKey` shows groups
export function isGroupedSort(sortKey) {
  return Object.hasOwn(TASK_LIST_GROUPINGS, sortKey)
}

// The key under which the collapsed state of a group is stored, separate
// per grouping
export function collapseKey(by, key) {
  return `${by}:${key}`
}

// The groups of the list sorted by `by`, as [{key, label, icon, tasks}],
// with the tasks in their order. Empty groups are left out unless the
// grouping keeps them.
export function groupTaskList(tasks, {by = 'status', hiddenDone = 0} = {}) {
  const grouping = TASK_LIST_GROUPINGS[by]
  if (!grouping) {
    return []
  }
  const groups = new Map(grouping.order.map(key => [key, []]))
  const tail = new Map(grouping.tail.map(key => [key, []]))
  for (const task of tasks) {
    const key = grouping.keyOf(task)
    const target = tail.has(key) ? tail : groups
    if (!target.has(key)) {
      target.set(key, [])
    }
    target.get(key).push(task)
  }
  return [...groups, ...tail]
    .filter(
      ([key, list]) => list.length > 0 || grouping.keep(key, {hiddenDone})
    )
    .map(([key, list]) => ({
      key,
      label: grouping.label(key),
      icon: grouping.icon(key),
      tasks: list,
    }))
}

// Whether a task is done and was last changed more than `days` days before
// `now`, a time in milliseconds. Gramps stores `change` in seconds; a task
// without it is never old.
export function isOldDone(task, days, now = Date.now()) {
  return (
    taskAttribute(task, 'Status') === 'Done' &&
    typeof task.change === 'number' &&
    task.change < now / 1000 - days * DAY
  )
}

// Splits the tasks into the shown ones and the number of hidden ones: done
// tasks last changed more than `days` days ago are hidden if `hide` is set
export function hideOldDoneTasks(tasks, {hide, days}, now = Date.now()) {
  if (!hide) {
    return {tasks, hidden: 0}
  }
  const shown = tasks.filter(task => !isOldDone(task, days, now))
  return {tasks: shown, hidden: tasks.length - shown.length}
}
