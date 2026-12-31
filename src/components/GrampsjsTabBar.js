import {html, css, LitElement} from 'lit'

import '@material/web/tabs/tabs'
import '@material/web/tabs/primary-tab'

import {isConsolePage} from '../adminConsole.js'
import {fireEvent} from '../util.js'
import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {getPlugins} from '../plugins/registry.js'
import {arePluginsEnabled, getInstalled} from '../plugins/install.js'

const tabs = {
  people: 'People',
  families: 'Families',
  events: 'Events',
  places: 'Places',
  sources: 'Sources',
  citations: 'Citations',
  repositories: 'Repositories',
  notes: 'Notes',
  settings: {
    user: 'User settings',
    administration: 'Administration',
    users: 'Manage users',
    plugins: 'Plugins',
    info: 'System Information',
  },
}

class GrampsjsTabBar extends GrampsjsAppStateMixin(LitElement) {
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

  static get styles() {
    return [
      sharedStyles,
      css`
        /* right below the app bar, which names the page */
        md-tabs {
          margin: 0 20px;
          width: max-content;
          /* the margins included, so that tabs too wide for the screen
             scroll in the bar instead of the page */
          max-width: calc(100% - 40px);
        }

        md-primary-tab {
          flex: 0 0 auto;
          width: auto;
          --md-primary-tab-label-text-size: 14px;
        }
      `,
    ]
  }

  render() {
    const currentKey = this.appState.path.pageId || this.appState.path.page
    // without a tree, there is only one page of settings
    if (!(this.appState.path.page in tabs) || isConsolePage(this.appState)) {
      return ''
    }
    if (
      this.appState.path.pageId &&
      this.appState.path.page in tabs &&
      !(this.appState.path.pageId in tabs[this.appState.path.page])
    ) {
      return ''
    }
    let currentTabs
    if (!this.appState.path.pageId) {
      currentTabs = Object.fromEntries(
        Object.entries(tabs).filter(([, value]) => typeof value === 'string')
      )
    } else {
      currentTabs = tabs[this.appState.path.page]
    }
    const filteredTabKeys = Object.keys(currentTabs).filter(key =>
      this._permissionToSeeTab(this.appState.path.page, key)
    )
    this._activeTabIndex = filteredTabKeys.indexOf(currentKey)
    return html`
      <md-tabs>
        ${filteredTabKeys.map(
          key =>
            html`
              <md-primary-tab @click="${() => this._goTo(key)}"
                >${this._(currentTabs[key])}</md-primary-tab
              >
            `
        )}
      </md-tabs>
    `
  }

  // The active tab is set once the tabs have rendered. md-tabs only counts
  // children that carry the md-tab attribute, which a tab sets in its own
  // first render, so a binding would come too early for tabs that appear in
  // the same render, such as the ones permissions show.
  updated(changed) {
    super.updated(changed)
    this._selectActiveTab()
  }

  async _selectActiveTab() {
    const tabElements = [...this.renderRoot.querySelectorAll('md-primary-tab')]
    await Promise.all(tabElements.map(tab => tab.updateComplete))
    const tabBar = this.renderRoot.querySelector('md-tabs')
    const index = this._activeTabIndex
    if (tabBar && index >= 0 && tabBar.activeTabIndex !== index) {
      tabBar.activeTabIndex = index
    }
  }

  _permissionToSeeTab(page, key) {
    if (page !== 'settings') {
      return true
    }
    switch (key) {
      case 'administration':
        return this.appState.permissions.canManageUsers
      case 'users':
        return this.appState.permissions.canManageUsers
      case 'plugins':
        return this._canSeePlugins()
      case 'user':
        return true
      case 'info':
        return true
      default:
        return false
    }
  }

  // Shown when plugins are loaded, or enabled and either installed or
  // installable by this user
  _canSeePlugins() {
    if (getPlugins().length > 0) {
      return true
    }
    if (!arePluginsEnabled(this.appState.frontendConfig)) {
      return false
    }
    return (
      this.appState.permissions.canEditTree ||
      getInstalled(this.appState.treeConfig).length > 0
    )
  }

  _goTo(key) {
    if (this.appState.path.pageId) {
      fireEvent(this, 'nav', {path: `${this.appState.path.page}/${key}`})
    } else {
      fireEvent(this, 'nav', {path: key})
    }
  }
}

window.customElements.define('grampsjs-tab-bar', GrampsjsTabBar)
