/*
Settings tab listing the loaded plugins and their views. Owners choose which
views the main menu shows.
*/

import {html, css} from 'lit'
import '@material/web/switch/switch.js'
import {mdiPuzzleOutline} from '@mdi/js'

import {GrampsjsView} from './GrampsjsView.js'
import '../components/GrampsjsIcon.js'
import {TREE_CONFIG_PLUGIN_MENU} from '../api.js'
import {getPlugins, getViews, translate} from '../plugins/registry.js'
import {fireEvent} from '../util.js'

export class GrampsjsViewSettingsPlugins extends GrampsjsView {
  static get styles() {
    return [
      super.styles,
      css`
        h3 {
          font-size: 1.1em;
          font-weight: 500;
          margin: 2em 0 0.5em;
        }

        h3:first-child {
          margin-top: 0;
        }

        p {
          margin: 0 0 0.5em;
        }

        .views {
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin-top: 16px;
          max-width: 30em;
        }

        .view {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 24px;
        }

        .view a {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .view label {
          display: flex;
          align-items: center;
          gap: 12px;
          white-space: nowrap;
        }
      `,
    ]
  }

  constructor() {
    super()
    this._handlePluginsChanged = () => this.requestUpdate()
  }

  connectedCallback() {
    super.connectedCallback()
    window.addEventListener('plugins:changed', this._handlePluginsChanged)
  }

  disconnectedCallback() {
    window.removeEventListener('plugins:changed', this._handlePluginsChanged)
    super.disconnectedCallback()
  }

  get _menuViews() {
    const shown = this.appState.treeConfig?.[TREE_CONFIG_PLUGIN_MENU]
    return Array.isArray(shown) ? shown : []
  }

  renderContent() {
    return html`${getPlugins().map(plugin => this._renderPlugin(plugin))}`
  }

  _renderPlugin({key, manifest}) {
    const views = getViews().filter(view => view.key === key)
    return html`
      <h3>${manifest.name}</h3>
      <p>${manifest.description}</p>
      <p>${this._('Version')}: ${manifest.version}</p>
      ${views.length > 0
        ? html`<div class="views">
            ${views.map(view => this._renderView(view))}
          </div>`
        : ''}
    `
  }

  _renderView(view) {
    const title = translate(view.key, view.title, this.appState.i18n)
    return html`
      <div class="view">
        <a href="/plugin/${view.key}/${view.name}">
          <grampsjs-icon
            path="${view.icon || mdiPuzzleOutline}"
            color="var(--md-sys-color-on-surface-variant)"
          ></grampsjs-icon>
          ${title}
        </a>
        ${this.appState.permissions.canEditTree
          ? html`
              <label>
                <md-switch
                  ?selected="${this._menuViews.includes(view.id)}"
                  @change="${e => this._setInMenu(view.id, e.target)}"
                ></md-switch>
                ${this._('Show in menu')}
              </label>
            `
          : ''}
      </div>
    `
  }

  async _setInMenu(id, toggle) {
    const inMenu = toggle.selected
    const others = this._menuViews.filter(viewId => viewId !== id)
    const data = await this.appState.updateTreeConfig({
      [TREE_CONFIG_PLUGIN_MENU]: inMenu ? [...others, id] : others,
    })
    if (data && 'error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
      // the binding still holds the saved value, so a re-render would not
      // switch it back
      // eslint-disable-next-line no-param-reassign
      toggle.selected = !inMenu
    }
  }
}

window.customElements.define(
  'grampsjs-view-settings-plugins',
  GrampsjsViewSettingsPlugins
)
