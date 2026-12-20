/*
The list of tasks with its filters and bulk actions, shown as a list or as
a board
*/

import {html, css, LitElement, nothing} from 'lit'
import {classMap} from 'lit/directives/class-map.js'
import {
  mdiCheck,
  mdiChevronDown,
  mdiFlagOutline,
  mdiEyeOffOutline,
  mdiSort,
  mdiViewColumnOutline,
  mdiViewList,
} from '@mdi/js'

import '@material/web/checkbox/checkbox'
import '@material/web/iconbutton/icon-button'
import '@material/web/button/outlined-button'
import '@material/web/menu/menu'
import '@material/web/menu/menu-item'
import '@material/web/select/filled-select'
import '@material/web/select/select-option'

import './GrampsjsFilters.js'
import './GrampsjsTagChips.js'
import './GrampsjsIcon.js'
import './GrampsjsTooltip.js'
import './GrampsjsTaskBoard.js'
import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {fireEvent, prettyTimeDiffTimestamp} from '../util.js'
import {tagFilter, textFilter} from '../filterDefinitions.js'
import {
  PRIORITY_ICONS,
  TASK_PRIORITIES,
  TASK_SORT_ORDERS,
  TASK_STATUSES,
  filterTasks,
  priorityLabel,
  sortTasks,
  statusIcon,
  taskAttribute,
  taskPriorityFilter,
  taskStatusFilter,
  visibleTaskTags,
} from '../taskConstants.js'
import {
  DEFAULT_TASK_SETTINGS,
  HIDE_DONE_DAYS,
  collapseKey,
  groupTaskList,
  hideOldDoneTasks,
  isGroupedSort,
} from '../taskBoard.js'

class GrampsjsTasks extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        .tasks-list {
          font-size: 15px;
          margin-top: 20px;
          margin-bottom: 85px;
        }

        .task-item + .task-item {
          border-top: 1px solid var(--grampsjs-divider-color);
        }

        .task-item {
          display: flex;
          align-items: center;
          width: 100%;
          box-sizing: border-box;
          padding-left: 10px;
          gap: 8px;
        }

        .task-item {
          cursor: pointer;
        }

        .task-item:hover {
          background-color: var(--grampsjs-color-shade-240);
        }

        .task-item.selected {
          background-color: var(
            --md-sys-color-secondary-container,
            var(--grampsjs-color-shade-240)
          );
        }

        .task-item md-checkbox {
          flex-shrink: 0;
        }

        a.title-link {
          color: var(--mdc-theme-text-primary-on-background);
        }

        .task-item:hover a.title-link,
        a.title-link:focus-visible {
          color: var(--grampsjs-color-link-hover);
          text-decoration: none;
        }

        .item-content {
          padding: 14px 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex: 1;
          min-width: 0;
        }

        .status-icon {
          width: 32px;
          display: flex;
          align-items: center;
        }

        .status-icon > grampsjs-icon {
          margin-right: 12px;
        }

        /* the icon stays where it is without the button, and the button
        doesn't make the row taller */
        .status-icon md-icon-button {
          --md-icon-button-icon-size: 20px;
          margin: -10px 0 -10px -10px;
        }

        .title {
          white-space: normal;
          overflow-wrap: break-word;
          height: 100%;
          width: 100%;
          padding-right: 8px;
          flex: auto;
          min-width: 0;
          word-wrap: break-word;
          hyphens: auto;
        }

        .strike {
          text-decoration: line-through !important;
        }

        .batch-toolbar {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px 24px;
          /* the select-all checkbox lines up with the checkboxes of the rows */
          padding: 6px 4px 6px 10px;
          margin-top: 8px;
        }

        .batch-toolbar .selection-count {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 16px;
          color: var(--grampsjs-text-secondary-color);
        }

        .batch-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .menu-anchor {
          position: relative;
          display: inline-block;
        }

        md-checkbox {
          --md-sys-color-primary: var(--md-sys-color-secondary);
          --md-sys-color-on-primary: var(--md-sys-color-on-secondary);
        }

        .priority-label > grampsjs-icon {
          padding-left: 8px;
          position: relative;
          top: 2px;
        }

        /* the icon sits in the middle of the button's hover circle, and the
        button doesn't make the row taller */
        .priority-label md-icon-button {
          --md-icon-button-icon-size: 20px;
          margin: -10px -10px -10px 0;
        }

        grampsjs-tag-chips {
          margin-left: 1em;
        }

        /* the age is next to the priority, or under the title on narrow
        screens */
        .age {
          font-size: 13px;
          color: var(--grampsjs-text-secondary-color);
          white-space: nowrap;
        }

        .age-narrow {
          display: none;
        }

        @media (max-width: 600px) {
          .age-narrow {
            display: block;
            margin-top: 2px;
          }

          .age-wide {
            display: none;
          }
        }

        .task-meta {
          display: flex;
          align-items: center;
          gap: 12px;
          padding-right: 8px;
        }

        .sort-control md-filled-select {
          min-width: 180px;
          --md-filled-select-text-field-container-color: transparent;
          --md-filled-select-text-field-container-height: 40px;
          --md-filled-select-text-field-top-space: 0px;
          --md-filled-select-text-field-bottom-space: 0px;
        }

        /* the board has its own order; the control keeps its place, so the
        buttons next to it stay where they are */
        .sort-control.unused {
          visibility: hidden;
        }

        .empty {
          margin-top: 32px;
          color: var(--grampsjs-text-secondary-color);
        }

        #hide-done-menu [slot='headline'] {
          white-space: nowrap;
        }

        .view-switcher {
          display: flex;
          align-items: center;
        }

        .group + .group {
          margin-top: 16px;
        }

        .group-header {
          margin: 0;
          border-bottom: 1px solid var(--grampsjs-divider-color);
        }

        .group-toggle {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          box-sizing: border-box;
          /* the chevron lines up with the checkboxes of the rows */
          padding: 8px 10px 8px 9px;
          border: none;
          border-radius: 8px 8px 0 0;
          background: none;
          color: var(--md-sys-color-on-surface);
          font: inherit;
          font-size: 14px;
          font-weight: 500;
          text-align: start;
          cursor: pointer;
        }

        .group-toggle:hover,
        .group-toggle:focus-visible {
          background-color: var(--grampsjs-color-shade-240);
        }

        .group-toggle .count {
          color: var(--grampsjs-text-secondary-color);
          font-weight: 400;
        }

        /* the status icon lines up with the status icons of the rows */
        .chevron {
          margin-right: 5px;
          transition: transform 0.15s;
        }

        .chevron.collapsed {
          transform: rotate(-90deg);
        }

        .hidden-done {
          display: block;
          box-sizing: border-box;
          width: 100%;
          margin-top: 12px;
          padding: 10px;
          border: 1px dashed var(--grampsjs-body-font-color-25);
          border-radius: 10px;
          background: none;
          color: var(--grampsjs-text-secondary-color);
          font: inherit;
          font-size: 14px;
          cursor: pointer;
        }

        .hidden-done:hover,
        .hidden-done:focus-visible {
          color: var(--md-sys-color-primary);
          border-color: var(--md-sys-color-primary);
        }
      `,
    ]
  }

  static get properties() {
    return {
      data: {type: Array},
      loading: {type: Boolean},
      _selectedHandles: {type: Array},
      _statusMenuTask: {type: Object},
      _priorityMenuTask: {type: Object},
      // rules of the status and priority filters
      _localFilters: {type: Array},
      // a key of TASK_SORT_ORDERS
      _sortKey: {type: String},
      // whether the hidden done tasks are shown after all
      _showHiddenDone: {type: Boolean},
    }
  }

  constructor() {
    super()
    this.data = []
    this.loading = false
    this._selectedHandles = []
    // the task whose status icon opened the status menu
    this._statusMenuTask = null
    this._priorityMenuTask = null
    this._localFilters = []
    this._sortKey = 'status'
    this._showHiddenDone = false
    // the filtered and sorted tasks, without the hidden ones
    this._tasks = []
    // the number of hidden done tasks
    this._hiddenDone = 0
    // the groups of the list, as [{key, label, icon, tasks}], if grouped
    this._groups = []
  }

  // the settings of the current tree, see DEFAULT_TASK_SETTINGS
  get _settings() {
    return {...DEFAULT_TASK_SETTINGS, ...this.appState?.settings?.tasks}
  }

  get _canEdit() {
    return this.appState?.permissions?.canEdit
  }

  // Selected tasks that are no longer listed, e.g. after a filter change or
  // a reload, are deselected
  willUpdate(changed) {
    const props = ['data', '_localFilters', '_sortKey', '_showHiddenDone']
    // appState also changes for other reasons, e.g. with every request
    const settingsChanged =
      changed.has('appState') &&
      changed.get('appState')?.settings?.tasks !==
        this.appState?.settings?.tasks
    if (settingsChanged || props.some(prop => changed.has(prop))) {
      const sorted = sortTasks(
        filterTasks(this.data, this._localFilters),
        this._sortKey,
        // Intl needs `pt-BR` for the app's `pt_BR`
        (this.appState?.i18n?.lang || 'en').replace('_', '-')
      )
      const {tasks, hidden} = hideOldDoneTasks(sorted, {
        hide: this._settings.hideDone && !this._showHiddenDone,
        days: this._settings.hideDoneDays,
      })
      this._tasks = tasks
      this._hiddenDone = hidden
      this._groups = this._isGrouped
        ? groupTaskList(tasks, {by: this._sortKey, hiddenDone: hidden})
        : []
      const handles = this._selectableTasks.map(task => task.handle)
      const selected = this._selectedHandles.filter(handle =>
        handles.includes(handle)
      )
      if (selected.length !== this._selectedHandles.length) {
        this._selectedHandles = selected
      }
    }
  }

  get _filterDefinitions() {
    const _ = s => this._(s)
    return [
      textFilter(_, {label: 'Title', rule: 'MatchesTitleSubstringOf'}),
      taskStatusFilter(_),
      taskPriorityFilter(_),
      tagFilter(_),
    ]
  }

  render() {
    return html`
      <grampsjs-filters
        .appState="${this.appState}"
        .definitions="${this._filterDefinitions}"
        namespace="sources"
        @filters:changed="${this._handleFiltersChanged}"
      >
        <div
          slot="trailing"
          class="${classMap({'sort-control': true, unused: this._isBoard})}"
        >
          ${this._renderSort()}
        </div>
        <div slot="trailing" class="view-switcher">
          ${this._renderHideDoneMenu()} ${this._renderViewButtons()}
        </div>
      </grampsjs-filters>
      ${this._isBoard ? this._renderBoard() : this._renderList()}
    `
  }

  get _isBoard() {
    return this._settings.view === 'board'
  }

  // sorted by status or priority, the list shows a group per value
  get _isGrouped() {
    return isGroupedSort(this._sortKey)
  }

  _isCollapsed(key) {
    return this._settings.collapsed.includes(collapseKey(this._sortKey, key))
  }

  // the tasks that select all selects: all but those of collapsed groups
  get _selectableTasks() {
    if (!this._isGrouped) {
      return this._tasks
    }
    return this._groups
      .filter(group => !this._isCollapsed(group.key))
      .flatMap(group => group.tasks)
  }

  _renderList() {
    return html`
      ${this._canEdit ? this._renderBatchToolbar() : ''}
      ${this._tasks.length === 0 && !this.loading && this._hiddenDone === 0
        ? html`<p class="empty">${this._('None')}</p>`
        : html`<div class="tasks-list">
            ${this._isGrouped
              ? html`${this._groups.map(group => this._renderGroup(group))}
                ${this._sortKey === 'status' ? '' : this._renderHiddenDone()}`
              : html`${this._tasks.map(task => this._renderTask(task))}
                ${this._renderHiddenDone()}`}
          </div>`}
      ${this._canEdit
        ? html`${this._renderStatusMenu()} ${this._renderPriorityMenu()}`
        : ''}
    `
  }

  _renderGroup({key, label: untranslated, icon, tasks}) {
    const label = this._(untranslated)
    const collapsed = this._isCollapsed(key)
    // the button that shows hidden done tasks; other groupings have it
    // after their groups
    const hiddenDone = this._sortKey === 'status' && key === 'Done'
    return html`
      <section class="group" aria-label="${label}">
        <h3 class="group-header">
          <button
            class="group-toggle"
            aria-expanded="${!collapsed}"
            @click="${() => this._toggleGroup(key)}"
          >
            <grampsjs-icon
              class="${classMap({chevron: true, collapsed})}"
              path="${mdiChevronDown}"
              color="var(--grampsjs-text-secondary-color)"
              height="20"
              width="20"
            ></grampsjs-icon>
            <grampsjs-icon
              path="${icon.path}"
              color="${icon.color ?? nothing}"
              height="20"
              width="20"
            ></grampsjs-icon>
            <span>${label}</span>
            <span class="count">${tasks.length}</span>
          </button>
        </h3>
        ${collapsed
          ? ''
          : html`${tasks.map(task => this._renderTask(task))}
            ${hiddenDone ? this._renderHiddenDone() : ''}`}
      </section>
    `
  }

  _toggleGroup(key) {
    const {collapsed} = this._settings
    const stored = collapseKey(this._sortKey, key)
    this._updateSettings({
      collapsed: collapsed.includes(stored)
        ? collapsed.filter(k => k !== stored)
        : [...collapsed, stored],
    })
  }

  _renderBoard() {
    return html`
      <grampsjs-task-board
        .appState="${this.appState}"
        .tasks="${this._tasks}"
        .hiddenDone="${this._hiddenDone}"
        @tasks:show-hidden-done="${this._handleShowHiddenDone}"
      ></grampsjs-task-board>
    `
  }

  _renderHiddenDone() {
    if (this._hiddenDone === 0) {
      return ''
    }
    return html`<button
      class="hidden-done"
      @click="${this._handleShowHiddenDone}"
    >
      ${this._('Show %s older done tasks', this._hiddenDone)}
    </button>`
  }

  _handleShowHiddenDone(e) {
    e.stopPropagation()
    this._showHiddenDone = true
  }

  _updateSettings(changes) {
    this.appState.updateSettings({tasks: {...this._settings, ...changes}}, true)
  }

  // the buttons that switch between list and board, as in the media view
  _renderViewButtons() {
    const options = [
      {value: 'list', label: 'List view', icon: mdiViewList},
      {value: 'board', label: 'Board view', icon: mdiViewColumnOutline},
    ]
    return options.map(({value, label, icon}) => {
      const selected = value === this._settings.view
      return html`
        <md-icon-button
          id="btn-view-${value}"
          aria-label="${this._(label)}"
          aria-pressed="${selected ? 'true' : 'false'}"
          @click="${() => this._updateSettings({view: value})}"
        >
          <grampsjs-icon
            path="${icon}"
            color="${selected
              ? 'var(--grampsjs-color-icon-selected)'
              : 'var(--grampsjs-color-icon-default)'}"
          ></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="btn-view-${value}" .appState="${this.appState}"
          >${this._(label)}</grampsjs-tooltip
        >
      `
    })
  }

  // a menu with the choice to show all done tasks or to hide those done
  // for a number of days
  _renderHideDoneMenu() {
    const {hideDone, hideDoneDays} = this._settings
    const items = [
      {label: this._('Show all'), hide: false, days: hideDoneDays},
      ...HIDE_DONE_DAYS.map(days => ({
        label: this._('Hide done tasks after %s days', days),
        hide: true,
        days,
      })),
    ]
    const isSelected = item =>
      item.hide === hideDone && (!hideDone || item.days === hideDoneDays)
    return html`
      <div class="menu-anchor">
        <md-icon-button
          id="hide-done-btn"
          aria-label="${this._('Hide done tasks')}"
          @click="${() => {
            const menu = this.renderRoot.getElementById('hide-done-menu')
            menu.open = !menu.open
          }}"
        >
          <grampsjs-icon
            path="${mdiEyeOffOutline}"
            color="${hideDone
              ? 'var(--grampsjs-color-icon-selected)'
              : 'var(--grampsjs-color-icon-default)'}"
          ></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="hide-done-btn" .appState="${this.appState}"
          >${this._('Hide done tasks')}</grampsjs-tooltip
        >
        <md-menu id="hide-done-menu" anchor="hide-done-btn" positioning="fixed">
          ${items.map(
            item => html`
              <md-menu-item
                @click="${() => {
                  this._showHiddenDone = false
                  this._updateSettings({
                    hideDone: item.hide,
                    hideDoneDays: item.days,
                  })
                }}"
              >
                <div slot="headline">${item.label}</div>
                ${isSelected(item)
                  ? html`<grampsjs-icon
                      slot="end"
                      path="${mdiCheck}"
                      color="var(--md-sys-color-primary)"
                      height="20"
                      width="20"
                    ></grampsjs-icon>`
                  : ''}
              </md-menu-item>
            `
          )}
        </md-menu>
      </div>
    `
  }

  _renderSort() {
    return html`
      <md-filled-select
        aria-label="${this._('Sort by')}"
        title="${this._('Sort by')}"
        @change="${e => {
          this._sortKey = e.target.value
        }}"
      >
        <grampsjs-icon
          slot="leading-icon"
          path="${mdiSort}"
          color="currentColor"
        ></grampsjs-icon>
        ${Object.entries(TASK_SORT_ORDERS).map(
          ([key, {label}]) => html`
            <md-select-option
              value="${key}"
              ?selected="${key === this._sortKey}"
            >
              ${this._(label)}
            </md-select-option>
          `
        )}
      </md-filled-select>
    `
  }

  // The status and priority filters apply here; the event goes on to the
  // view, which loads the tasks for the other filters
  _handleFiltersChanged(e) {
    this._localFilters = e.detail.localFilters ?? []
  }

  get _statusItems() {
    return TASK_STATUSES.map(status => ({
      label: status,
      value: status,
      icon: statusIcon(status, {solid: true}),
    }))
  }

  get _priorityItems() {
    return TASK_PRIORITIES.map(priority => ({
      ...priority,
      icon: PRIORITY_ICONS[priority.label],
    }))
  }

  // the menu of the priority icons of the rows, which sets one task's
  // priority
  _renderPriorityMenu() {
    return html`
      <md-menu
        id="row-priority-menu"
        positioning="fixed"
        @closed="${() => {
          this._priorityMenuTask = null
        }}"
      >
        ${this._renderMenuItems(this._priorityItems, value =>
          this._setPriority(this._priorityMenuTask, value)
        )}
      </md-menu>
    `
  }

  _openPriorityMenu(e, task) {
    const menu = this.renderRoot.getElementById('row-priority-menu')
    this._priorityMenuTask = task
    menu.anchorElement = e.currentTarget
    menu.open = true
  }

  _setPriority(task, value) {
    if (task && value !== taskAttribute(task, 'Priority')) {
      fireEvent(this, 'tasks:update-attribute', {
        objects: [task],
        key: 'Priority',
        value,
      })
    }
  }

  // the menu of the status icons of the rows, which sets one task's status
  _renderStatusMenu() {
    return html`
      <md-menu
        id="row-status-menu"
        positioning="fixed"
        @closed="${() => {
          this._statusMenuTask = null
        }}"
      >
        ${this._renderMenuItems(this._statusItems, value =>
          this._setStatus(this._statusMenuTask, value)
        )}
      </md-menu>
    `
  }

  // items are {label, value, icon}
  _renderMenuItems(items, onSelect) {
    return items.map(
      item => html`
        <md-menu-item @click="${() => onSelect(item.value)}">
          <grampsjs-icon
            slot="start"
            path="${item.icon.path}"
            color="${item.icon.color ?? nothing}"
            height="20"
            width="20"
          ></grampsjs-icon>
          <div slot="headline">${this._(item.label)}</div>
        </md-menu-item>
      `
    )
  }

  _renderBatchToolbar() {
    const count = this._selectedHandles.length
    const total = this._selectableTasks.length
    return html`
      <div class="batch-toolbar">
        <span class="selection-count">
          <md-checkbox
            ?checked="${count > 0 && count === total}"
            ?indeterminate="${count > 0 && count < total}"
            aria-label="${this._('_Select All')}"
            @change="${this._handleSelectAll}"
          ></md-checkbox>
          <span>${this._('%s selected', count)}</span>
        </span>
        <div class="batch-actions">
          ${this._renderActionMenu(
            'prio',
            this._('Set Priority'),
            this._priorityItems,
            'Priority'
          )}
          ${this._renderActionMenu(
            'status',
            this._('Set Status'),
            this._statusItems,
            'Status'
          )}
        </div>
      </div>
    `
  }

  _renderActionMenu(id, label, items, attribute) {
    return html`
      <div class="menu-anchor">
        <md-outlined-button
          id="${id}-btn"
          ?disabled="${this._selectedHandles.length === 0}"
          @click="${() => {
            this.renderRoot.getElementById(`${id}-menu`).open = true
          }}"
          >${label}</md-outlined-button
        >
        <md-menu id="${id}-menu" anchor="${id}-btn">
          ${this._renderMenuItems(items, value =>
            this._updateAttribute(attribute, value)
          )}
        </md-menu>
      </div>
    `
  }

  _renderTask(task) {
    const status = taskAttribute(task, 'Status')
    const selected = this._selectedHandles.includes(task.handle)
    const others = visibleTaskTags(task)
    const content = html`
      <div class="item-content">
        <div class="status-icon">${this._renderStatus(status, task)}</div>
        <div class="title">
          <a
            class="${classMap({
              'title-link': true,
              strike: status === 'Done',
            })}"
            href="/task/${task.gramps_id}"
            >${task.title}</a
          >
          <grampsjs-tag-chips dense .data="${others}"></grampsjs-tag-chips>
          ${this._renderAge(task, 'age-narrow')}
        </div>
      </div>
      <div class="task-meta">
        ${this._renderAge(task, 'age-wide')}
        <span class="prio-icon"
          >${this._priorityIcon(taskAttribute(task, 'Priority'), task)}</span
        >
      </div>
    `
    // the title link is the keyboard target, so the row needs no key handler
    // eslint-disable-next-line lit-a11y/click-events-have-key-events
    return html`<div
      class="${classMap({'task-item': true, selected})}"
      @click="${e => this._handleRowClick(e, task)}"
    >
      ${this._canEdit
        ? html`<md-checkbox
            ?checked="${selected}"
            aria-label="${task.title}"
            @change="${() => this._toggleSelected(task.handle)}"
          ></md-checkbox>`
        : ''}
      ${content}
    </div>`
  }

  // how long ago the task was last changed; its tooltip has the exact time
  _renderAge(task, cls) {
    if (!(task.change > 0)) {
      return ''
    }
    const lang = this.appState?.i18n?.lang || 'en'
    const time = new Date(task.change * 1000).toLocaleString(
      lang.replace('_', '-')
    )
    return html`<span
      class="age ${cls}"
      title="${this._('Last changed')}: ${time}"
      >${prettyTimeDiffTimestamp(task.change, lang)}</span
    >`
  }

  // for editors, the status icon opens the status menu
  _renderStatus(status, task) {
    const id = `status-icon-${task.handle}`
    const icon = statusIcon(status)
    const iconHtml = html`<grampsjs-icon
      path="${icon.path}"
      color="${icon.color ?? nothing}"
      id="${this._canEdit ? nothing : id}"
      height="20"
      width="20"
    ></grampsjs-icon>`
    return html`
      ${this._canEdit
        ? html`<md-icon-button
            id="${id}"
            aria-label="${this._('Set Status')}"
            @click="${e => this._openStatusMenu(e, task)}"
            >${iconHtml}</md-icon-button
          >`
        : iconHtml}
      <grampsjs-tooltip for="${id}" .appState="${this.appState}"
        >${this._(status ?? '')}</grampsjs-tooltip
      >
    `
  }

  _openStatusMenu(e, task) {
    const menu = this.renderRoot.getElementById('row-status-menu')
    this._statusMenuTask = task
    menu.anchorElement = e.currentTarget
    menu.open = true
  }

  _setStatus(task, value) {
    if (task && value !== taskAttribute(task, 'Status')) {
      fireEvent(this, 'tasks:update-attribute', {
        objects: [task],
        key: 'Status',
        value,
      })
    }
  }

  // for editors, the priority icon opens the priority menu; a task without
  // a priority shows a faint flag there
  _priorityIcon(priority, task) {
    const label = priorityLabel(priority)
    if (!label && !this._canEdit) {
      return ''
    }
    const id = `priority-icon-${task.handle}`
    const icon = label
      ? PRIORITY_ICONS[label]
      : {path: mdiFlagOutline, color: 'var(--grampsjs-body-font-color-38)'}
    const iconHtml = html`<grampsjs-icon
      path="${icon.path}"
      color="${icon.color ?? nothing}"
      id="${this._canEdit ? nothing : id}"
      height="20"
      width="20"
    ></grampsjs-icon>`
    const tooltip = label
      ? `${this._('Priority')}: ${this._(label)}`
      : this._('Set Priority')
    return html`
      <span class="priority-label">
        ${this._canEdit
          ? html`<md-icon-button
              id="${id}"
              aria-label="${tooltip}"
              @click="${e => this._openPriorityMenu(e, task)}"
              >${iconHtml}</md-icon-button
            >`
          : iconHtml}
        <grampsjs-tooltip for="${id}" .appState="${this.appState}"
          >${tooltip}</grampsjs-tooltip
        >
      </span>
    `
  }

  // clicks on the title link, the checkbox and the status button are left
  // to them
  _handleRowClick(e, task) {
    const path = e.composedPath()
    const inRow = path.slice(0, path.indexOf(e.currentTarget))
    const controls = ['A', 'MD-CHECKBOX', 'MD-ICON-BUTTON']
    if (inRow.some(node => controls.includes(node.tagName))) {
      return
    }
    fireEvent(this, 'nav', {path: `task/${task.gramps_id}`})
  }

  _toggleSelected(handle) {
    this._selectedHandles = this._selectedHandles.includes(handle)
      ? this._selectedHandles.filter(h => h !== handle)
      : [...this._selectedHandles, handle]
  }

  _handleSelectAll() {
    this._selectedHandles =
      this._selectedHandles.length === this._selectableTasks.length
        ? []
        : this._selectableTasks.map(task => task.handle)
  }

  // Each update sends the whole task, so a second action before the list
  // reloads would undo the first; clearing the selection prevents that
  _updateAttribute(key, value) {
    const objects = this.data.filter(task =>
      this._selectedHandles.includes(task.handle)
    )
    this._selectedHandles = []
    fireEvent(this, 'tasks:update-attribute', {objects, key, value})
  }
}

window.customElements.define('grampsjs-tasks', GrampsjsTasks)
