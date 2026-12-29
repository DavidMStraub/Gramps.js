import {html} from 'lit'

import '@material/web/chips/filter-chip.js'
import '@material/web/chips/input-chip'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/menu/menu'
import '@material/web/menu/menu-item'
import {
  mdiChartGantt,
  mdiFamilyTree,
  mdiMagnifyMinusOutline,
  mdiMagnifyPlusOutline,
  mdiPalette,
  mdiTransitConnectionVariant,
} from '@mdi/js'

import {connectionRule} from '../components/GrampsjsConnectionChart.js'
import {hasConnectionRule} from '../components/GrampsjsPersonRelationship.js'
import '../components/GrampsjsFanChart.js'
import '../components/GrampsjsFormSelectObject.js'
import '../components/GrampsjsIcon.js'
import '../components/GrampsjsLifespanChart.js'
import '../components/GrampsjsRelationshipChart.js'
import '../components/GrampsjsTooltip.js'
import '../components/GrampsjsTreeChart.js'
import {
  chartFanIconPath,
  hourglassIconPath,
  relationshipGraphIconPath,
} from '../icons.js'
import {isPluginChartId} from '../plugins/charts.js'
import {arePluginsSettled, getChart, getCharts} from '../plugins/registry.js'
import {DEFAULT_TREE_VIEW} from '../treeDefaults.js'
import {chartNameDisplayFormat, menuSelectionHandler} from '../util.js'
import {pluginChartDefinition} from './pluginChartDefinition.js'

// A chart definition describes one chart of the tree view:
// - `title` and `icon`: how the chart is shown in the list of charts, with
//   the icon turned by `iconRotate` degrees, if given.
// - `settings`: the settings in the settings dialog. Each is stored in the
//   user settings under `key` and has a `name` in the setting values, a
//   `label`, a `type` and a `default`. A 'number' setting can have a `min`
//   and a `max`; a 'slider' setting has both and can have a `step`;
//   a 'select' setting has `options`, each with a `value` and a `label`.
// - `pluginKey`: for the chart of a plugin, the key of the plugin, which
//   translates the title and the settings.
// - `editable`: whether people can be added to the chart in edit mode.
// - `zoomable`: whether the chart has zoom and pan controls and keys.
// - `exportable`: whether the chart can be downloaded as an SVG file. Its
//   component returns the file from `svgDocument()`.
// - `request(grampsId, values, branches, connection)`: the filter rules and
//   extensions of the people the chart needs. In tree charts, `branches`
//   lists the people whose branches show one more generation, each with its
//   `grampsId` and `direction`, 'ancestors' or 'descendants'. In the
//   relationship chart, a `connection` with the `grampsId` of another person
//   asks for the people between the two, with `dbInfo` and `bloodOnly`.
// - `render({grampsId, values, data, canEdit, appState, state, expanded,
//   connectedId})`: the chart component. `state` holds options that are not
//   stored, such as the fan chart colour, `expanded` the handles of the
//   people whose branches show one more generation, and `connectedId` the
//   Gramps ID of the person the relationship chart connects to.
// - `connection`, optional: whether the chart can show how the person is
//   related to another one, whose Gramps ID is then in the URL.
// - `renderControls(view)`, optional: controls after the common ones.
//
// Generation settings count the generations beyond the selected person.
// Chart components and filter rules also count the selected person's
// generation.

const treeExtend = 'event_ref_list,primary_parent_family,family_list'

const ancestorRule = (grampsId, generations) => ({
  name: 'IsLessThanNthGenerationAncestorOf',
  values: [grampsId, generations],
})

const descendantRule = (grampsId, generations) => ({
  name: 'IsLessThanNthGenerationDescendantOf',
  values: [grampsId, generations],
})

// The person and their parents or children, for a branch that shows one
// more generation
const branchRule = ({grampsId, direction}) =>
  direction === 'ancestors'
    ? ancestorRule(grampsId, 2)
    : descendantRule(grampsId, 2)

// Filter rules for the ancestors and descendants of a person, and for the
// parents or children of the people in `branches`
function treeRules(
  grampsId,
  ancestorGenerations,
  descendantGenerations,
  branches = []
) {
  return {
    function: 'or',
    rules: [
      ancestorRule(grampsId, ancestorGenerations),
      descendantRule(grampsId, descendantGenerations),
      ...branches.map(branchRule),
    ],
  }
}

const nameDisplayFormatSetting = key => ({
  name: 'nameDisplayFormat',
  key,
  label: 'Name Display Format',
  type: 'select',
  options: Object.values(chartNameDisplayFormat).map(format => ({
    value: format,
    label: format,
  })),
  default: chartNameDisplayFormat.surnameThenGiven,
})

// Whether generations run in columns or in rows, with ancestors above. As
// in Gramps, the arrows point where the chart grows: towards the ancestors,
// or for a chart of descendants only, towards them.
const orientationSetting = (key, {descendants = false} = {}) => ({
  name: 'orientation',
  key,
  label: 'Tree direction',
  type: 'select',
  options: [
    {
      value: 'horizontal',
      label: descendants ? 'Horizontal (←)' : 'Horizontal (→)',
    },
    {value: 'vertical', label: descendants ? 'Vertical (↓)' : 'Vertical (↑)'},
  ],
  default: 'horizontal',
})

const ancestorsSetting = (key, defaultValue) => ({
  name: 'ancestors',
  key,
  label: 'Max Ancestor Generations',
  type: 'number',
  min: 1,
  default: defaultValue,
})

const descendantsSetting = (key, defaultValue) => ({
  name: 'descendants',
  key,
  label: 'Max Descendant Generations',
  type: 'number',
  min: 1,
  default: defaultValue,
})

const fanColors = {
  nEvents: 'Number of events',
  nNotes: 'Number of notes',
  birthYear: 'Birth year',
  deathYear: 'Death year',
  age: 'Age',
  surname: 'Surname',
  religion: 'Religion',
  nPaths: 'Ancestor frequency',
}

// The colour control of the fan chart: a palette button that opens the menu of
// colours or, once a colour is chosen, a chip with that colour that opens the
// menu and can be removed
function renderFanColorControls(view) {
  const {color} = view.chartState
  const setColor = value => view.setChartState({color: value})
  const openMenu = () => {
    view.renderRoot.querySelector('#usage-menu').open = true
  }
  const control =
    color && fanColors[color]
      ? html`
          <md-input-chip
            id="btn-color"
            label="${view._(fanColors[color])}"
            @click=${openMenu}
            @remove=${e => {
              // The chip is replaced by the palette button on the next
              // render, so it does not remove itself
              e.preventDefault()
              setColor('')
            }}
          >
            <svg viewBox="0 0 24 24" slot="icon">
              <path d="${mdiPalette}" />
            </svg>
          </md-input-chip>
        `
      : html`
          <md-icon-button
            @click=${openMenu}
            aria-label="${view._('Color')}"
            id="btn-color"
          >
            <grampsjs-icon
              path="${mdiPalette}"
              color="currentColor"
            ></grampsjs-icon>
          </md-icon-button>
        `
  return html`
    ${control}
    <grampsjs-tooltip for="btn-color" .appState="${view.appState}"
      >${view._('Color')}</grampsjs-tooltip
    >
    <span style="position: relative">
      <md-menu
        id="usage-menu"
        anchor="btn-color"
        positioning="popover"
        skip-restore-focus
        @close-menu=${menuSelectionHandler(item =>
          setColor(item.dataset.value)
        )}
      >
        ${Object.keys(fanColors).map(
          value => html`
            <md-menu-item data-value="${value}">
              <div slot="headline">${view._(fanColors[value])}</div>
            </md-menu-item>
          `
        )}
      </md-menu>
    </span>
  `
}

// Buttons that zoom the time axis of the lifespan chart
function renderLifespanZoomControls(view) {
  const button = (id, action, path, label) => html`
    <md-icon-button
      id=${id}
      aria-label="${view._(label)}"
      @click=${() => view._runViewportAction(action)}
      ><grampsjs-icon path="${path}" color="currentColor"></grampsjs-icon
    ></md-icon-button>
    <grampsjs-tooltip for=${id} .appState="${view.appState}"
      >${view._(label)}</grampsjs-tooltip
    >
  `
  return html`
    ${button('btn-zoom-in', 'zoomIn', mdiMagnifyPlusOutline, 'Zoom in')}
    ${button('btn-zoom-out', 'zoomOut', mdiMagnifyMinusOutline, 'Zoom out')}
  `
}

// The controls of a chart with a `connection`: a button that opens a
// person picker or, while the chart shows how the person is related to
// another one, a chip with that person's name that removes the connection,
// and a chip that restricts the connection to blood relatives. The backend
// needs the fast connection rule.
function renderConnectionControls(view) {
  if (!hasConnectionRule(view.appState?.dbInfo)) {
    return ''
  }
  const {connectedId} = view
  const picker = html`
    <grampsjs-form-select-object
      id="connection-select"
      objectType="person"
      .appState="${view.appState}"
      label="${view._('Connection to another person')}"
      fixedMenuPosition
      hideButton
      @select-object:changed=${e => {
        e.stopPropagation()
        const grampsId = e.detail.objects[0]?.object?.gramps_id
        if (grampsId) {
          view.connectTo(grampsId)
        }
      }}
    ></grampsjs-form-select-object>
  `
  if (!connectedId) {
    return html`
      <md-icon-button
        id="btn-connection"
        aria-label="${view._('Connection to another person')}"
        @click=${() =>
          view.renderRoot.querySelector('#connection-select').open()}
        ><grampsjs-icon
          path="${mdiTransitConnectionVariant}"
          color="currentColor"
        ></grampsjs-icon
      ></md-icon-button>
      <grampsjs-tooltip for="btn-connection" .appState="${view.appState}"
        >${view._('Connection to another person')}</grampsjs-tooltip
      >
      ${picker}
    `
  }
  return html`
    <md-input-chip
      id="chip-connection"
      label="${view.connectedName || connectedId}"
      @click=${() => view.renderRoot.querySelector('#connection-select').open()}
      @remove=${e => {
        // The chip is replaced by the button on the next render, so it does
        // not remove itself
        e.preventDefault()
        view.connectTo('')
      }}
    >
      <svg viewBox="0 0 24 24" slot="icon">
        <path d="${mdiTransitConnectionVariant}" />
      </svg>
    </md-input-chip>
    <grampsjs-tooltip for="chip-connection" .appState="${view.appState}"
      >${view._('Connection to another person')}</grampsjs-tooltip
    >
    <md-filter-chip
      id="chip-blood"
      label="${view._('Blood relatives only')}"
      ?selected=${Boolean(view.chartState.bloodOnly)}
      @click=${e => view.setChartState({bloodOnly: e.target.selected})}
    ></md-filter-chip>
    ${picker}
  `
}

export const chartDefinitions = {
  ancestor: {
    title: 'Ancestor Tree',
    icon: mdiFamilyTree,
    iconRotate: -90,
    settings: [
      ancestorsSetting('treeChartAnc', 3),
      orientationSetting('treeChartOrientation'),
      nameDisplayFormatSetting('treeChartNameDisplayFormat'),
    ],
    editable: true,
    zoomable: true,
    exportable: true,
    request: (grampsId, {ancestors}, branches) => ({
      rules: treeRules(grampsId, ancestors + 1, 2, branches),
      extend: treeExtend,
    }),
    render: ({grampsId, values, data, canEdit, appState, expanded}) => html`
      <grampsjs-tree-chart
        ancestors
        grampsId=${grampsId}
        nAnc=${values.ancestors + 1}
        nDesc="2"
        ?vertical=${values.orientation === 'vertical'}
        nameDisplayFormat=${values.nameDisplayFormat}
        ?canEdit="${canEdit}"
        .data=${data}
        .expanded=${expanded}
        .appState="${appState}"
      >
      </grampsjs-tree-chart>
    `,
  },

  descendant: {
    title: 'Descendant Tree',
    icon: mdiFamilyTree,
    iconRotate: 90,
    settings: [
      descendantsSetting('descendantChartDesc', 1),
      orientationSetting('descendantChartOrientation', {descendants: true}),
      nameDisplayFormatSetting('descendantChartNameDisplayFormat'),
    ],
    editable: true,
    zoomable: true,
    exportable: true,
    request: (grampsId, {descendants}, branches) => ({
      rules: treeRules(grampsId, 2, descendants + 1, branches),
      extend: treeExtend,
    }),
    render: ({grampsId, values, data, canEdit, appState, expanded}) => html`
      <grampsjs-tree-chart
        descendants
        grampsId=${grampsId}
        nAnc="2"
        nDesc=${values.descendants + 1}
        ?vertical=${values.orientation === 'vertical'}
        nameDisplayFormat=${values.nameDisplayFormat}
        ?canEdit="${canEdit}"
        .data=${data}
        .expanded=${expanded}
        gapX="60"
        .appState="${appState}"
      >
      </grampsjs-tree-chart>
    `,
  },

  hourglass: {
    title: 'Hourglass Graph',
    icon: hourglassIconPath,
    settings: [
      ancestorsSetting('hourglassChartAnc', 2),
      descendantsSetting('hourglassChartDesc', 1),
      orientationSetting('hourglassChartOrientation'),
      nameDisplayFormatSetting('hourglassChartNameDisplayFormat'),
    ],
    editable: true,
    zoomable: true,
    exportable: true,
    request: (grampsId, {ancestors, descendants}, branches) => ({
      rules: treeRules(grampsId, ancestors + 1, descendants + 1, branches),
      extend: treeExtend,
    }),
    render: ({grampsId, values, data, canEdit, appState, expanded}) => html`
      <grampsjs-tree-chart
        ancestors
        descendants
        grampsId=${grampsId}
        nAnc=${values.ancestors + 1}
        nDesc=${values.descendants + 1}
        ?vertical=${values.orientation === 'vertical'}
        nameDisplayFormat=${values.nameDisplayFormat}
        ?canEdit="${canEdit}"
        .data=${data}
        .expanded=${expanded}
        gapX="60"
        .appState="${appState}"
      >
      </grampsjs-tree-chart>
    `,
  },

  relationship: {
    title: 'Relationship Graph',
    icon: relationshipGraphIconPath,
    connection: true,
    settings: [
      {
        name: 'separation',
        key: 'relationshipChartAnc',
        label: 'Max Degree of Separation',
        type: 'number',
        min: 0,
        default: 2,
      },
      nameDisplayFormatSetting('relationshipChartNameDisplayFormat'),
    ],
    editable: true,
    zoomable: true,
    exportable: true,
    // The people within the degree of separation, or with a connection to
    // another person, the people on the shortest chains between the two
    request: (grampsId, {separation}, branches, connection) => ({
      rules: {
        function: 'or',
        rules: [
          connection?.grampsId
            ? connectionRule(connection.dbInfo, grampsId, connection.grampsId, {
                bloodOnly: connection.bloodOnly,
              })
            : {name: 'DegreesOfSeparation', values: [grampsId, separation]},
        ],
      },
      // The chart also shows other parent families, such as adoptive parents
      extend: `${treeExtend},parent_family_list`,
    }),
    render: ({grampsId, values, data, canEdit, appState, connectedId}) => html`
      <grampsjs-relationship-chart
        grampsId=${grampsId}
        connectedId=${connectedId ?? ''}
        nameDisplayFormat=${values.nameDisplayFormat}
        ?canEdit="${canEdit}"
        .data=${data}
        .appState="${appState}"
      >
      </grampsjs-relationship-chart>
    `,
    renderControls: view => renderConnectionControls(view),
  },

  fan: {
    title: 'Fan Chart',
    icon: chartFanIconPath,
    settings: [
      ancestorsSetting('fanChartAnc', 4),
      nameDisplayFormatSetting('fanChartNameDisplayFormat'),
      // The 2-way fan chart has the family of the person below the ancestors
      {
        name: 'type',
        key: 'fanChartType',
        label: 'Fan chart type',
        type: 'select',
        options: [
          {value: 'ancestor', label: 'Fan Chart'},
          {value: 'twoWay', label: '2-Way Fan Chart'},
        ],
        default: 'ancestor',
      },
    ],
    editable: false,
    zoomable: true,
    exportable: true,
    request: (grampsId, {ancestors, type}) => {
      const rules = treeRules(grampsId, ancestors + 1, 2)
      if (type === 'twoWay') {
        // The partner is one degree away
        rules.rules.push({name: 'DegreesOfSeparation', values: [grampsId, 1]})
      }
      return {rules, extend: treeExtend}
    },
    render: ({grampsId, values, data, appState, state}) => html`
      <grampsjs-fan-chart
        ?family=${values.type === 'twoWay'}
        grampsId=${grampsId}
        depth=${values.ancestors + 1}
        .data=${data}
        .appState="${appState}"
        color="${state.color ?? ''}"
        nameDisplayFormat=${values.nameDisplayFormat}
      >
      </grampsjs-fan-chart>
    `,
    renderControls: renderFanColorControls,
  },

  // Lifespans of the ancestors on one time axis, and the children of the
  // selected person below them. Its viewport is the time axis, which the zoom
  // buttons zoom, so touch devices can zoom it too. There is no export, and no
  // people can be added to it.
  lifespan: {
    title: 'Lifespans',
    icon: mdiChartGantt,
    settings: [
      ancestorsSetting('lifespanChartAnc', 3),
      nameDisplayFormatSetting('lifespanChartNameDisplayFormat'),
    ],
    editable: false,
    zoomable: true,
    exportable: false,
    request: (grampsId, {ancestors}) => ({
      rules: treeRules(grampsId, ancestors + 1, 2),
      extend: treeExtend,
    }),
    render: ({grampsId, values, data, appState}) => html`
      <grampsjs-lifespan-chart
        grampsId=${grampsId}
        depth=${values.ancestors + 1}
        .data=${data}
        .appState="${appState}"
        nameDisplayFormat=${values.nameDisplayFormat}
      >
      </grampsjs-lifespan-chart>
    `,
    renderControls: renderLifespanZoomControls,
  },
}

// The definitions of plugin charts, by the chart in the registry
const pluginDefinitions = new WeakMap()

function pluginDefinition(chart) {
  if (!pluginDefinitions.has(chart)) {
    pluginDefinitions.set(chart, {
      ...pluginChartDefinition(chart),
      renderControls: chart.connection ? renderConnectionControls : undefined,
    })
  }
  return pluginDefinitions.get(chart)
}

// The charts of the tree view in the order they are shown, the built-in ones
// before those of plugins, each its definition with its `id`
export function treeCharts() {
  return [
    ...Object.entries(chartDefinitions).map(([id, definition]) => ({
      ...definition,
      id,
    })),
    ...getCharts().map(chart => ({...pluginDefinition(chart), id: chart.id})),
  ]
}

export function isTreeChart(id) {
  return Object.hasOwn(chartDefinitions, id) || getChart(id) !== undefined
}

// Whether the chart may still come from a plugin that is not loaded yet
export function isTreeChartPending(id) {
  return isPluginChartId(id) && !isTreeChart(id) && !arePluginsSettled()
}

// Returns the ID of a chart, or of the default chart if there is no such chart
export function knownTreeChart(id) {
  return isTreeChart(id) ? id : DEFAULT_TREE_VIEW
}

export function chartDefinition(id) {
  const chart = getChart(id)
  return chart ? pluginDefinition(chart) : chartDefinitions[knownTreeChart(id)]
}

// Returns the API URL of the people a chart needs
export function chartDataUrl(
  definition,
  grampsId,
  values,
  lang,
  branches,
  connection
) {
  const {rules, extend} = definition.request(
    grampsId,
    values,
    branches,
    connection
  )
  return `/api/people/?rules=${encodeURIComponent(
    JSON.stringify(rules)
  )}&locale=${lang || 'en'}&profile=self${extend ? `&extend=${extend}` : ''}`
}
