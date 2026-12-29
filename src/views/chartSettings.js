// Returns a number setting's value within its limits
export function clampSettingValue({min = -Infinity, max = Infinity}, value) {
  return Math.min(Math.max(value, min), max)
}

// Returns the value a setting takes for `value`, or undefined if it cannot have
// it, such as one stored before a plugin changed the setting
export function validSettingValue(setting, value) {
  if (setting.type === 'select') {
    return setting.options.find(option => option.value === value)?.value
  }
  if (!Number.isFinite(value)) {
    return undefined
  }
  return clampSettingValue(
    setting,
    setting.type === 'number' ? Math.round(value) : value
  )
}

// Returns the values of a chart's settings by name, from the user settings or
// the defaults
export function chartSettingValues(definition, settings = {}) {
  return Object.fromEntries(
    definition.settings.map(setting => [
      setting.name,
      validSettingValue(setting, settings[setting.key]) ?? setting.default,
    ])
  )
}

// Returns what to save for new values by name, by the key of the setting.
// Leaves out values that the chart's settings cannot have.
export function chartSettingChanges(definition, values = {}) {
  return Object.fromEntries(
    definition.settings
      .map(setting => [
        setting.key,
        validSettingValue(setting, values[setting.name]),
      ])
      .filter(([, value]) => value !== undefined)
  )
}
