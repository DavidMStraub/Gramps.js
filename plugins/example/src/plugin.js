/*
Example Gramps Web plugin: a view at /plugin/example/overview and a
dashboard card leading to it
*/

import {LitElement, css, html} from 'lit'
import {mdiAccountMultiple, mdiPuzzle} from '@mdi/js'
// eslint-disable-next-line import/no-unresolved
import translations from 'virtual:translations'
import {GrampsjsPluginMixin, fireEvent} from '@gramps-web/plugin-sdk'

class ExampleOverview extends GrampsjsPluginMixin(LitElement) {
  static get properties() {
    return {
      active: {type: Boolean},
    }
  }

  static get styles() {
    return css`
      :host {
        display: block;
        padding: 24px;
        color: var(--md-sys-color-on-background);
      }

      .card {
        max-width: 480px;
        padding: 24px;
        border-radius: 16px;
        background-color: var(--md-sys-color-surface-container);
      }

      h2 {
        margin: 0 0 16px 0;
        font-weight: 400;
      }

      p {
        margin: 0 0 24px 0;
      }
    `
  }

  static get translations() {
    return translations
  }

  constructor() {
    super()
    this.active = false
  }

  render() {
    const people = this.appState.dbInfo?.object_counts?.people ?? 0
    return html`
      <div class="card">
        <h2>${this._('Plugin example')}</h2>
        <p>${this._('This tree has %s people.', people)}</p>
        <md-filled-button @click=${this._handleClick}>
          <grampsjs-icon
            slot="icon"
            path=${mdiAccountMultiple}
            color="var(--md-sys-color-on-primary)"
          ></grampsjs-icon>
          ${this._('People')}
        </md-filled-button>
      </div>
    `
  }

  _handleClick() {
    fireEvent(this, 'nav', {path: 'people'})
  }
}

class ExampleCard extends GrampsjsPluginMixin(LitElement) {
  static get styles() {
    return css`
      :host {
        display: block;
      }

      p {
        margin: 0 0 16px 0;
      }
    `
  }

  static get translations() {
    return translations
  }

  render() {
    return html`
      <p>${this._('A card added by the example plugin.')}</p>
      <md-text-button @click=${this._handleClick}>
        ${this._('Plugin example')}
      </md-text-button>
    `
  }

  _handleClick() {
    fireEvent(this, 'nav', {path: 'plugin/example/overview'})
  }
}

export async function register(host) {
  window.customElements.define('example-overview', ExampleOverview)
  window.customElements.define('example-card', ExampleCard)
  await host.ready()
  host.registerTranslations(translations)
  host.registerView({
    name: 'overview',
    tag: 'example-overview',
    title: 'Plugin example',
    icon: mdiPuzzle,
  })
  host.registerCard({name: 'card', tag: 'example-card'})
}
