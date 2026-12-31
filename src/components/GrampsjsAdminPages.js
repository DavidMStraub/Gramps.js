/*
The pages of the server administration, see ADMIN_PAGES, where
/admin/trees/<id> is the page of a tree. An admin without a tree has their own
settings here as well, which otherwise are among the pages of the tree.
*/

import {css, html, LitElement} from 'lit'

import {getTreeId} from '../api.js'
import {isAccountPath} from '../routing.js'
import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import '../views/GrampsjsViewAdminInfo.js'
import '../views/GrampsjsViewAdminTree.js'
import '../views/GrampsjsViewAdminTrees.js'
import '../views/GrampsjsViewAdminUsers.js'
import '../views/GrampsjsViewSettingsUser.js'

class GrampsjsAdminPages extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        .page {
          display: none;
        }

        .page[active] {
          display: block;
        }
      `,
    ]
  }

  // What the pages request depends on the version of the API, which for an
  // admin without a tree is loaded only after they are shown
  render() {
    const {path, dbInfo} = this.appState
    if (!dbInfo?.gramps_webapi) {
      return ''
    }
    const isActive = pageId => path.page === 'admin' && path.pageId === pageId
    return html`
      <grampsjs-view-admin-trees
        class="page"
        ?active="${isActive('trees') && !path.pageId2}"
        .appState="${this.appState}"
      ></grampsjs-view-admin-trees>
      <grampsjs-view-admin-tree
        class="page"
        ?active="${isActive('trees') && !!path.pageId2}"
        treeId="${path.pageId2 ?? ''}"
        .appState="${this.appState}"
      ></grampsjs-view-admin-tree>
      <grampsjs-view-admin-users
        class="page"
        ?active="${isActive('users')}"
        .appState="${this.appState}"
        .dbInfo="${dbInfo}"
      ></grampsjs-view-admin-users>
      <grampsjs-view-admin-info
        class="page"
        ?active="${isActive('info')}"
        .appState="${this.appState}"
      ></grampsjs-view-admin-info>
      ${getTreeId()
        ? ''
        : html`<grampsjs-view-settings-user
            class="page"
            ?active="${isAccountPath(path)}"
            .appState="${this.appState}"
          ></grampsjs-view-settings-user>`}
    `
  }
}

window.customElements.define('grampsjs-admin-pages', GrampsjsAdminPages)
