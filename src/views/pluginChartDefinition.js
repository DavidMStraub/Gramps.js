import {html as staticHtml, unsafeStatic} from 'lit/static-html.js'

// The definition of a chart from a plugin, in the form of the built-in ones in
// treeChartDefinitions.js. Its settings are stored under the ID of the chart,
// so they cannot collide with those of the app or of other plugins.
export function pluginChartDefinition(chart) {
  // The registry only accepts valid custom element names, so the tag is safe
  // to put into the template
  const tag = unsafeStatic(chart.tag)
  return {
    pluginKey: chart.key,
    title: chart.title,
    icon: chart.icon,
    settings: chart.settings.map(setting => ({
      ...setting,
      key: `plugin.${chart.id}.${setting.name}`,
    })),
    editable: false,
    zoomable: false,
    exportable: false,
    connection: chart.connection,
    request: (grampsId, values, branches, connection) => {
      const {rules, extend} =
        chart.request({
          grampsId,
          values,
          connectedId: connection?.grampsId ?? '',
          bloodOnly: connection?.bloodOnly ?? false,
        }) ?? {}
      if (!Array.isArray(rules?.rules)) {
        throw new Error(`The chart "${chart.id}" requested no people`)
      }
      return {rules, extend}
    },
    render: ({grampsId, values, data, appState, state, connectedId}) =>
      staticHtml`<${tag}
        class="plugin-chart"
        .active=${true}
        .appState=${appState}
        .grampsId=${grampsId}
        .connectedId=${connectedId ?? ''}
        .bloodOnly=${Boolean(state?.bloodOnly)}
        .values=${values}
        .data=${data}
      ></${tag}>`,
  }
}
