/*
Checks of the charts plugins register for the tree view
*/

// A chart's ID, <plugin key>.<chart name>, is the chart in the URL of the tree
// view and in the user's settings. Neither built-in charts nor plugin keys and
// chart names contain a dot.
export const chartId = (key, name) => `${key}.${name}`

export const isPluginChartId = id => typeof id === 'string' && id.includes('.')

const SETTING_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9]*$/
const SETTING_TYPES = ['number', 'slider', 'select']

const isText = value => typeof value === 'string' && value !== ''

function checkSetting(setting) {
  const {name, label, type, options, min, max, step} = setting ?? {}
  if (!SETTING_NAME_PATTERN.test(name ?? '')) {
    throw new Error(`Invalid setting name: ${name}`)
  }
  if (!isText(label)) {
    throw new Error(`The setting "${name}" has no label`)
  }
  if (!SETTING_TYPES.includes(type)) {
    throw new Error(`The setting "${name}" has an unknown type: ${type}`)
  }
  if (type === 'select') {
    if (
      !Array.isArray(options) ||
      !options.every(option => isText(option?.value) && isText(option?.label))
    ) {
      throw new Error(`The options of "${name}" need a value and a label`)
    }
    if (!options.some(option => option.value === setting.default)) {
      throw new Error(`The default of "${name}" is not one of its options`)
    }
    return
  }
  if (type === 'slider' && (min === undefined || max === undefined)) {
    throw new Error(`The slider "${name}" needs a min and a max`)
  }
  if (
    !Number.isFinite(setting.default) ||
    [min, max, step].some(
      value => value !== undefined && !Number.isFinite(value)
    )
  ) {
    throw new Error(`The default and limits of "${name}" must be numbers`)
  }
  if (
    type === 'number' &&
    [setting.default, min ?? 0, max ?? 0].some(
      value => !Number.isInteger(value)
    )
  ) {
    throw new Error(`The setting "${name}" must have whole numbers`)
  }
}

// Throws if a chart lacks what the tree view needs from it
export function checkChart({name, title, icon = '', request, settings = []}) {
  if (!isText(title)) {
    throw new Error(`The chart "${name}" has no title`)
  }
  if (typeof icon !== 'string') {
    throw new Error(`The icon of the chart "${name}" is not an SVG path`)
  }
  if (typeof request !== 'function') {
    throw new Error(`The chart "${name}" has no request function`)
  }
  if (!Array.isArray(settings)) {
    throw new Error(`The settings of the chart "${name}" are not a list`)
  }
  settings.forEach(checkSetting)
  if (new Set(settings.map(setting => setting.name)).size < settings.length) {
    throw new Error(`The chart "${name}" has two settings of the same name`)
  }
}
