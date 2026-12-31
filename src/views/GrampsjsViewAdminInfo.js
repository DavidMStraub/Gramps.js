/*
The versions and features of the server, in the server administration
*/

import {html} from 'lit'

import '../components/GrampsjsDeprecations.js'
import '../components/GrampsjsSysinfo.js'
import {GrampsjsView} from './GrampsjsView.js'

export class GrampsjsViewAdminInfo extends GrampsjsView {
  renderContent() {
    return html`
      <grampsjs-deprecations
        .appState="${this.appState}"
      ></grampsjs-deprecations>
      <grampsjs-sysinfo .appState="${this.appState}"></grampsjs-sysinfo>
    `
  }
}

window.customElements.define('grampsjs-view-admin-info', GrampsjsViewAdminInfo)
