import {css, html, nothing} from 'lit'
import {keyed} from 'lit/directives/keyed.js'
import {map} from 'lit/directives/map.js'
import {repeat} from 'lit/directives/repeat.js'

import '@material/web/textfield/filled-text-field.js'
import '@material/web/button/filled-button'
import '@material/web/button/filled-tonal-button.js'
import '@material/web/button/text-button.js'
import '@material/web/dialog/dialog.js'
import '@material/web/fab/fab.js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/select/filled-select.js'
import '@material/web/select/select-option.js'

import {
  mdiArrowLeft,
  mdiChartGantt,
  mdiChevronRight,
  mdiCog,
  mdiFamilyTree,
  mdiFitToScreen,
  mdiHomeAccount,
  mdiPencil,
  mdiTargetAccount,
} from '@mdi/js'
import {GrampsjsView} from './GrampsjsView.js'
import {GrampsjsStaleDataMixin} from '../mixins/GrampsjsStaleDataMixin.js'
import '../components/GrampsjsFormSelectObject.js'
import '../components/GrampsjsIcon.js'
import '../components/GrampsjsPillToggle.js'
import '../components/GrampsjsDownloadButton.js'
import '../components/GrampsjsTooltip.js'
import '../components/GrampsjsTreeChartAddPerson.js'
import {
  chartDataUrl,
  chartDefinitions,
  chartSettingValues,
  clampSettingValue,
} from './treeChartDefinitions.js'
import {hasConnectionRule} from '../components/GrampsjsPersonRelationship.js'
import {fireEvent, isKeyEventInInput} from '../util.js'
import {chartTransitionDuration, formatChartName} from '../charts/util.js'
import {renderPersonAvatar} from '../components/personListUtils.js'
import {iconButtonColorStyles, listAvatarStyles} from '../SharedStyles.js'
import {
  chartFanIconPath,
  hourglassIconPath,
  relationshipGraphIconPath,
} from '../icons.js'
import {
  DEFAULT_TREE_VIEW,
  TREE_VIEWS,
  getTreeViewTabIndex,
  treeViewPath,
} from '../treeDefaults.js'

// Zoom factor of one zoom step, distance of one pan step in pixels, and the
// duration of a zoom or pan in milliseconds
const zoomStep = 1.25
const panStep = 100
const viewportDuration = 300

// Milliseconds a number setting waits after its last change before it is
// saved, so that clicking through the steps of the field fetches the people
// of the chart once
const numberSettingDelay = 600

// Changes of the chart viewport, by name
const viewportActions = {
  zoomIn: (viewport, duration) => viewport.zoomBy(zoomStep, {duration}),
  zoomOut: (viewport, duration) => viewport.zoomBy(1 / zoomStep, {duration}),
  panLeft: (viewport, duration) => viewport.panBy(panStep, 0, {duration}),
  panRight: (viewport, duration) => viewport.panBy(-panStep, 0, {duration}),
  panUp: (viewport, duration) => viewport.panBy(0, panStep, {duration}),
  panDown: (viewport, duration) => viewport.panBy(0, -panStep, {duration}),
  fit: (viewport, duration) => viewport.fit({duration}),
  centre: (viewport, duration) => viewport.centreRoot({duration}),
}

// Viewport actions by key
const viewportKeys = {
  '+': 'zoomIn',
  '=': 'zoomIn',
  '-': 'zoomOut',
  ArrowLeft: 'panLeft',
  ArrowRight: 'panRight',
  ArrowUp: 'panUp',
  ArrowDown: 'panDown',
  0: 'fit',
}

// Elements that handle keys themselves, such as arrow keys in tabs and menus
const keyHandlingElements = ['grampsjs-pill-toggle', 'md-menu', 'md-dialog']

// Shows the charts of the selected person in tabs. Each chart is described by
// its definition in `chartDefinitions`, which gives its settings, the people
// it needs and edit mode. People are fetched again only when the request
// changes, and a response that arrives after a newer request was sent is
// ignored.
//
// The branches of a tree chart can grow by one generation at a time. The
// people of the expanded branches are fetched with the others.
export class GrampsjsViewTree extends GrampsjsStaleDataMixin(GrampsjsView) {
  static get styles() {
    return [
      super.styles,
      iconButtonColorStyles,
      listAvatarStyles,
      css`
        .with-margin {
          margin: 25px 40px;
        }

        /* The chart switcher, 40px high like Material 3 segmented buttons,
           and a gap of 20px to the controls bar */
        #tabs {
          height: 60px;
          --grampsjs-pill-toggle-margin: 0;
          --grampsjs-pill-toggle-padding: 9px 16px;
        }

        #controls {
          position: absolute;
          background-color: var(--md-sys-color-surface-container-low);
          border-radius: 16px;
          z-index: 1;
          /* The first icon is centred below the first icon of the switcher */
          padding: 0 10px 0 5px;
          display: flex;
          align-items: center;
          --grampsjs-icon-button-color: var(--grampsjs-body-font-color-35);
          --grampsjs-icon-button-disabled-color: var(
            --grampsjs-body-font-color-10
          );
          --grampsjs-icon-button-disabled-opacity: 1;
        }

        /* Selected, in the neutral colours of the person page's chips */
        #controls md-filter-chip {
          margin-left: 8px;
          --md-sys-color-secondary-container: var(
            --md-sys-color-surface-variant
          );
          --md-sys-color-on-secondary-container: var(
            --md-sys-color-on-surface-variant
          );
        }

        /* Below the controls, which lie over the chart. A margin would move
           the controls down with it. */
        p.no-connection {
          margin: 0;
          padding: 80px 40px 0;
          text-align: center;
          color: var(--grampsjs-body-font-color-60);
        }

        #chart {
          height: calc(var(--grampsjs-content-height) - 85px);
          margin-left: -40px;
          margin-right: -40px;
          margin-bottom: -25px;
        }

        @media (max-width: 768px) {
          #chart {
            margin-left: -20px;
            margin-right: -20px;
          }
        }

        #controls md-icon-button,
        #controls grampsjs-download-button {
          --md-icon-button-icon-size: 26px;
        }

        /* Below the controls bar, in the same colours, with the avatar centred
           below the first button of the bar */
        #selected-person {
          position: absolute;
          top: 60px;
          left: 0;
          z-index: 1;
          display: inline-flex;
          align-items: center;
          gap: 12px;
          max-width: min(360px, 80vw);
          height: 48px;
          padding: 0 8px 0 9px;
          border: none;
          border-radius: 24px;
          background-color: var(--md-sys-color-surface-container-low);
          color: var(--grampsjs-body-font-color);
          font: inherit;
          text-align: left;
          text-decoration: none;
          cursor: pointer;
        }

        #selected-person:hover {
          background-color: var(--md-sys-color-surface-container);
        }

        #selected-person:focus-visible {
          outline: 2px solid var(--md-sys-color-primary);
          outline-offset: 2px;
        }

        #selected-person .avatar {
          flex: none;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
        }

        #selected-person .text {
          display: flex;
          flex-direction: column;
          min-width: 0;
          line-height: 1.3;
        }

        #selected-person .name {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 14px;
          font-weight: 500;
        }

        #selected-person .gramps-id {
          font-size: 12px;
          color: var(--grampsjs-text-secondary-color);
        }

        #selected-person .chevron {
          flex: none;
          color: var(--grampsjs-text-secondary-color);
        }

        #controls .divider {
          display: inline-block;
          width: 1px;
          height: 24px;
          margin: 0 8px;
          background-color: var(--grampsjs-body-font-color-10);
        }

        #controls md-input-chip {
          --md-sys-color-outline: var(--grampsjs-body-font-color-30);
          --md-sys-color-primary: var(--grampsjs-body-font-color-40);
          max-width: 240px;
          margin: 0 4px;
        }

        @media (max-width: 599px) {
          #controls md-input-chip {
            max-width: 140px;
          }
        }

        #usage-menu {
          min-width: 13em;
          --md-menu-item-one-line-container-height: 48px;
        }

        #menu-controls md-filled-text-field {
          width: 6em;
        }

        md-fab {
          position: fixed;
          bottom: 32px;
          right: 32px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      grampsId: {type: String},
      _history: {type: Array},
      _currentTabId: {type: Number},
      _data: {type: Array},
      _expanded: {type: Object},
      _editMode: {type: Boolean},
      _chartState: {type: Object},
      _connectedPerson: {type: Object},
      _loadedUrl: {type: String},
    }
  }

  constructor() {
    super()
    this.grampsId = ''
    this._history = this.grampsId ? [this.grampsId] : []
    this._backTo = undefined
    this._currentTabId = getTreeViewTabIndex(DEFAULT_TREE_VIEW)
    this._appliedTreeDefaultView = null
    this._data = []
    this._dataChart = undefined
    this._dataUrl = ''
    // The URL of the people in `_data`
    this._loadedUrl = ''
    this._dataRequest = 0
    // The person the relationship chart shows the connection to, from the
    // URL, and that person when the chart's people do not include them
    this._connectedId = ''
    this._connectedPerson = null
    // The expanded branches of the shown chart and person, by the handle of
    // the person, with their Gramps ID and the direction of the branch
    this._branches = new Map()
    this._branchesOf = ''
    // The handles of the expanded branches that the fetched people include
    this._expanded = new Set()
    this._selectedPerson = undefined
    this._editMode = false
    this._chartState = {}
    // The timers of number settings waiting to be saved, by setting key
    this._settingTimers = new Map()
    this._boundSelectPerson = this._selectPerson.bind(this)
    this._boundToggleEditMode = this._toggleEditMode.bind(this)
    this._boundDisableEditMode = this._disableEditMode.bind(this)
    this._boundHandleChartKey = this._handleChartKey.bind(this)
  }

  get chart() {
    return TREE_VIEWS[this._currentTabId]
  }

  get definition() {
    return chartDefinitions[this.chart] ?? chartDefinitions.ancestor
  }

  get settingValues() {
    return chartSettingValues(this.definition, this.appState?.settings)
  }

  get chartState() {
    return this._chartState
  }

  setChartState(changes) {
    this._chartState = {...this._chartState, ...changes}
  }

  connectedCallback() {
    super.connectedCallback()
    window.addEventListener('pedigree:person-selected', this._boundSelectPerson)
    window.addEventListener('edit-mode:toggle', this._boundToggleEditMode)
    window.addEventListener('edit-mode:off', this._boundDisableEditMode)
    window.addEventListener('keydown', this._boundHandleChartKey)
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    window.removeEventListener(
      'pedigree:person-selected',
      this._boundSelectPerson
    )
    window.removeEventListener('edit-mode:toggle', this._boundToggleEditMode)
    window.removeEventListener('edit-mode:off', this._boundDisableEditMode)
    window.removeEventListener('keydown', this._boundHandleChartKey)
  }

  willUpdate(changed) {
    super.willUpdate(changed)
    if (this.active) {
      this._readPath()
    }
    // The history gets each newly shown person. Going back to the previous
    // person removes the last one instead, once that person is shown.
    if (this.grampsId && this.grampsId !== this._history.at(-1)) {
      if (this.grampsId === this._backTo) {
        this._history = this._history.slice(0, -1)
      } else {
        // limit history to 100 people
        this._history = [...this._history, this.grampsId].slice(-100)
      }
      this._backTo = undefined
    }
    // The selected person shown below the chart, who stays until the people
    // of a newly selected person arrive
    const selected = this._data.find(p => p.gramps_id === this.grampsId)
    if (selected) {
      this._selectedPerson = selected
    }
    // People fetched for another chart are not passed to a new chart
    if (this.chart !== this._dataChart) {
      this._dataChart = this.chart
      this._data = []
      this._dataUrl = ''
      this._loadedUrl = ''
      this._chartState = {}
    }
    // Expanded branches belong to one chart of one person
    const branchesOf = `${this.chart}:${this.grampsId}`
    if (branchesOf !== this._branchesOf) {
      this._branchesOf = branchesOf
      this._branches = new Map()
      this._expanded = new Set()
    }
  }

  update(changed) {
    super.update(changed)
    // A chart that changed during this update fetches in the next one
    if (this.chart === this._dataChart) {
      this._fetchIfNeeded()
    }
  }

  updated(changed) {
    super.updated(changed)
    if (this.active) {
      this._completePath()
    }
    if (changed.has('_currentTabId')) {
      fireEvent(this, 'edit-mode:off', {})
    }
  }

  handleUpdateStaleData() {
    if (this._dataUrl) {
      this._fetchData(this._dataUrl)
    }
  }

  // Fetches the people the chart needs when the request differs from the last
  // one, which happens when the selected person, the chart, the language or a
  // setting of the request changes
  _fetchIfNeeded() {
    if (!this.grampsId) {
      return
    }
    const url = chartDataUrl(
      this.definition,
      this.grampsId,
      this.settingValues,
      this.appState?.i18n?.lang,
      [...this._branches.values()],
      this._connectedId
        ? {
            grampsId: this._connectedId,
            dbInfo: this.appState?.dbInfo,
            bloodOnly: Boolean(this._chartState.bloodOnly),
          }
        : undefined
    )
    if (url !== this._dataUrl) {
      this._dataUrl = url
      this._fetchData(url)
    }
  }

  async _fetchData(url) {
    this._dataRequest += 1
    const request = this._dataRequest
    const expanded = new Set(this._branches.keys())
    this.loading = true
    const data = await this.appState.apiGet(url)
    if (request !== this._dataRequest) {
      return
    }
    this.loading = false
    if ('data' in data) {
      this.error = false
      this._data = data.data
      this._loadedUrl = url
      this._expanded = expanded
      // People without the selected person, such as no connection to
      // another person, leave no previous person below the chart
      if (!this._data.some(p => p.gramps_id === this.grampsId)) {
        this._selectedPerson = undefined
      }
      this._fetchConnectedPerson()
    } else if ('error' in data) {
      this.error = true
      this._errorMessage = data.error
    }
  }

  // Shows one more generation in a branch of the chart
  _expandBranch(e) {
    const {handle, direction} = e.detail
    const grampsId = this._data.find(
      person => person.handle === handle
    )?.gramps_id
    if (grampsId && !this._branches.has(handle)) {
      this._branches.set(handle, {grampsId, direction})
      this._fetchIfNeeded()
    }
  }

  renderContent() {
    if (this.grampsId === '') {
      return this._renderNoHomePerson()
    }
    const {editable} = this.definition
    return html`
      <div id="tabs">${this.renderTabs()}</div>
      <div style="position: relative;">
        <div id="controls">${this.renderControls()}</div>
        <div id="chart" @pedigree:expand-branch=${this._expandBranch}>
          ${this.renderChart()}
        </div>
        ${this.renderSelectedPerson()}
      </div>
      ${editable && this.appState.permissions.canEdit && !this._editMode
        ? this.renderFab()
        : ''}
      ${editable
        ? html`<grampsjs-tree-chart-add-person
            .appState="${this.appState}"
          ></grampsjs-tree-chart-add-person>`
        : ''}
    `
  }

  _handleTabChange(e) {
    this._navigate(e.detail.value, this.grampsId)
  }

  // A segmented control to switch between the charts
  renderTabs() {
    const options = [
      {
        value: 'ancestor',
        label: this._('Ancestor Tree'),
        icon: mdiFamilyTree,
        rotate: -90,
      },
      {
        value: 'descendant',
        label: this._('Descendant Tree'),
        icon: mdiFamilyTree,
        rotate: 90,
      },
      {
        value: 'hourglass',
        label: this._('Hourglass Graph'),
        icon: hourglassIconPath,
      },
      {
        value: 'relationship',
        label: this._('Relationship Graph'),
        icon: relationshipGraphIconPath,
      },
      {value: 'fan', label: this._('Fan Chart'), icon: chartFanIconPath},
      {value: 'lifespan', label: this._('Lifespans'), icon: mdiChartGantt},
    ]
    return html`
      <grampsjs-pill-toggle
        muted
        icons-only-narrow
        .ariaLabel="${this._('Family Tree')}"
        .options=${options}
        .selected=${this.chart}
        .appState=${this.appState}
        @pill-toggle:change=${this._handleTabChange}
      ></grampsjs-pill-toggle>
    `
  }

  renderChart() {
    const {definition} = this
    // The backend finds nobody when nothing connects the two people
    if (
      this._connectedId &&
      this._loadedUrl === this._dataUrl &&
      this._data.length === 0
    ) {
      return html`<p class="no-connection">
        ${this._('No relationship found')}
      </p>`
    }
    const chart = keyed(
      this.chart,
      definition.render({
        grampsId: this.grampsId,
        values: this.settingValues,
        data: this._data,
        canEdit: this._editMode,
        appState: this.appState,
        state: this._chartState,
        expanded: this._expanded,
        connectedId: this._connectedId,
      })
    )
    if (!definition.editable) {
      return chart
    }
    return html`
      <div @add-new-person-relation="${this._handleAddPersonRelation}">
        ${chart}
      </div>
    `
  }

  renderFab() {
    return html`
      <md-fab variant="primary" @click="${this._enableEditMode}">
        <grampsjs-icon
          slot="icon"
          .path="${mdiPencil}"
          color="currentColor"
        ></grampsjs-icon>
      </md-fab>
    `
  }

  renderControls() {
    return html`
      <md-icon-button
        @click=${this._backToHomePerson}
        ?disabled=${this.grampsId === this.settings.homePerson}
        aria-label="${this._('Home Person')}"
        id="button-home"
        ><grampsjs-icon
          path="${mdiHomeAccount}"
          color="currentColor"
        ></grampsjs-icon
      ></md-icon-button>
      <grampsjs-tooltip for="button-home" .appState="${this.appState}"
        >${this._('Home Person')}</grampsjs-tooltip
      >
      <md-icon-button
        @click=${this._prevPerson}
        ?disabled=${this._history.length < 2}
        aria-label="${this._('_Back')}"
        id="btn-back"
        ><grampsjs-icon
          path="${mdiArrowLeft}"
          color="currentColor"
        ></grampsjs-icon
      ></md-icon-button>
      <grampsjs-tooltip for="btn-back" .appState="${this.appState}"
        >${this._('_Back')}</grampsjs-tooltip
      >
      <span class="divider"></span>
      ${this.definition.zoomable ? this.renderViewportControls() : ''}
      ${this.definition.renderControls?.(this) ?? ''}
      <span class="divider"></span>
      ${this.definition.exportable ? this.renderExportControls() : ''}
      <md-icon-button
        id="btn-controls"
        aria-label="${this._('Preferences')}"
        @click=${this._openMenuControls}
        ><grampsjs-icon path="${mdiCog}" color="currentColor"></grampsjs-icon
      ></md-icon-button>
      <grampsjs-tooltip for="btn-controls" .appState="${this.appState}"
        >${this._('Preferences')}</grampsjs-tooltip
      >
      <md-dialog id="menu-controls">
        <div slot="content">
          <table>
            ${repeat(
              this.definition.settings,
              // Each setting has its own input, so that an input does not
              // keep what it showed for another chart's setting
              setting => setting.key,
              setting => html`
                <tr>
                  <td>${this._(setting.label)}</td>
                  <td>${this._renderSettingInput(setting)}</td>
                </tr>
              `
            )}
          </table>
        </div>
        <div slot="actions">
          <md-text-button @click="${this._resetSettings}"
            >${this._('Reset')}</md-text-button
          >
          <md-text-button @click="${this._closeMenuControls}"
            >${this._('Close')}</md-text-button
          >
        </div>
      </md-dialog>
    `
  }

  // The selected person, with the avatar of person lists, their name in the
  // chart's name display format and their Gramps ID, as a link to
  // their page
  renderSelectedPerson() {
    const profile = this._selectedPerson?.profile
    if (!profile) {
      return ''
    }
    const name = formatChartName(profile, this.settingValues.nameDisplayFormat)
    return html`
      <a
        id="selected-person"
        href="/${this._selectedPersonPath}"
        aria-label="${this._('Person Details')}: ${name}"
      >
        <span class="avatar"
          >${renderPersonAvatar(this._selectedPerson, profile.sex)}</span
        >
        <span class="text">
          <span class="name">${name}</span>
          <span class="gramps-id">${this._selectedPerson.gramps_id}</span>
        </span>
        <grampsjs-icon
          class="chevron"
          path="${mdiChevronRight}"
          color="currentColor"
          height="20"
          width="20"
        ></grampsjs-icon>
      </a>
      <grampsjs-tooltip for="selected-person" .appState="${this.appState}"
        >${this._('Person Details')}</grampsjs-tooltip
      >
    `
  }

  // Buttons for the chart viewport. Zooming uses the mouse wheel, pinching or
  // keys.
  renderViewportControls() {
    const button = (id, action, path, label) => html`
      <md-icon-button
        id=${id}
        aria-label="${this._(label)}"
        @click=${() => this._runViewportAction(action)}
        ><grampsjs-icon path="${path}" color="currentColor"></grampsjs-icon
      ></md-icon-button>
      <grampsjs-tooltip for=${id} .appState="${this.appState}"
        >${this._(label)}</grampsjs-tooltip
      >
    `
    return html`
      ${button(
        'btn-centre',
        'centre',
        mdiTargetAccount,
        'Center on selected person'
      )}
      ${button('btn-fit', 'fit', mdiFitToScreen, 'Fit to window')}
    `
  }

  // Saves the chart as an SVG file named after the selected person and the
  // chart
  renderExportControls() {
    return html`
      <grampsjs-download-button
        filename="${this.grampsId}-${this.chart}.svg"
        mimeType="image/svg+xml"
        .content=${() => this._chartComponent()?.svgDocument() ?? null}
        .appState="${this.appState}"
      ></grampsjs-download-button>
    `
  }

  // The component of the chart
  _chartComponent() {
    return this.renderRoot?.querySelector(
      '#chart grampsjs-tree-chart, #chart grampsjs-relationship-chart, #chart grampsjs-fan-chart, #chart grampsjs-lifespan-chart'
    )
  }

  // The viewport of the chart, if it has viewport controls
  _chartViewport() {
    if (!this.definition.zoomable) {
      return undefined
    }
    return this._chartComponent()?.viewport
  }

  _runViewportAction(action) {
    const viewport = this._chartViewport()
    if (viewport) {
      viewportActions[action](
        viewport,
        chartTransitionDuration(viewportDuration)
      )
    }
  }

  // Zooms and moves the chart with the keys in `viewportKeys`. Keys with a
  // modifier, keys typed into a field and keys for elements that handle them
  // themselves are left alone.
  _handleChartKey(e) {
    const action = viewportKeys[e.key]
    if (
      !action ||
      !this.active ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      isKeyEventInInput(e) ||
      e
        .composedPath()
        .some(el => keyHandlingElements.includes(el.tagName?.toLowerCase()))
    ) {
      return
    }
    if (!this._chartViewport()) {
      return
    }
    e.preventDefault()
    this._runViewportAction(action)
  }

  _renderSettingInput(setting) {
    const value = this.settingValues[setting.name]
    if (setting.type === 'select') {
      return html`
        <md-filled-select
          id="setting-${setting.name}"
          @change=${e => this._changeSetting(setting, e.target.value)}
        >
          ${map(
            setting.options,
            option => html`<md-select-option
              value="${option.value}"
              ?selected="${option.value === value}"
            >
              <div slot="headline">${this._(option.label)}</div>
            </md-select-option>`
          )}
        </md-filled-select>
      `
    }
    return html`
      <md-filled-text-field
        id="setting-${setting.name}"
        value=${value}
        type="number"
        min=${setting.min ?? nothing}
        @change=${e => this._changeNumberSetting(setting, e.target)}
      ></md-filled-text-field>
    `
  }

  _changeSetting(setting, value) {
    this.appState.updateSettings({[setting.key]: value}, false)
  }

  // Saves the value of a number setting's input, raised to its minimum, once it
  // has not changed for `numberSettingDelay`, and shows the saved value in the
  // input. An empty input is not saved.
  _changeNumberSetting(setting, input) {
    clearTimeout(this._settingTimers.get(setting.key))
    const value = parseInt(input.value, 10)
    if (Number.isNaN(value)) {
      this._settingTimers.delete(setting.key)
      return
    }
    this._settingTimers.set(
      setting.key,
      setTimeout(() => {
        this._settingTimers.delete(setting.key)
        const saved = clampSettingValue(setting, value)
        // The input binding does not update an input whose setting keeps
        // its value
        input.value = String(saved)
        this._changeSetting(setting, saved)
      }, numberSettingDelay)
    )
  }

  _resetSettings() {
    // A number setting waiting to be saved would undo its reset
    for (const timer of this._settingTimers.values()) {
      clearTimeout(timer)
    }
    this._settingTimers.clear()
    // The input of a setting whose saved value is the default would keep
    // showing an unsaved change
    for (const setting of this.definition.settings) {
      const input = this.renderRoot?.querySelector?.(`#setting-${setting.name}`)
      if (setting.type === 'number' && input) {
        input.value = String(setting.default)
      }
    }
    this.appState.updateSettings(
      Object.fromEntries(
        this.definition.settings.map(setting => [setting.key, setting.default])
      ),
      false
    )
  }

  _openMenuControls() {
    this.renderRoot.getElementById('menu-controls').show()
  }

  _closeMenuControls() {
    this.renderRoot.getElementById('menu-controls').close()
  }

  _enableEditMode() {
    if (!this.definition.editable) {
      return
    }
    this._editMode = true
    fireEvent(this, 'edit-mode:on', {
      title: this._('Edit'),
      hideDeleteButton: true,
    })
  }

  _disableEditMode() {
    this._editMode = false
  }

  _toggleEditMode() {
    if (
      !this.active ||
      !this.definition.editable ||
      !this.appState.permissions.canEdit
    ) {
      return
    }
    if (this._editMode) {
      this._disableEditMode()
      fireEvent(this, 'edit-mode:off', {})
    } else {
      this._enableEditMode()
    }
  }

  _handleAddPersonRelation(e) {
    const personData = this._data.find(p => p.handle === e.detail.handle)
    if (!personData) {
      return
    }
    this.renderRoot
      .querySelector('grampsjs-tree-chart-add-person')
      ?.open(personData)
  }

  // Shown whenever no home person is set. An empty tree has nobody to pick, so
  // users who can add people are shown how to start: creating a person or
  // importing. The first person created becomes the home person, which brings
  // the user straight back here with a chart to look at.
  _renderNoHomePerson() {
    // A missing object_counts counts as empty: person creation and import lead
    // somewhere either way, while the picker has nothing to offer an empty
    // tree.
    const hasPeople = this.appState.dbInfo?.object_counts?.people
    if (!hasPeople && this.appState.permissions?.canAdd) {
      return html`
        <div class="with-margin">
          <grampsjs-get-started
            .appState="${this.appState}"
          ></grampsjs-get-started>
        </div>
      `
    }
    // The Home link is the escape hatch for users whose permissions leave them
    // no action below.
    return html`
      <div class="with-margin">
        <p>
          ${this._('No Home Person set.')}
          <a href="/">${this._('Home')}</a>
        </p>
        ${hasPeople ? this._renderHomePersonPicker() : ''}
      </div>
    `
  }

  _renderHomePersonPicker() {
    return html`
      <md-filled-tonal-button
        id="select-home-person"
        @click="${this._openPicker}"
      >
        <grampsjs-icon
          slot="icon"
          path="${mdiPencil}"
          color="currentColor"
        ></grampsjs-icon>
        ${this._('Set _Home Person')}
      </md-filled-tonal-button>
      <grampsjs-form-select-object
        @select-object:changed="${this._handleHomePerson}"
        objectType="person"
        .appState="${this.appState}"
        id="homeperson-select"
        label="${this._('Select')}"
        fixedMenuPosition
        hideButton
      ></grampsjs-form-select-object>
    `
  }

  _openPicker() {
    this.renderRoot.querySelector('#homeperson-select')?.open()
  }

  _handleHomePerson(e) {
    const grampsId = e.detail.objects[0]?.object?.gramps_id
    if (grampsId) {
      this.appState.updateSettings({homePerson: grampsId}, true)
    }
    e.preventDefault()
    e.stopPropagation()
  }

  // Shows the previous person in the shown chart. The history is shortened
  // when that person arrives from the URL.
  _prevPerson() {
    this._backTo = this._history.at(-2)
    this._navigate(this.chart, this._backTo)
  }

  _backToHomePerson() {
    this._navigate(this.chart, this.settings.homePerson)
  }

  // Shows `grampsId` in `chart` by going to its URL, which adds an entry to
  // the browser history, or with `replace`, replaces the current one. The
  // relationship chart keeps the connected person, unless `connectedId`
  // names another one.
  _navigate(chart, grampsId, replace = false, connectedId = this._connectedId) {
    fireEvent(this, 'nav', {
      path: treeViewPath(
        chart,
        grampsId,
        chart === 'relationship' ? connectedId : ''
      ),
      replace,
    })
  }

  get _preferredView() {
    return this.settings?.treeDefaultView ?? DEFAULT_TREE_VIEW
  }

  // The chart for a URL without one: the preferred chart at first and when
  // it has changed since, otherwise the shown chart
  get _chartWithoutPath() {
    return this._preferredView === this._appliedTreeDefaultView
      ? this.chart
      : this._preferredView
  }

  // Reads the chart and the person from the URL, /tree/<chart>/<grampsId>. A
  // URL without a chart gets `_chartWithoutPath`, one with an unknown chart
  // the preferred chart. A URL without a person keeps the shown person, at
  // first the home person.
  //
  // The relationship chart reads the person it connects to from
  // /tree/relationship/<grampsId>/<connectedId>, if the backend can find the
  // people between the two. The connected person stays in the URL until the
  // backend's metadata, which says whether it can, has arrived.
  _readPath() {
    const {pageId, pageId2, pageId3} = this.appState?.path ?? {}
    const dbInfo = this.appState?.dbInfo
    let chart = this._chartWithoutPath
    if (TREE_VIEWS.includes(pageId)) {
      chart = pageId
    } else if (pageId) {
      chart = this._preferredView
    }
    this._currentTabId = getTreeViewTabIndex(chart)
    this._appliedTreeDefaultView = this._preferredView
    this.grampsId = pageId2 || this.grampsId || this.settings?.homePerson || ''
    this._connectedId =
      chart === 'relationship' && (!dbInfo || hasConnectionRule(dbInfo))
        ? pageId3 || ''
        : ''
  }

  // Replaces a URL that does not name the shown chart and person, and the
  // connected person, with one that does
  _completePath() {
    const {pageId = '', pageId2 = '', pageId3 = ''} = this.appState?.path ?? {}
    if (
      pageId !== this.chart ||
      pageId2 !== this.grampsId ||
      pageId3 !== this._connectedId
    ) {
      this._navigate(this.chart, this.grampsId, true)
    }
  }

  // The Gramps ID of the person the relationship chart shows the connection
  // to, or ''
  get connectedId() {
    return this._connectedId
  }

  // The name of the connected person, in the chart's name format, once known
  get connectedName() {
    const person =
      this._data.find(p => p.gramps_id === this._connectedId) ??
      (this._connectedPerson?.gramps_id === this._connectedId
        ? this._connectedPerson
        : null)
    return person?.profile
      ? formatChartName(person.profile, this.settingValues.nameDisplayFormat)
      : ''
  }

  // Shows how the shown person is related to the person with `grampsId`, or
  // with '', removes the connection
  connectTo(grampsId) {
    this._navigate(this.chart, this.grampsId, false, grampsId)
  }

  // Fetches the connected person when the people of the chart do not
  // include them, because nothing connects the two
  async _fetchConnectedPerson() {
    const grampsId = this._connectedId
    if (
      !grampsId ||
      this._connectedPerson?.gramps_id === grampsId ||
      this._data.some(p => p.gramps_id === grampsId)
    ) {
      return
    }
    const data = await this.appState.apiGet(
      `/api/people/?gramps_id=${encodeURIComponent(
        grampsId
      )}&profile=self&locale=${this.appState.i18n?.lang || 'en'}`
    )
    const [person] = data?.data ?? []
    // The connection may have changed while the person was loading
    if (person && grampsId === this._connectedId) {
      this._connectedPerson = person
    }
  }

  get _selectedPersonPath() {
    return `person/${this._selectedPerson?.gramps_id ?? this.grampsId}`
  }

  // Shows a person selected in a chart or elsewhere, such as on a person's
  // page, in the chart that is shown or that a URL without a chart would get
  // A person selected elsewhere is shown without a connection.
  _selectPerson(event) {
    const chart = this.active ? this.chart : this._chartWithoutPath
    this._navigate(
      chart,
      event.detail.grampsId,
      false,
      this.active ? this._connectedId : ''
    )
  }
}

window.customElements.define('grampsjs-view-tree', GrampsjsViewTree)
