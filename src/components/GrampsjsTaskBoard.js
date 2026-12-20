/*
The board of the task list: one column per status, with cards that editors
can drag to another column or move with the status menu of the card
*/

import {html, css, LitElement, nothing} from 'lit'
import {classMap} from 'lit/directives/class-map.js'
import {mdiFlagOutline, mdiPlus} from '@mdi/js'

import '@material/web/button/text-button'
import '@material/web/iconbutton/icon-button'
import '@material/web/menu/menu'
import '@material/web/menu/menu-item'

import './GrampsjsTagChips.js'
import './GrampsjsIcon.js'
import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {fireEvent, prettyTimeDiffTimestamp} from '../util.js'
import {
  PRIORITY_ICONS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  priorityLabel,
  shortTaskAge,
  statusIcon,
  taskAttribute,
  visibleTaskTags,
} from '../taskConstants.js'
import {groupTasksByStatus} from '../taskBoard.js'

// a copy of the task with another status
function withStatus(task, status) {
  return {
    ...task,
    attribute_list: [
      ...(task.attribute_list ?? []).filter(att => att.type !== 'Status'),
      {_class: 'SrcAttribute', type: 'Status', value: status},
    ],
  }
}

class GrampsjsTaskBoard extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        :host {
          display: block;
        }

        .board {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          margin-top: 16px;
          margin-bottom: 85px;
          padding-bottom: 8px;
          overflow-x: auto;
          overscroll-behavior-x: contain;
        }

        /* four columns fit next to the open drawer at 1280 px; below that
        the board scrolls sideways */
        .column {
          flex: 1 1 0;
          min-width: 220px;
          box-sizing: border-box;
          padding: 8px;
          border-radius: 14px;
          background-color: color-mix(
            in srgb,
            var(--md-sys-color-surface-container-highest) 70%,
            var(--md-sys-color-surface)
          );
          /* inside the column, as the scrolling board clips what is outside */
          outline: 2px solid transparent;
          outline-offset: -2px;
          transition: outline-color 0.1s;
        }

        .column.drop-target {
          outline-color: var(--md-sys-color-primary);
        }

        .column-header {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 6px 10px;
          font-size: 14px;
          font-weight: 500;
          color: var(--md-sys-color-on-surface);
        }

        .count {
          color: var(--grampsjs-text-secondary-color);
          font-weight: 400;
        }

        .cards {
          display: flex;
          flex-direction: column;
          gap: 8px;
          min-height: 40px;
        }

        .card {
          box-sizing: border-box;
          padding: 10px 12px;
          border: 1px solid var(--grampsjs-divider-color);
          border-radius: 10px;
          background-color: var(--md-sys-color-surface);
          font-size: 14px;
          cursor: pointer;
        }

        .card[draggable='true'] {
          cursor: grab;
        }

        .card:hover {
          border-color: var(--grampsjs-body-font-color-25);
        }

        .card.dragging {
          opacity: 0.4;
        }

        .card-title {
          overflow-wrap: break-word;
          hyphens: auto;
        }

        .card-title a {
          color: var(--mdc-theme-text-primary-on-background);
        }

        .card:hover .card-title a,
        .card-title a:focus-visible {
          color: var(--grampsjs-color-link-hover);
          text-decoration: none;
        }

        /* the column says they are done, so no strike-through */
        .done .card-title a {
          color: var(--grampsjs-text-secondary-color);
        }

        .card-tags {
          display: flex;
          margin-top: 6px;
        }

        .card-meta {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 8px;
          min-height: 24px;
        }

        .card-meta .spacer {
          flex: 1;
        }

        .card-meta md-icon-button {
          --md-icon-button-icon-size: 18px;
          width: 28px;
          height: 28px;
          margin: -4px 0 -4px -6px;
        }

        .prio {
          display: inline-flex;
        }

        .age {
          font-size: 12px;
          color: var(--grampsjs-text-secondary-color);
          white-space: nowrap;
        }

        .hidden-done {
          display: block;
          box-sizing: border-box;
          width: 100%;
          margin-top: 8px;
          padding: 8px;
          border: 1px dashed var(--grampsjs-body-font-color-25);
          border-radius: 10px;
          background: none;
          color: var(--grampsjs-text-secondary-color);
          font: inherit;
          font-size: 13px;
          cursor: pointer;
        }

        .hidden-done:hover,
        .hidden-done:focus-visible {
          color: var(--md-sys-color-primary);
          border-color: var(--md-sys-color-primary);
        }

        .add-task {
          margin-top: 4px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      // the shown tasks
      tasks: {type: Array},
      // the number of hidden done tasks
      hiddenDone: {type: Number},
      _dragHandle: {type: String},
      _dropStatus: {type: String},
      // statuses set by a drop, until the tasks reload
      _moved: {type: Object},
    }
  }

  constructor() {
    super()
    this.tasks = []
    this.hiddenDone = 0
    this._dragHandle = ''
    this._dropStatus = null
    this._moved = {}
    // the task whose status button opened the status menu
    this._menuTask = null
  }

  get _canEdit() {
    return this.appState?.permissions?.canEdit
  }

  willUpdate(changed) {
    if (changed.has('tasks')) {
      this._moved = {}
    }
  }

  get _columns() {
    const tasks = this.tasks.map(task =>
      task.handle in this._moved
        ? withStatus(task, this._moved[task.handle])
        : task
    )
    return groupTasksByStatus(tasks)
  }

  render() {
    return html`
      <div class="board">
        ${this._columns.map(column => this._renderColumn(column))}
      </div>
      ${this._canEdit
        ? html`${this._renderStatusMenu()} ${this._renderPriorityMenu()}`
        : ''}
    `
  }

  _renderColumn({status, tasks}) {
    const icon = statusIcon(status, {solid: true})
    const label = status ? this._(status) : this._('Unknown')
    return html`
      <section
        class="${classMap({
          column: true,
          'drop-target': this._dropStatus === status,
        })}"
        aria-label="${label}"
        @dragover="${e => this._handleDragOver(e, status)}"
        @dragleave="${e => this._handleDragLeave(e, status)}"
        @drop="${e => this._handleDrop(e, status)}"
      >
        <div class="column-header">
          <grampsjs-icon
            path="${icon.path}"
            color="${icon.color ?? nothing}"
            height="20"
            width="20"
          ></grampsjs-icon>
          <span>${label}</span>
          <span class="count">${tasks.length}</span>
        </div>
        <div class="cards">${tasks.map(task => this._renderCard(task))}</div>
        ${status === 'Done' && this.hiddenDone > 0
          ? html`<button
              class="hidden-done"
              @click="${() => fireEvent(this, 'tasks:show-hidden-done')}"
            >
              ${this._('Show %s older done tasks', this.hiddenDone)}
            </button>`
          : ''}
        ${status === 'Open' && this.appState?.permissions?.canAdd
          ? html`<md-text-button
              class="add-task"
              @click="${() => fireEvent(this, 'nav', {path: 'new_task'})}"
            >
              <grampsjs-icon
                slot="icon"
                path="${mdiPlus}"
                color="currentColor"
              ></grampsjs-icon>
              ${this._('New Task')}
            </md-text-button>`
          : ''}
      </section>
    `
  }

  _renderCard(task) {
    const status = taskAttribute(task, 'Status')
    const tags = visibleTaskTags(task)
    // the title link is the keyboard target, so the card needs no key handler
    // eslint-disable-next-line lit-a11y/click-events-have-key-events
    return html`<div
      class="${classMap({
        card: true,
        done: status === 'Done',
        dragging: this._dragHandle === task.handle,
      })}"
      draggable="${this._canEdit ? 'true' : 'false'}"
      @dragstart="${e => this._handleDragStart(e, task)}"
      @dragend="${this._handleDragEnd}"
      @click="${e => this._handleCardClick(e, task)}"
    >
      <div class="card-title">
        <a href="/task/${task.gramps_id}" draggable="false">${task.title}</a>
      </div>
      ${tags.length > 0
        ? html`<div class="card-tags">
            <grampsjs-tag-chips
              dense
              expanded
              .data="${tags}"
            ></grampsjs-tag-chips>
          </div>`
        : ''}
      <div class="card-meta">
        ${this._canEdit ? this._renderStatusButton(task, status) : ''}
        <span class="spacer"></span>
        ${this._renderAge(task)} ${this._renderPriority(task)}
      </div>
    </div>`
  }

  // The short age, e.g. "16 min"; its tooltip has the full age and the
  // exact time, as the card has no room for them
  _renderAge(task) {
    const age = shortTaskAge(task, this._locale)
    if (!age) {
      return ''
    }
    const lang = this.appState?.i18n?.lang || 'en'
    const ago = prettyTimeDiffTimestamp(task.change, lang)
    const time = new Date(task.change * 1000).toLocaleString(this._locale)
    return html`<span
      class="age"
      title="${this._('Last changed')}: ${ago} · ${time}"
      >${age}</span
    >`
  }

  _renderStatusButton(task, status) {
    const icon = statusIcon(status)
    return html`<md-icon-button
      class="status-button"
      aria-label="${this._('Set Status')}"
      title="${this._('Set Status')}"
      @click="${e => this._openStatusMenu(e, task)}"
    >
      <grampsjs-icon
        path="${icon.path}"
        color="${icon.color ?? nothing}"
        height="18"
        width="18"
      ></grampsjs-icon>
    </md-icon-button>`
  }

  // for editors, the priority icon opens the priority menu; a task without
  // a priority shows a faint flag there
  _renderPriority(task) {
    const label = priorityLabel(taskAttribute(task, 'Priority'))
    if (!label && !this._canEdit) {
      return ''
    }
    const icon = label
      ? PRIORITY_ICONS[label]
      : {path: mdiFlagOutline, color: 'var(--grampsjs-body-font-color-38)'}
    const text = label
      ? `${this._('Priority')}: ${this._(label)}`
      : this._('Set Priority')
    const iconHtml = html`<grampsjs-icon
      path="${icon.path}"
      color="${icon.color ?? nothing}"
      height="20"
      width="20"
    ></grampsjs-icon>`
    if (!this._canEdit) {
      return html`<span class="prio" title="${text}" aria-label="${text}"
        >${iconHtml}</span
      >`
    }
    return html`<md-icon-button
      class="prio-button"
      aria-label="${text}"
      title="${text}"
      @click="${e => this._openPriorityMenu(e, task)}"
      >${iconHtml}</md-icon-button
    >`
  }

  // Intl needs `pt-BR` for the app's `pt_BR`
  get _locale() {
    return (this.appState?.i18n?.lang || 'en').replace('_', '-')
  }

  _renderPriorityMenu() {
    return html`
      <md-menu
        id="card-priority-menu"
        positioning="fixed"
        @closed="${() => {
          this._priorityTask = null
        }}"
      >
        ${TASK_PRIORITIES.map(({label, value}) => {
          const icon = PRIORITY_ICONS[label]
          return html`
            <md-menu-item
              @click="${() => this._setPriority(this._priorityTask, value)}"
            >
              <grampsjs-icon
                slot="start"
                path="${icon.path}"
                color="${icon.color ?? nothing}"
                height="20"
                width="20"
              ></grampsjs-icon>
              <div slot="headline">${this._(label)}</div>
            </md-menu-item>
          `
        })}
      </md-menu>
    `
  }

  _openPriorityMenu(e, task) {
    const menu = this.renderRoot.getElementById('card-priority-menu')
    this._priorityTask = task
    menu.anchorElement = e.currentTarget
    menu.open = true
  }

  _setPriority(task, value) {
    if (!task || !this._canEdit || value === taskAttribute(task, 'Priority')) {
      return
    }
    fireEvent(this, 'tasks:update-attribute', {
      objects: [task],
      key: 'Priority',
      value,
    })
  }

  _renderStatusMenu() {
    return html`
      <md-menu
        id="card-status-menu"
        positioning="fixed"
        @closed="${() => {
          this._menuTask = null
        }}"
      >
        ${TASK_STATUSES.map(status => {
          const icon = statusIcon(status, {solid: true})
          return html`
            <md-menu-item @click="${() => this._move(this._menuTask, status)}">
              <grampsjs-icon
                slot="start"
                path="${icon.path}"
                color="${icon.color ?? nothing}"
                height="20"
                width="20"
              ></grampsjs-icon>
              <div slot="headline">${this._(status)}</div>
            </md-menu-item>
          `
        })}
      </md-menu>
    `
  }

  _openStatusMenu(e, task) {
    const menu = this.renderRoot.getElementById('card-status-menu')
    this._menuTask = task
    menu.anchorElement = e.currentTarget
    menu.open = true
  }

  // Sets the status of a task, which shows in its new column at once
  _move(task, status) {
    if (!task || !this._canEdit) {
      return
    }
    const current = this._moved[task.handle] ?? taskAttribute(task, 'Status')
    if (status === current || !status) {
      return
    }
    this._moved = {...this._moved, [task.handle]: status}
    fireEvent(this, 'tasks:update-attribute', {
      objects: [task],
      key: 'Status',
      value: status,
    })
  }

  _handleDragStart(e, task) {
    if (!this._canEdit) {
      e.preventDefault()
      return
    }
    this._dragHandle = task.handle
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', task.gramps_id ?? task.handle)
  }

  _handleDragEnd() {
    this._dragHandle = ''
    this._dropStatus = null
  }

  _handleDragOver(e, status) {
    if (!this._dragHandle) {
      return
    }
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    this._dropStatus = status
  }

  _handleDragLeave(e, status) {
    if (
      this._dropStatus === status &&
      !e.currentTarget.contains(e.relatedTarget)
    ) {
      this._dropStatus = null
    }
  }

  _handleDrop(e, status) {
    if (!this._dragHandle) {
      return
    }
    e.preventDefault()
    const task = this.tasks.find(t => t.handle === this._dragHandle)
    this._handleDragEnd()
    this._move(task, status)
  }

  // clicks on the title link and the status button are left to them
  _handleCardClick(e, task) {
    const path = e.composedPath()
    const inCard = path.slice(0, path.indexOf(e.currentTarget))
    if (inCard.some(node => ['A', 'MD-ICON-BUTTON'].includes(node.tagName))) {
      return
    }
    fireEvent(this, 'nav', {path: `task/${task.gramps_id}`})
  }
}

window.customElements.define('grampsjs-task-board', GrampsjsTaskBoard)
