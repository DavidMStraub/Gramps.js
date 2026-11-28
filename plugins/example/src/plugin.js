/*
Example Gramps Web plugin: a view at /plugin/example
*/

import {LitElement, css, html} from 'lit'
import {mdiAccountMultiple} from '@mdi/js'
import {GrampsjsPluginMixin, fireEvent} from '../../sdk/index.js'

class ExamplePluginView extends GrampsjsPluginMixin(LitElement) {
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
    return {
      de: {
        'Plugin example': 'Plugin-Beispiel',
        'This tree has %s people.': 'Dieser Stammbaum hat %s Personen.',
      },
    }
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

export async function register(host) {
  window.customElements.define('example-plugin-view', ExamplePluginView)
  await host.ready()
  host.registerView({name: 'example', tag: 'example-plugin-view'})
}
