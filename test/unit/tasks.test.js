import {describe, it, expect, afterEach, vi} from 'vitest'
import '../../src/components/GrampsjsTasks.js'
import {GrampsjsViewTasks} from '../../src/views/GrampsjsViewTasks.js'
import {fireEvent} from '../../src/util.js'
import {
  filterTasks,
  priorityLabel,
  shortTaskAge,
  sortTasks,
  taskStatusFilter,
} from '../../src/taskConstants.js'

// tippy.js cannot find the tooltip targets in happy-dom
vi.mock('tippy.js', () => ({default: () => ({setContent() {}})}))

// The filter bar holds Material form fields, which need ElementInternals
// that happy-dom does not implement. Its slotted buttons stay in the list.
vi.mock('../../src/components/GrampsjsFilters.js', () => {
  customElements.define('grampsjs-filters', class extends HTMLElement {})
  return {}
})

// The Material menus animate opening, which happy-dom does not implement.
if (!HTMLElement.prototype.animate) {
  HTMLElement.prototype.animate = function animate() {
    return {
      addEventListener() {},
      cancel() {},
      finished: Promise.resolve(),
    }
  }
}

// The Material checkboxes call attachInternals(), which happy-dom does not
// implement.
if (!HTMLElement.prototype.attachInternals) {
  HTMLElement.prototype.attachInternals = function attachInternals() {
    return {setFormValue() {}, setValidity() {}}
  }
}

function task(handle, {status, priority, title, change} = {}) {
  const attributes = []
  if (status !== undefined) attributes.push({type: 'Status', value: status})
  if (priority !== undefined) {
    attributes.push({type: 'Priority', value: priority})
  }
  return {
    handle,
    gramps_id: `S${handle}`,
    title: title ?? `Task ${handle}`,
    change,
    attribute_list: attributes,
    extended: {tags: []},
  }
}

describe('priorityLabel', () => {
  it('maps numbers below, at and above 5', () => {
    expect(priorityLabel('1')).toBe('High')
    expect(priorityLabel('4')).toBe('High')
    expect(priorityLabel('5')).toBe('Medium')
    expect(priorityLabel('6')).toBe('Low')
    expect(priorityLabel('9')).toBe('Low')
  })

  it('has no label for a missing or non-numeric priority', () => {
    expect(priorityLabel(undefined)).toBe('')
    expect(priorityLabel('')).toBe('')
    expect(priorityLabel('urgent')).toBe('')
  })
})

describe('sortTasks', () => {
  const handles = tasks => sortTasks(tasks).map(t => t.handle)

  it('sorts by status with unknown statuses before Done', () => {
    expect(
      handles([
        task('done', {status: 'Done'}),
        task('waiting', {status: 'Waiting'}),
        task('none'),
        task('blocked', {status: 'Blocked'}),
        task('open', {status: 'Open'}),
        task('progress', {status: 'In Progress'}),
      ])
    ).toEqual(['open', 'progress', 'blocked', 'waiting', 'none', 'done'])
  })

  it('sorts by priority within a status, missing priorities last', () => {
    expect(
      handles([
        task('none', {status: 'Open'}),
        task('low', {status: 'Open', priority: '9'}),
        task('high', {status: 'Open', priority: '1'}),
        task('medium', {status: 'Open', priority: '5'}),
        task('odd', {status: 'Open', priority: 'x'}),
      ])
    ).toEqual(['high', 'medium', 'low', 'none', 'odd'])
  })

  it('sorts by priority, then by status', () => {
    expect(
      sortTasks(
        [
          task('none', {status: 'Open'}),
          task('lowOpen', {status: 'Open', priority: '9'}),
          task('highDone', {status: 'Done', priority: '1'}),
          task('highOpen', {status: 'Open', priority: '1'}),
        ],
        'priority'
      ).map(t => t.handle)
    ).toEqual(['highOpen', 'highDone', 'lowOpen', 'none'])
  })

  it('sorts by title and by last change, newest first', () => {
    const tasks = [
      task('b', {title: 'beta', change: 1}),
      task('none', {title: 'Gamma'}),
      task('a', {title: 'Alpha', change: 3}),
    ]
    expect(sortTasks(tasks, 'title', 'en').map(t => t.handle)).toEqual([
      'a',
      'b',
      'none',
    ])
    expect(sortTasks(tasks, 'change').map(t => t.handle)).toEqual([
      'a',
      'b',
      'none',
    ])
  })

  it('keeps the order of tasks that tie', () => {
    expect(
      handles([
        task('b', {status: 'Open', priority: '5'}),
        task('a', {status: 'Open', priority: '5'}),
      ])
    ).toEqual(['b', 'a'])
  })
})

describe('filterTasks', () => {
  const tasks = [
    task('open', {status: 'Open', priority: '1'}),
    task('blocked', {status: 'Blocked', priority: '9'}),
    task('done', {status: 'Done', priority: '2'}),
    task('none'),
  ]
  const status = value => ({name: 'Status', values: [value]})
  const priority = value => ({name: 'Priority', values: [value]})
  const handles = rules => filterTasks(tasks, rules).map(t => t.handle)

  it('keeps every task without rules', () => {
    expect(handles([])).toEqual(['open', 'blocked', 'done', 'none'])
  })

  it('keeps tasks with any of the statuses', () => {
    expect(handles([status('Open'), status('Blocked')])).toEqual([
      'open',
      'blocked',
    ])
  })

  it('keeps tasks with any of the priorities and any of the statuses', () => {
    expect(handles([priority('High')])).toEqual(['open', 'done'])
    expect(handles([priority('High'), status('Done')])).toEqual(['done'])
  })

  it('has rules the filter panel can show', () => {
    const section = taskStatusFilter(s => s)
    expect(section.local).toBe(true)
    expect(section.entries.map(e => e.rule)).toEqual([
      status('Open'),
      status('In Progress'),
      status('Blocked'),
      status('Done'),
    ])
  })
})

const mounted = []

function appStateFor({canEdit = true, settings = {}} = {}) {
  return {
    i18n: {lang: 'en', strings: {}},
    permissions: {canEdit, canAdd: canEdit},
    settings,
    updateSettings: vi.fn(),
  }
}

async function mount(props) {
  const el = document.createElement('grampsjs-tasks')
  Object.assign(el, {appState: appStateFor(), ...props})
  // like the app, replaces the app state when settings change
  el.appState.updateSettings = vi.fn(changes => {
    const {appState} = el
    el.appState = {...appState, settings: {...appState.settings, ...changes}}
  })
  el.updates = []
  el.addEventListener('tasks:update-attribute', e => el.updates.push(e.detail))
  document.body.appendChild(el)
  mounted.push(el)
  await el.updateComplete
  return el
}

afterEach(() => {
  mounted.splice(0).forEach(el => el.remove())
})

const $ = (el, selector) => el.shadowRoot.querySelector(selector)
const $$ = (el, selector) => [...el.shadowRoot.querySelectorAll(selector)]
const layoutButton = (el, value) => $(el, `#btn-view-${value}`)
const rows = el => $$(el, '.task-item')
const rowCheckbox = (el, index) => rows(el)[index].querySelector('md-checkbox')

async function check(el, index) {
  rowCheckbox(el, index).dispatchEvent(new Event('change'))
  await el.updateComplete
}

describe('GrampsjsTasks', () => {
  const data = [task('a'), task('b'), task('c', {status: 'Done'})]

  it('links the titles to the tasks', async () => {
    const el = await mount({data})
    const link = $(el, '.task-item a')
    expect(link.getAttribute('href')).toBe('/task/Sa')
    expect(link.textContent).toBe('Task a')
  })

  it('opens a task by clicking its row, also inside a link', async () => {
    const link = document.createElement('a')
    document.body.appendChild(link)
    const el = await mount({data})
    link.appendChild(el)
    await el.updateComplete
    const paths = []
    el.addEventListener('nav', e => paths.push(e.detail.path))
    $$(el, '.task-item .status-icon')[1].click()
    expect(paths).toEqual(['task/Sb'])
  })

  it('leaves clicks on the title to the link', async () => {
    const el = await mount({data})
    const paths = []
    el.addEventListener('nav', e => paths.push(e.detail.path))
    $(el, '.task-item a').addEventListener('click', e => e.preventDefault())
    $(el, '.task-item a').click()
    expect(paths).toEqual([])
  })

  it('offers selection only to editors', async () => {
    const el = await mount({data, appState: appStateFor({canEdit: false})})
    expect($(el, 'md-checkbox')).toBeNull()
    expect($(el, '.batch-toolbar')).toBeNull()
  })

  it('shows a checkbox on every row and the bulk actions to editors', async () => {
    const el = await mount({data})
    expect($$(el, '.task-item md-checkbox')).toHaveLength(3)
    const actions = $$(el, '.batch-actions md-outlined-button')
    expect(actions).toHaveLength(2)
    expect(actions.every(button => button.disabled)).toBe(true)
  })

  it('selects with the checkbox and shows a partial select-all', async () => {
    const el = await mount({data})
    await check(el, 1)
    expect(el._selectedHandles).toEqual(['b'])
    const all = $(el, '.batch-toolbar md-checkbox')
    expect(all.indeterminate).toBe(true)
    expect(all.checked).toBe(false)
    expect(rows(el)[1].classList.contains('selected')).toBe(true)
    const actions = $$(el, '.batch-actions md-outlined-button')
    expect(actions.some(button => button.disabled)).toBe(false)
  })

  it('shows the icons of the priorities and statuses in the menus', async () => {
    const el = await mount({data})
    const icons = id =>
      $$(el, `#${id}-menu md-menu-item grampsjs-icon[slot="start"]`)
    expect(icons('prio')).toHaveLength(3)
    expect(icons('status')).toHaveLength(4)
    expect(icons('status')[3].getAttribute('color')).toBe(
      'var(--grampsjs-task-done-solid)'
    )
  })

  it('leaves clicks on the checkbox to the checkbox', async () => {
    const el = await mount({data})
    const paths = []
    el.addEventListener('nav', e => paths.push(e.detail.path))
    rowCheckbox(el, 0).click()
    expect(paths).toEqual([])
  })

  it('selects all, then none', async () => {
    const el = await mount({data})
    await check(el, 0)
    el._handleSelectAll()
    expect(el._selectedHandles).toEqual(['a', 'b', 'c'])
    el._handleSelectAll()
    expect(el._selectedHandles).toEqual([])
  })

  it('lists the tasks with the filtered status and selects only them', async () => {
    const el = await mount({data})
    el._localFilters = [{name: 'Status', values: ['Done']}]
    await el.updateComplete
    expect(rows(el).map(row => row.querySelector('a').textContent)).toEqual([
      'Task c',
    ])
    el._handleSelectAll()
    expect(el._selectedHandles).toEqual(['c'])
  })

  it('deselects the tasks a filter hides', async () => {
    const el = await mount({data})
    await check(el, 0)
    await check(el, 2)
    el._localFilters = [{name: 'Status', values: ['Done']}]
    await el.updateComplete
    expect(el._selectedHandles).toEqual(['c'])
  })

  it('marks the sort control with an icon', async () => {
    const el = await mount({data})
    expect(
      $(el, '.sort-control grampsjs-icon[slot="leading-icon"]')
    ).not.toBeNull()
  })

  it('says so when the filters leave no tasks', async () => {
    const el = await mount({data})
    el._localFilters = [{name: 'Priority', values: ['High']}]
    await el.updateComplete
    expect($(el, '.empty').textContent).toBe('None')
  })

  it('sorts with the selected order', async () => {
    const el = await mount({
      data: [task('a', {title: 'Zulu'}), task('b', {title: 'Alpha'})],
    })
    el._sortKey = 'title'
    await el.updateComplete
    expect(rows(el).map(row => row.querySelector('a').textContent)).toEqual([
      'Alpha',
      'Zulu',
    ])
  })

  it('sorts by title in a language with a region', async () => {
    const appState = appStateFor()
    appState.i18n.lang = 'pt_BR'
    const el = await mount({
      appState,
      data: [task('a', {title: 'Zulu'}), task('b', {title: 'Alpha'})],
    })
    el._sortKey = 'title'
    await el.updateComplete
    expect(rows(el).map(row => row.querySelector('a').textContent)).toEqual([
      'Alpha',
      'Zulu',
    ])
  })

  it('takes the status and priority filters from the filter bar', async () => {
    const el = await mount({data})
    const rules = [{name: 'Priority', values: ['Low']}]
    fireEvent($(el, 'grampsjs-filters'), 'filters:changed', {
      filters: [],
      localFilters: rules,
    })
    expect(el._localFilters).toEqual(rules)
  })

  it('updates the selected tasks after the list reloads in a new order', async () => {
    const el = await mount({data})
    await check(el, 0)
    el.data = [task('b'), task('a'), task('c')]
    await el.updateComplete
    el._updateAttribute('Status', 'Done')
    expect(el.updates).toHaveLength(1)
    expect(el.updates[0].objects.map(t => t.handle)).toEqual(['a'])
    expect(el.updates[0]).toMatchObject({key: 'Status', value: 'Done'})
    expect(el._selectedHandles).toEqual([])
  })

  it('drops selected tasks that are no longer listed', async () => {
    const el = await mount({data})
    await check(el, 0)
    await check(el, 1)
    el.data = [task('b'), task('c')]
    await el.updateComplete
    expect(el._selectedHandles).toEqual(['b'])
  })

  it('sets the status of one task from its status icon', async () => {
    const el = await mount({data})
    const paths = []
    el.addEventListener('nav', e => paths.push(e.detail.path))
    const button = $$(el, '.task-item .status-icon md-icon-button')[1]
    button.click()
    await el.updateComplete
    expect(paths).toEqual([])
    const menu = $(el, '#row-status-menu')
    expect(menu.anchorElement).toBe(button)
    const done = [...menu.querySelectorAll('md-menu-item')].find(item =>
      item.textContent.includes('Done')
    )
    done.click()
    expect(el.updates).toEqual([
      {objects: [data[1]], key: 'Status', value: 'Done'},
    ])
  })

  it('sets the priority of one task from its priority icon', async () => {
    const el = await mount({data})
    const paths = []
    el.addEventListener('nav', e => paths.push(e.detail.path))
    const button = $$(el, '.task-item .prio-icon md-icon-button')[1]
    button.click()
    await el.updateComplete
    expect(paths).toEqual([])
    const menu = $(el, '#row-priority-menu')
    expect(menu.anchorElement).toBe(button)
    const low = [...menu.querySelectorAll('md-menu-item')].find(item =>
      item.textContent.includes('Low')
    )
    low.click()
    expect(el.updates).toEqual([
      {objects: [data[1]], key: 'Priority', value: '9'},
    ])
  })

  it('shows viewers the priority icon without a button', async () => {
    const el = await mount({data, appState: appStateFor({canEdit: false})})
    expect($(el, '.prio-icon md-icon-button')).toBeNull()
    expect($(el, '#row-priority-menu')).toBeNull()
  })

  it('sets the priority of a card from its menu', async () => {
    const el = await mount({data})
    layoutButton(el, 'board').click()
    await el.updateComplete
    const board = $(el, 'grampsjs-task-board')
    await board.updateComplete
    // eslint-disable-next-line no-underscore-dangle
    board._setPriority(data[0], '1')
    expect(el.updates).toEqual([
      {objects: [data[0]], key: 'Priority', value: '1'},
    ])
  })

  it('does not update a task to the status it has', async () => {
    const el = await mount({data})
    el._setStatus(data[2], 'Done')
    expect(el.updates).toEqual([])
  })

  it('shows viewers the status icon without a button', async () => {
    const el = await mount({data, appState: appStateFor({canEdit: false})})
    expect($(el, '.status-icon md-icon-button')).toBeNull()
    expect($(el, '.status-icon grampsjs-icon')).not.toBeNull()
    expect($(el, '#row-status-menu')).toBeNull()
  })

  it('says so when there are no tasks', async () => {
    const el = await mount({data: []})
    expect($(el, '.empty').textContent).toBe('None')
  })

  it('shows nothing while the first list loads', async () => {
    const el = await mount({data: [], loading: true})
    expect($(el, '.empty')).toBeNull()
  })
})

describe('GrampsjsViewTasks filters', () => {
  function makeView() {
    const view = {
      _filters: [],
      _fetchData: vi.fn(),
      _handleFiltersChanged: GrampsjsViewTasks.prototype._handleFiltersChanged,
    }
    return view
  }
  const changed = filters => ({detail: {filters}, stopPropagation() {}})

  it('loads the tasks again only when the server filters change', () => {
    const view = makeView()
    view._handleFiltersChanged(changed([]))
    expect(view._fetchData).not.toHaveBeenCalled()
    const rules = [{name: 'MatchesTitleSubstringOf', values: ['x']}]
    view._handleFiltersChanged(changed(rules))
    view._handleFiltersChanged(changed([...rules]))
    expect(view._fetchData).toHaveBeenCalledTimes(1)
    expect(view._filters).toEqual(rules)
  })
})

describe('GrampsjsViewTasks bulk update', () => {
  // the view's state that the bulk update uses
  function makeView(results) {
    const view = {
      events: [],
      appState: {apiPut: vi.fn(async () => results.shift())},
      _handleUpdateAttribute:
        GrampsjsViewTasks.prototype._handleUpdateAttribute,
    }
    view.dispatchEvent = e => view.events.push(e)
    return view
  }

  const update = objects => ({
    detail: {objects, key: 'Status', value: 'Done'},
  })

  it('replaces the attribute of every task', async () => {
    const view = makeView([{data: {}}, {data: {}}])
    const t = task('a', {status: 'Open', priority: '1'})
    await view._handleUpdateAttribute(update([t, task('b')]))
    expect(view.appState.apiPut).toHaveBeenCalledTimes(2)
    const [url, body] = view.appState.apiPut.mock.calls[0]
    expect(url).toBe('/api/sources/a')
    expect(body.attribute_list).toEqual([
      {type: 'Priority', value: '1'},
      {_class: 'SrcAttribute', type: 'Status', value: 'Done'},
    ])
    expect(view.events.map(e => e.type)).toEqual(['db:changed'])
  })

  it('reports the first failure and still reloads', async () => {
    const view = makeView([{error: 'one'}, {data: {}}, {error: 'two'}])
    await view._handleUpdateAttribute(update([task('a'), task('b'), task('c')]))
    expect(view.appState.apiPut).toHaveBeenCalledTimes(3)
    expect(view.events.map(e => e.type)).toEqual([
      'db:changed',
      'grampsjs:error',
    ])
    expect(view.events[1].detail).toEqual({message: 'one'})
  })
})

describe('GrampsjsTasks done tasks and board', () => {
  const now = Date.now() / 1000
  const data = [
    task('a', {change: now}),
    task('old', {status: 'Done', change: now - 30 * 24 * 60 * 60}),
    task('new', {status: 'Done', change: now}),
  ]

  const tagged = {
    ...task('t', {status: 'Open', change: now - 16 * 60}),
    attribute_list: [{type: 'Status', value: 'Open'}],
    extended: {
      tags: [{name: 'ToDo'}, {name: 'Archive'}, {name: 'Letters'}],
    },
  }

  const openBoard = async options => {
    const el = await mount(options)
    layoutButton(el, 'board').click()
    await el.updateComplete
    const board = $(el, 'grampsjs-task-board')
    await board.updateComplete
    return board
  }

  it('shows tags on their own row, without ToDo', async () => {
    const board = await openBoard({data: [tagged, task('x', {change: now})]})
    const cards = [...board.shadowRoot.querySelectorAll('.card')]
    const chips = cards[0].querySelector('.card-tags grampsjs-tag-chips')
    expect(chips.data.map(t => t.name)).toEqual(['Archive', 'Letters'])
    expect(cards[0].querySelector('.card-meta grampsjs-tag-chips')).toBeNull()
    expect(cards[1].querySelector('.card-tags')).toBeNull()
  })

  it('shows the short age on the card with details in its tooltip', async () => {
    const board = await openBoard({data: [tagged]})
    const card = board.shadowRoot.querySelector('.card')
    const age = card.querySelector('.card-meta .age')
    expect(age.textContent.trim()).toBe('16 min')
    expect(age.title).toMatch(/^Last changed: 16 minutes ago · /)
  })

  it('leaves ToDo out of the tags of list rows', async () => {
    const el = await mount({data: [tagged]})
    const chips = $(el, '.task-item grampsjs-tag-chips')
    expect(chips.data.map(t => t.name)).toEqual(['Archive', 'Letters'])
  })

  it('hides old done tasks until asked to show them', async () => {
    const el = await mount({data})
    expect(rows(el)).toHaveLength(2)
    const button = $(el, '.hidden-done')
    expect(button.textContent).toContain('Show 1 older done tasks')
    button.click()
    await el.updateComplete
    expect(rows(el)).toHaveLength(3)
    expect($(el, '.hidden-done')).toBeNull()
  })

  it('switches to the board and remembers it', async () => {
    const el = await mount({data})
    layoutButton(el, 'board').click()
    await el.updateComplete
    expect(rows(el)).toHaveLength(0)
    const board = $(el, 'grampsjs-task-board')
    await board.updateComplete
    const cards = [...board.shadowRoot.querySelectorAll('.card')]
    expect(cards).toHaveLength(2)
    expect(el.appState.updateSettings).toHaveBeenCalledWith(
      {tasks: expect.objectContaining({view: 'board'})},
      true
    )
    const again = await mount({data, appState: el.appState})
    expect($(again, 'grampsjs-task-board')).not.toBeNull()
  })

  it('keeps the place of the sort control on the board', async () => {
    const el = await mount({data})
    expect($(el, '.sort-control.unused')).toBeNull()
    layoutButton(el, 'board').click()
    await el.updateComplete
    expect($(el, '.sort-control.unused')).not.toBeNull()
  })

  it('keeps a moved card in place when other app state changes', async () => {
    const el = await mount({data})
    layoutButton(el, 'board').click()
    await el.updateComplete
    const board = $(el, 'grampsjs-task-board')
    await board.updateComplete
    board._move(data[0], 'Blocked')
    el.appState = {...el.appState, activeRequests: 1}
    await el.updateComplete
    await board.updateComplete
    const columns = [...board.shadowRoot.querySelectorAll('section')]
    expect(columns[2].querySelectorAll('.card')).toHaveLength(1)
  })

  it('sets the status of a card from its menu', async () => {
    const el = await mount({data})
    layoutButton(el, 'board').click()
    await el.updateComplete
    const board = $(el, 'grampsjs-task-board')
    await board.updateComplete
    // eslint-disable-next-line no-underscore-dangle
    board._move(data[0], 'Blocked')
    await board.updateComplete
    expect(el.updates).toEqual([
      {objects: [data[0]], key: 'Status', value: 'Blocked'},
    ])
    const columns = [...board.shadowRoot.querySelectorAll('section')]
    expect(columns[2].querySelectorAll('.card')).toHaveLength(1)
  })
})

describe('GrampsjsTasks groups', () => {
  const data = [
    task('a', {status: 'Done'}),
    task('b', {status: 'Open'}),
    task('c', {status: 'Open'}),
  ]

  const headers = el =>
    $$(el, '.group-toggle').map(h => h.textContent.replace(/\s+/g, ' ').trim())

  it('groups the list by status with the number of tasks', async () => {
    const el = await mount({data})
    expect(headers(el)).toEqual(['Open 2', 'Done 1'])
  })

  it('shows the flat list for other orders', async () => {
    const el = await mount({data})
    el._sortKey = 'title'
    await el.updateComplete
    expect($$(el, '.group')).toHaveLength(0)
    expect(rows(el)).toHaveLength(3)
  })

  it('collapses a group, remembers it and leaves it out of select all', async () => {
    const el = await mount({data})
    $(el, '.group-toggle').click()
    await el.updateComplete
    expect(rows(el)).toHaveLength(1)
    el._handleSelectAll()
    expect(el._selectedHandles).toEqual(['a'])
    const again = await mount({data, appState: el.appState})
    expect(rows(again)).toHaveLength(1)
  })

  it('groups the list by priority, collapsed apart from the statuses', async () => {
    const tasks = [
      task('h', {status: 'Open', priority: '1'}),
      task('l', {status: 'Open', priority: '9'}),
      task('n', {status: 'Open'}),
    ]
    const el = await mount({data: tasks})
    $(el, '.group-toggle').click()
    await el.updateComplete
    expect(rows(el)).toHaveLength(0)
    el._sortKey = 'priority'
    await el.updateComplete
    expect(headers(el)).toEqual(['High 1', 'Low 1', 'None 1'])
    expect(rows(el)).toHaveLength(3)
    $(el, '.group-toggle').click()
    await el.updateComplete
    el._handleSelectAll()
    expect(el._selectedHandles).toEqual(['l', 'n'])
    expect(el._settings.collapsed).toEqual(['status:Open', 'priority:High'])
  })
})

describe('shortTaskAge', () => {
  const NOW = 1_800_000_000_000
  const ago = seconds => ({change: NOW / 1000 - seconds})

  it('gives the age in the largest whole unit', () => {
    expect(shortTaskAge(ago(30), 'en', NOW)).toBe('1 min')
    expect(shortTaskAge(ago(16 * 60), 'en', NOW)).toBe('16 min')
    expect(shortTaskAge(ago(12 * 3600), 'en', NOW)).toBe('12 hr')
    expect(shortTaskAge(ago(6 * 86400), 'en', NOW)).toBe('6 days')
    expect(shortTaskAge(ago(40 * 86400), 'en', NOW)).toBe('1 mth')
    expect(shortTaskAge(ago(800 * 86400), 'en', NOW)).toBe('2 yrs')
  })

  it('uses the language of the app, also with an underscore', () => {
    expect(shortTaskAge(ago(16 * 60), 'de', NOW)).toBe('16 Min.')
    expect(shortTaskAge(ago(16 * 60), 'pt_BR', NOW)).toBe('16 min')
  })

  it('is empty without a change time', () => {
    expect(shortTaskAge({}, 'en', NOW)).toBe('')
  })
})

describe('GrampsjsTasks age', () => {
  it('shows the age in the row', async () => {
    const change = Date.now() / 1000 - 2 * 24 * 60 * 60
    const el = await mount({data: [task('a', {status: 'Done', change})]})
    expect($(el, '.age-wide').textContent).toBe('2 days ago')
  })
})
