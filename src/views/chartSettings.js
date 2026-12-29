// Returns a number setting's value raised to its minimum
export function clampSettingValue(setting, value) {
  return setting.min === undefined ? value : Math.max(value, setting.min)
}

// Returns the values of a chart's settings by name, from the user settings or
// the defaults
export function chartSettingValues(definition, settings = {}) {
  return Object.fromEntries(
    definition.settings.map(setting => {
      const value = settings[setting.key] ?? setting.default
      // A stored value outside the limits counts as the nearest limit
      return [
        setting.name,
        setting.type === 'number' ? clampSettingValue(setting, value) : value,
      ]
    })
  )
}
