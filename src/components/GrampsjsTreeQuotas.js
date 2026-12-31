import {css, html} from 'lit'

import '@material/web/progress/linear-progress.js'

import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsConnectedComponent} from './GrampsjsConnectedComponent.js'
import {formatBytes} from '../util.js'

function _getProgress(usage, quota) {
  if (usage === undefined || quota === undefined) {
    return 0
  }
  // nothing is allowed, so the limit is always reached
  if (quota === 0) {
    return 1
  }
  if (usage === 0) {
    return 0
  }
  if (quota === null) {
    return 0
  }
  return usage / quota
}

export class GrampsjsTreeQuotas extends GrampsjsConnectedComponent {
  static get styles() {
    return [
      sharedStyles,
      css`
        span.label {
        }

        div.progress {
          max-width: 100px;
          height: 20px;
          margin-left: 20px;
        }

        th,
        td {
          font-size: 14px;
          font-weight: var(--grampsjs-font-weight-body);
          height: 20px;
          padding-bottom: 10px;
          padding-top: 10px;
          padding-right: 25px;
          padding-left: 0;
          text-align: left;
        }

        th {
          font-weight: 450;
          color: var(--grampsjs-text-secondary-color);
          text-align: right;
        }

        td.progress {
          width: 100px;
        }

        td.numbers {
          font-size: 14px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      // the user's own tree if empty
      treeId: {type: String},
    }
  }

  constructor() {
    super()
    this.treeId = ''
  }

  renderContent() {
    const {data} = this._data
    if (!data) {
      return html`${this._('Error')}`
    }
    const usagePeople =
      data.usage_people === undefined || data.usage_people === null
        ? this._('Unknown')
        : data.usage_people
    const quotaPeople =
      'quota_people' in data
        ? data.quota_people ?? html`&infin;`
        : this._('Unknown')
    const usageMedia =
      data.usage_media === undefined || data.usage_media === null
        ? this._('Unknown')
        : formatBytes(data.usage_media)
    const quotaMedia =
      'quota_media' in data
        ? formatBytes(data.quota_media) || html`&infin;`
        : this._('Unknown')
    const usageAi =
      data.usage_ai === undefined || data.usage_ai === null
        ? this._('Unknown')
        : data.usage_ai
    const quotaAi =
      'quota_ai' in data ? data.quota_ai ?? html`&infin;` : this._('Unknown')
    const progressPeople = _getProgress(data.usage_people, data.quota_people)
    const progressMedia = _getProgress(data.usage_media, data.quota_media)
    const progressAi = _getProgress(data.usage_ai, data.quota_ai)
    return html`
      <table>
        <tr>
          <th>${this._('Number of people')}</th>
          <td class="progress">
            <md-linear-progress value="${progressPeople}"></md-linear-progress>
          </td>
          <td class="numbers">
            ${Math.round(100 * progressPeople)}%
            (&hairsp;${usagePeople}&thinsp;/&thinsp;${quotaPeople}&hairsp;)
          </td>
        </tr>
        <tr>
          <th>${this._('Total size of media objects')}</th>
          <td class="progress">
            <md-linear-progress value="${progressMedia}"></md-linear-progress>
          </td>
          <td class="numbers">
            ${Math.round(100 * progressMedia)}%
            (&hairsp;${usageMedia}&thinsp;/&thinsp;${quotaMedia}&hairsp;)
          </td>
        </tr>
        ${'usage_ai' in data && this.appState.dbInfo?.server?.chat
          ? html`
              <tr>
                <th>${this._('Chat messages')}</th>
                <td class="progress">
                  <md-linear-progress
                    value="${progressAi}"
                  ></md-linear-progress>
                </td>
                <td class="numbers">
                  ${Math.round(100 * progressAi)}%
                  (&hairsp;${usageAi}&thinsp;/&thinsp;${quotaAi}&hairsp;)
                </td>
              </tr>
            `
          : ''}
      </table>
    `
  }

  renderLoading() {
    return html`
      <table>
        <tr>
          <th>${this._('Number of people')}</th>
          <td class="progress">
            <md-linear-progress indeterminate></md-linear-progress>
          </td>
          <td class="numbers">
            <span class="skeleton" style="width: 6em;">&nbsp;</span>
          </td>
        </tr>
        <tr>
          <th>${this._('Total size of media objects')}</th>
          <td class="progress">
            <md-linear-progress indeterminate></md-linear-progress>
          </td>
          <td class="numbers">
            <span class="skeleton" style="width: 7em;">&nbsp;</span>
          </td>
        </tr>
      </table>
    `
  }

  getUrl() {
    return `/api/trees/${this.treeId || '-'}`
  }
}

window.customElements.define('grampsjs-tree-quotas', GrampsjsTreeQuotas)
