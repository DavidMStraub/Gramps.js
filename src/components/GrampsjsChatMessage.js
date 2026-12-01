import {html, css, LitElement} from 'lit'
import {unsafeHTML} from 'lit/directives/unsafe-html.js'
import {classMap} from 'lit/directives/class-map.js'
import '@material/web/icon/icon.js'
import {mdiFamilyTree} from '@mdi/js'
import {marked} from 'marked'
import DOMPurify from 'dompurify'

import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {renderIconSvg} from '../icons.js'
import './GrampsjsChatToolCalls.js'
import './GrampsjsChatProposal.js'

marked.use({breaks: true})

const DOMPURIFY_CONFIG = {
  ALLOWED_TAGS: [
    'p',
    'br',
    'strong',
    'em',
    'b',
    'i',
    'ul',
    'ol',
    'li',
    'blockquote',
    'h1',
    'h2',
    'h3',
    'code',
    'pre',
    'a',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
  ],
  ALLOWED_ATTR: ['href'],
}

// Links to other sites, such as the documentation, open in a new tab so the
// app stays open; links to pages of the app are left to the router.
export function openExternalLinkInNewTab(node) {
  if (node.tagName !== 'A' || !node.hasAttribute('href')) {
    return
  }
  let url
  try {
    url = new URL(node.getAttribute('href'), window.location.href)
  } catch {
    return
  }
  if (
    ['http:', 'https:'].includes(url.protocol) &&
    url.origin !== window.location.origin
  ) {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer')
  }
}

// own instance, so the hook applies to chat messages only
const purify = DOMPurify(window)
purify.addHook('afterSanitizeAttributes', openExternalLinkInNewTab)

const markdownToHtml = markdown =>
  purify.sanitize(marked.parse(markdown), DOMPURIFY_CONFIG)

const MARKDOWN_CACHE_MAX = 30
const markdownCache = new Map()

const renderMarkdown = markdown => {
  if (!markdownCache.has(markdown)) {
    if (markdownCache.size >= MARKDOWN_CACHE_MAX) {
      markdownCache.delete(markdownCache.keys().next().value)
    }
    markdownCache.set(markdown, markdownToHtml(markdown))
  }
  return html`${unsafeHTML(markdownCache.get(markdown))}`
}

class GrampsjsChatMessage extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        .container {
          margin: 15px 0;
          font-size: 16px;
          line-height: 26px;
          font-weight: var(--grampsjs-font-weight-body);
          clear: right;
          max-width: 90%;
          display: flex;
          align-items: flex-start;
        }

        .container.ai {
          flex-direction: column;
        }

        .message-row {
          display: flex;
          align-items: flex-start;
          width: 100%;
        }

        grampsjs-chat-tool-calls {
          padding-left: 35px;
        }

        grampsjs-chat-proposal {
          align-self: stretch;
        }

        .container.human {
          background-color: var(--grampsjs-color-shade-230);
          color: var(--grampsjs-body-font-color);
          padding: 10px 20px;
          border-radius: 16px;
          float: right;
          max-width: 70%;
          margin-right: 10px;
        }

        .container.alert {
          max-width: 70%;
          margin-left: auto;
          margin-right: auto;
          width: fit-content;
          border-radius: 16px;
          border: 0;
        }

        .slot-wrap {
          flex-grow: 1;
          overflow: hidden;
          white-space: pre-wrap;
        }

        .slot-wrap.markdown {
          white-space: normal;
        }

        .slot-wrap p {
          margin: 0;
        }

        .slot-wrap p + p {
          margin-top: 0.6em;
        }

        .slot-wrap ul {
          margin: 0.4em 0;
          padding-left: 1.5em;
        }

        .slot-wrap ol {
          margin: 0.4em 0;
          padding-left: 2em;
        }

        .slot-wrap h1,
        .slot-wrap h2,
        .slot-wrap h3 {
          margin: 0.6em 0 0.2em;
          font-size: 1em;
          font-weight: 600;
        }

        .slot-wrap code {
          font-family: monospace;
          background: var(--grampsjs-color-shade-230);
          padding: 0.1em 0.3em;
          border-radius: 3px;
          font-size: 0.9em;
        }

        .slot-wrap pre {
          background: var(--grampsjs-color-shade-230);
          padding: 0.6em 0.8em;
          border-radius: 6px;
          overflow-x: auto;
          margin: 0.4em 0;
        }

        .slot-wrap pre code {
          background: none;
          padding: 0;
        }

        .slot-wrap table {
          display: block;
          overflow-x: auto;
          border-collapse: collapse;
          margin: 0.4em 0;
        }

        .slot-wrap th,
        .slot-wrap td {
          border: 1px solid var(--grampsjs-color-shade-230);
          padding: 0.2em 0.6em;
          text-align: left;
        }

        .slot-wrap th {
          font-weight: 600;
        }

        .human-content {
          flex-grow: 1;
          min-width: 0;
        }

        .images {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-bottom: 8px;
        }

        .images img {
          height: 120px;
          max-width: 100%;
          object-fit: contain;
          border-radius: 8px;
          display: block;
        }

        .avatar {
          width: 35px;
          height: 35px;
          flex-shrink: 0;
        }

        .avatar md-icon {
          --md-icon-size: 20px;
          position: relative;
          top: 3px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      type: {type: String},
      message: {type: String},
      // thumbnails of the images attached to a question
      images: {type: Array},
      metadata: {type: Object},
      status: {type: String},
      live: {type: Boolean},
      proposal: {type: Object},
      proposalStatus: {type: String},
      proposalDisabled: {type: Boolean},
    }
  }

  constructor() {
    super()
    this.type = 'human'
    this.message = ''
    this.images = []
    this.metadata = null
    this.status = ''
    this.live = false
    this.proposal = null
    this.proposalStatus = ''
    this.proposalDisabled = false
  }

  render() {
    return html`
      <div
        class="${classMap({
          container: true,
          human: this.type === 'human',
          ai: this.type === 'ai',
          alert: this.type === 'error',
          error: this.type === 'error',
        })}"
      >
        ${this.type === 'ai'
          ? html`
              <grampsjs-chat-tool-calls
                .metadata="${this.metadata}"
                .status="${this.status ? this._(this.status) : ''}"
                ?live="${this.live}"
              ></grampsjs-chat-tool-calls>
              <div class="message-row">
                <div class="avatar">
                  <md-icon
                    >${renderIconSvg(
                      mdiFamilyTree,
                      'var(--grampsjs-body-font-color-40)',
                      270
                    )}</md-icon
                  >
                </div>
                <slot name="no-wrap"></slot>
                <div class="slot-wrap markdown">
                  ${renderMarkdown(this.message)}
                </div>
              </div>
              ${this.proposal
                ? html`<grampsjs-chat-proposal
                    .proposal="${this.proposal}"
                    status="${this.proposalStatus}"
                    ?disabled="${this.proposalDisabled}"
                    .appState="${this.appState}"
                  ></grampsjs-chat-proposal>`
                : ''}
            `
          : html`
              <slot name="no-wrap"></slot>
              <div class="human-content">
                ${this._renderImages()}
                <div class="slot-wrap">${this.message}</div>
              </div>
            `}
      </div>
    `
  }

  _renderImages() {
    if (!this.images?.length) return ''
    return html`<div class="images">
      ${this.images.map(
        src => html`<img src="${src}" alt="${this._('Image')}" />`
      )}
    </div>`
  }
}

window.customElements.define('grampsjs-chat-message', GrampsjsChatMessage)
