import {LitElement, css, html, nothing} from 'lit'
import {map} from 'lit/directives/map.js'
import {repeat} from 'lit/directives/repeat.js'

import '@material/web/button/text-button.js'
import '@material/web/dialog/dialog.js'
import '@material/web/select/filled-select.js'
import '@material/web/select/select-option.js'
import '@material/web/slider/slider.js'
import '@material/web/textfield/filled-text-field.js'

import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {translate} from '../plugins/registry.js'
import {fireEvent} from '../util.js'
import {clampSettingValue} from '../views/chartSettings.js'

// Milliseconds a number setting waits after its last change before it is
// saved, so that clicking through the steps of the field fetches the people
// of the chart once
const numberSettingDelay = 600

// The settings dialog of a chart. `settings` are those of the chart's
// definition, see treeChartDefinitions.js, and `values` their values by name.
// The plugin with the `pluginKey` translates the settings of its charts.
// Fires `chart-settings:changed` with the `changes` to save, by the key of the
// setting.
export class GrampsjsChartSettings extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        md-filled-text-field {
          width: 6em;
        }
      `,
    ]
  }

  static get properties() {
    return {
      pluginKey: {type: String},
      settings: {type: Array},
      values: {type: Object},
    }
  }

  constructor() {
    super()
    this.pluginKey = undefined
    this.settings = []
    this.values = {}
    // The timers of number settings waiting to be saved, by setting key
    this._settingTimers = new Map()
  }

  _label(s) {
    return translate(this.pluginKey, s, this.appState?.i18n)
  }

  render() {
    return html`
      <md-dialog>
        <div slot="content">
          <table>
            ${repeat(
              this.settings,
              // Each setting has its own input, so that an input does not
              // keep what it showed for another chart's setting
              setting => setting.key,
              setting => html`
                <tr>
                  <td>${this._label(setting.label)}</td>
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
          <md-text-button @click="${this._close}"
            >${this._('Close')}</md-text-button
          >
        </div>
      </md-dialog>
    `
  }

  show() {
    this.renderRoot.querySelector('md-dialog').show()
  }

  _close() {
    this.renderRoot.querySelector('md-dialog').close()
  }

  _fireChanges(changes) {
    fireEvent(this, 'chart-settings:changed', {changes})
  }

  _renderSettingInput(setting) {
    const value = this.values[setting.name]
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
              <div slot="headline">${this._label(option.label)}</div>
            </md-select-option>`
          )}
        </md-filled-select>
      `
    }
    if (setting.type === 'slider') {
      return html`
        <md-slider
          id="setting-${setting.name}"
          aria-label=${this._label(setting.label)}
          labeled
          min=${setting.min}
          max=${setting.max}
          step=${setting.step ?? 1}
          .value=${value}
          @change=${e => this._changeSetting(setting, e.target.value)}
        ></md-slider>
      `
    }
    return html`
      <md-filled-text-field
        id="setting-${setting.name}"
        value=${value}
        type="number"
        min=${setting.min ?? nothing}
        max=${setting.max ?? nothing}
        @change=${e => this._changeNumberSetting(setting, e.target)}
      ></md-filled-text-field>
    `
  }

  _changeSetting(setting, value) {
    this._fireChanges({[setting.key]: value})
  }

  // Saves the value of a number setting's input, within its limits, once it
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
    for (const setting of this.settings) {
      const input = this.renderRoot?.querySelector?.(`#setting-${setting.name}`)
      if (setting.type === 'number' && input) {
        input.value = String(setting.default)
      }
    }
    this._fireChanges(
      Object.fromEntries(
        this.settings.map(setting => [setting.key, setting.default])
      )
    )
  }
}

window.customElements.define('grampsjs-chart-settings', GrampsjsChartSettings)
