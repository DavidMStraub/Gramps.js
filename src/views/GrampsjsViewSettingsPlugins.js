/*
Settings tab for plugins. Every user sees the tree's installed plugins and
chooses which of them to load. Owners install, update and remove plugins
from the trusted mirrors, and choose which views the main menu shows.
*/

import {html, css} from 'lit'
import '@material/web/switch/switch.js'
import '@material/web/button/filled-tonal-button.js'
import '@material/web/button/text-button.js'
import '@material/web/dialog/dialog.js'
import {mdiInformationOutline, mdiPuzzleOutline} from '@mdi/js'

import {GrampsjsView} from './GrampsjsView.js'
import '../components/GrampsjsIcon.js'
import {TREE_CONFIG_PLUGIN_MENU, getTreeId} from '../api.js'
import {getPlugins, getViews, translate} from '../plugins/registry.js'
import {removePluginUserConfigs} from '../plugins/pluginConfig.js'
import {
  canLoadPlugins,
  getWithdrawn,
  loadInstalledPlugin,
} from '../plugins/loader.js'
import {
  arePluginsEnabled,
  fetchIndex,
  findWithdrawal,
  getConsent,
  getInstalled,
  getMirrors,
  hasConsent,
  installPatch,
  isTrustedMirror,
  localized,
  mirrorName,
  newerReleases,
  removePatch,
  setConsent,
} from '../plugins/install.js'
import {fireEvent} from '../util.js'
import {renderMarkdown} from '../markdown.js'

export class GrampsjsViewSettingsPlugins extends GrampsjsView {
  static get styles() {
    return [
      super.styles,
      css`
        h3 {
          font-family: var(--grampsjs-heading-font-family);
          font-size: 1.3em;
          font-weight: 400;
          margin: 2em 0 1em;
        }

        h3:first-child,
        .warning + h3 {
          margin-top: 0;
        }

        h4 {
          font-size: 1.1em;
          font-weight: 500;
          margin: 0;
        }

        p {
          margin: 0;
        }

        .warning {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          max-width: 36em;
          margin-bottom: 32px;
        }

        .warning grampsjs-icon {
          flex: none;
        }

        .plugins {
          display: flex;
          flex-direction: column;
          gap: 24px;
          max-width: 36em;
        }

        .plugin {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .plugin-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 24px;
          min-height: 40px;
        }

        .meta {
          color: var(--md-sys-color-on-surface-variant);
        }

        .withdrawn {
          color: var(--md-sys-color-error);
        }

        .actions {
          display: flex;
          gap: 8px;
          margin-top: 4px;
        }

        .release-notes {
          display: flex;
          flex-direction: column;
          gap: 16px;
          margin-top: 4px;
          padding: 16px 20px;
          border: 1px solid var(--md-sys-color-outline-variant);
          border-radius: 12px;
          background-color: var(--md-sys-color-surface-container-low);
          max-height: 20em;
          overflow-y: auto;
        }

        .release h5 {
          font-size: 1em;
          font-weight: 500;
          margin: 0 0 8px;
        }

        .release p,
        .release ul {
          margin: 0 0 8px;
        }

        .views {
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin-top: 8px;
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

        label {
          display: flex;
          align-items: center;
          gap: 12px;
          white-space: nowrap;
        }
      `,
    ]
  }

  static get properties() {
    return {
      _available: {state: true},
      _pendingRemoval: {state: true},
      _withdrawals: {state: true},
    }
  }

  constructor() {
    super()
    this._available = []
    this._pendingRemoval = null
    // the reasons for withdrawn installed plugins, by ID
    this._withdrawals = {}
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

  // Fetches what the mirrors offer each time the view is shown, once the
  // user may install: after a reload, permissions only arrive after the view
  // became active
  updated(changed) {
    super.updated(changed)
    if (changed.has('active') && this.active) {
      this._availableRequested = false
    }
    if (this.active && this._canInstall && !this._availableRequested) {
      this._availableRequested = true
      this._refreshAvailable()
    }
    const installed = JSON.stringify(
      getInstalled(this.appState.treeConfig).map(e => [e.id, e.sha256])
    )
    if (this.active && installed !== this._withdrawalsChecked) {
      this._withdrawalsChecked = installed
      this._refreshWithdrawals()
    }
  }

  get _config() {
    return this.appState.frontendConfig
  }

  get _canInstall() {
    return (
      arePluginsEnabled(this._config) && !!this.appState.permissions.canEditTree
    )
  }

  get _canLoad() {
    return canLoadPlugins(this.appState.permissions, this._config)
  }

  get _consent() {
    return getConsent(getTreeId(), this.appState.auth?.claims?.sub)
  }

  get _menuViews() {
    const shown = this.appState.treeConfig?.[TREE_CONFIG_PLUGIN_MENU]
    return Array.isArray(shown) ? shown : []
  }

  _localized(plugin, field) {
    return localized(plugin, field, this.appState.i18n.lang)
  }

  _isLoaded(key) {
    return getPlugins().some(plugin => plugin.key === key)
  }

  renderContent() {
    const installed = getInstalled(this.appState.treeConfig)
    // plugins loaded in developer mode, which the tree has not installed
    const others = getPlugins().filter(
      plugin => !installed.some(entry => entry.key === plugin.key)
    )
    const notInstalled = this._available.filter(
      plugin => !installed.some(entry => entry.id === plugin.id)
    )
    return html`
      ${this._canLoad && installed.length > 0
        ? html`<p class="warning">
            <grampsjs-icon
              path="${mdiInformationOutline}"
              color="var(--md-sys-color-on-surface-variant)"
            ></grampsjs-icon>
            <span
              >${this._(
                'Plugins run with your permissions. Load only plugins you trust.'
              )}</span
            >
          </p>`
        : ''}
      ${installed.length + others.length > 0
        ? html`
            <h3>${this._('Installed')}</h3>
            <div class="plugins">
              ${installed.map(entry => this._renderInstalled(entry))}
              ${others.map(plugin => this._renderLoaded(plugin))}
            </div>
          `
        : ''}
      ${this._canInstall && notInstalled.length > 0
        ? html`
            <h3>${this._('Not installed')}</h3>
            <div class="plugins">
              ${notInstalled.map(plugin =>
                this._renderAvailable(plugin, installed)
              )}
            </div>
          `
        : ''}
      ${this._pendingRemoval ? this._renderRemovalDialog() : ''}
    `
  }

  _renderMeta({id, version, mirror, license}) {
    const mirrors = getMirrors(this._config)
    return html`
      <p class="meta">
        ${this._('Version')} ${version} · ${this._('Author')}:
        ${id.split('/')[0]} ·
        ${license
          ? html`<a
                href="https://spdx.org/licenses/${license}.html"
                target="_blank"
                rel="noopener"
                >${license}</a
              >
              ·`
          : ''}
        ${mirrorName(mirror, mirrors)} ·
        <a href="https://github.com/${id}" target="_blank" rel="noopener"
          >${this._('Project')}</a
        >
      </p>
    `
  }

  _renderInstalled(entry) {
    const update = this._available.find(
      plugin => plugin.id === entry.id && plugin.sha !== entry.sha
    )
    const loaded = this._isLoaded(entry.key)
    const withdrawn = this._withdrawals[entry.id]
    return html`
      <div class="plugin">
        <div class="plugin-header">
          <h4>${this._localized(entry, 'name')}</h4>
          ${this._canLoad
            ? html`
                <label>
                  <md-switch
                    ?selected="${hasConsent(entry, this._consent) &&
                    !withdrawn}"
                    ?disabled="${!!withdrawn}"
                    @change="${e => this._setLoad(entry, e.target)}"
                  ></md-switch>
                  ${this._('Load')}
                </label>
              `
            : ''}
        </div>
        <p>${this._localized(entry, 'description')}</p>
        ${this._renderMeta(entry)}
        ${withdrawn
          ? html`<p class="withdrawn">${this._('Withdrawn')}: ${withdrawn}</p>`
          : ''}
        ${loaded ? this._renderViews(entry.key) : ''}
        ${this.appState.permissions.canEditTree
          ? html`
              <div class="actions">
                ${update
                  ? html`
                      <md-filled-tonal-button
                        @click="${() => this._update(update)}"
                        >${this._('Update')}
                        (${update.version})</md-filled-tonal-button
                      >
                    `
                  : ''}
                <md-text-button
                  @click="${() => {
                    this._pendingRemoval = entry
                  }}"
                  >${this._('Remove')}</md-text-button
                >
              </div>
              ${update ? this._renderReleaseNotes(update, entry) : ''}
            `
          : ''}
      </div>
    `
  }

  // The notes of the releases since the installed version, newest first
  _renderReleaseNotes(update, installed) {
    const releases = newerReleases(update, installed).filter(release =>
      release.notes.trim()
    )
    if (releases.length === 0) {
      return ''
    }
    return html`
      <div class="release-notes">
        ${releases.map(
          release => html`
            <div class="release">
              <h5>${this._('Version')} ${release.version}</h5>
              ${renderMarkdown(release.notes)}
            </div>
          `
        )}
      </div>
    `
  }

  _renderLoaded({key, manifest}) {
    return html`
      <div class="plugin">
        <div class="plugin-header">
          <h4>${this._localized(manifest, 'name')}</h4>
        </div>
        <p>${this._localized(manifest, 'description')}</p>
        <p class="meta">${manifest.version}</p>
        ${this._renderViews(key)}
      </div>
    `
  }

  // A plugin whose key an installed one has cannot be installed besides it
  _renderAvailable(plugin, installed) {
    const conflict = installed.find(
      entry => entry.key === plugin.key && entry.id !== plugin.id
    )
    return html`
      <div class="plugin">
        <div class="plugin-header">
          <h4>${this._localized(plugin, 'name')}</h4>
          <md-filled-tonal-button
            ?disabled="${!!conflict}"
            @click="${() => this._install(plugin)}"
            >${this._('Install')}</md-filled-tonal-button
          >
        </div>
        <p>${this._localized(plugin, 'description')}</p>
        ${this._renderMeta(plugin)}
        ${conflict
          ? html`<p class="meta">
              ${this._('Conflicts with %s', this._localized(conflict, 'name'))}
            </p>`
          : ''}
      </div>
    `
  }

  _renderRemovalDialog() {
    return html`
      <md-dialog open @closed="${this._cancelRemoval}">
        <span slot="headline"
          >${this._(
            'Remove %s?',
            this._localized(this._pendingRemoval, 'name')
          )}</span
        >
        <div slot="content">
          <p>${this._('It is removed for everyone in this tree.')}</p>
        </div>
        <div slot="actions">
          <md-text-button @click="${this._cancelRemoval}"
            >${this._('Cancel')}</md-text-button
          >
          <md-text-button @click="${this._confirmRemoval}"
            >${this._('Remove')}</md-text-button
          >
        </div>
      </md-dialog>
    `
  }

  _cancelRemoval() {
    this._pendingRemoval = null
  }

  // Removes the installed plugin as it is now, by its ID
  async _confirmRemoval() {
    const id = this._pendingRemoval?.id
    this._pendingRemoval = null
    const entry = getInstalled(this.appState.treeConfig).find(
      installed => installed.id === id
    )
    if (entry) {
      await this._remove(entry)
    }
  }

  _renderViews(key) {
    const views = getViews().filter(view => view.key === key)
    if (views.length === 0) {
      return ''
    }
    return html`
      <div class="views">${views.map(view => this._renderView(view))}</div>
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

  _error(message, silent = false) {
    fireEvent(this, 'grampsjs:error', {message, silent})
  }

  _setUserConsent(id, sha256) {
    setConsent(getTreeId(), this.appState.auth?.claims?.sub, id, sha256)
  }

  // Asks the trusted mirrors which installed plugins they withdrew
  async _refreshWithdrawals() {
    const mirrors = getMirrors(this._config)
    const withdrawals = {}
    await Promise.all(
      getInstalled(this.appState.treeConfig)
        .filter(entry => isTrustedMirror(entry.mirror, mirrors))
        .map(async entry => {
          const withdrawal = findWithdrawal(
            entry,
            await this._getWithdrawn(entry.mirror)
          )
          if (withdrawal) {
            withdrawals[entry.id] = withdrawal.reason
          }
        })
    )
    this._withdrawals = withdrawals
  }

  async _refreshAvailable() {
    const mirrors = getMirrors(this._config)
    const results = await Promise.allSettled(
      mirrors.map(mirror => this._fetchIndex(mirror.url))
    )
    const available = []
    results.forEach(result => {
      if (result.status === 'fulfilled') {
        available.push(...result.value)
      } else {
        // a mirror that is down should not interrupt the user
        this._error(result.reason?.message ?? `${result.reason}`, true)
      }
    })
    this._available = available
  }

  // Loads the plugin with the user's consent; consent is withdrawn again
  // when it fails to load
  async _loadWithConsent(entry) {
    this._setUserConsent(entry.id, entry.sha256)
    const result = await this._loadPlugin(entry)
    if (result.error) {
      this._setUserConsent(entry.id, null)
      this._error(result.error.message)
    }
    this.requestUpdate()
    return !result.error
  }

  async _setLoad(entry, toggle) {
    if (toggle.selected) {
      if (!(await this._loadWithConsent(entry))) {
        // eslint-disable-next-line no-param-reassign
        toggle.selected = false
      }
      return
    }
    this._setUserConsent(entry.id, null)
    // a loaded plugin's code keeps running until the page loads again
    if (this._isLoaded(entry.key)) {
      this._reload()
    }
  }

  async _saveTreeConfig(patch) {
    const data = await this.appState.updateTreeConfig(patch)
    if (data && 'error' in data) {
      this._error(data.error)
      return false
    }
    return true
  }

  // Installing a plugin counts as the owner's consent to load it
  async _install(plugin) {
    let patch
    try {
      patch = installPatch(this.appState.treeConfig, plugin)
    } catch (error) {
      this._error(error.message)
      return
    }
    if ((await this._saveTreeConfig(patch)) && this._canLoad) {
      await this._loadWithConsent(plugin)
    }
  }

  async _update(plugin) {
    const installed = getInstalled(this.appState.treeConfig).find(
      entry => entry.id === plugin.id
    )
    if (
      !(await this._saveTreeConfig(
        installPatch(this.appState.treeConfig, plugin)
      ))
    ) {
      return
    }
    // the new version loads only for an owner who loads the old one
    if (!this._canLoad || !hasConsent(installed, this._consent)) {
      return
    }
    if (this._isLoaded(installed.key)) {
      this._setUserConsent(plugin.id, plugin.sha256)
      this._reload()
    } else {
      await this._loadWithConsent(plugin)
    }
  }

  async _remove(entry) {
    if (
      !(await this._saveTreeConfig(
        removePatch(this.appState.treeConfig, entry.id)
      ))
    ) {
      return
    }
    this._setUserConsent(entry.id, null)
    removePluginUserConfigs(entry.key)
    if (this._isLoaded(entry.key)) {
      this._reload()
    }
  }

  async _setInMenu(id, toggle) {
    const inMenu = toggle.selected
    const others = this._menuViews.filter(viewId => viewId !== id)
    const saved = await this._saveTreeConfig({
      [TREE_CONFIG_PLUGIN_MENU]: inMenu ? [...others, id] : others,
    })
    if (!saved) {
      // the binding still holds the saved value, so a re-render would not
      // switch it back
      // eslint-disable-next-line no-param-reassign
      toggle.selected = !inMenu
    }
  }

  // eslint-disable-next-line class-methods-use-this
  _fetchIndex(url) {
    return fetchIndex(url)
  }

  _loadPlugin(entry) {
    return loadInstalledPlugin(entry, this._config)
  }

  // eslint-disable-next-line class-methods-use-this
  _getWithdrawn(mirror) {
    return getWithdrawn(mirror)
  }

  // eslint-disable-next-line class-methods-use-this
  _reload() {
    window.location.reload()
  }
}

window.customElements.define(
  'grampsjs-view-settings-plugins',
  GrampsjsViewSettingsPlugins
)
