import {LitElement, css, html} from 'lit'
import {mdiTagOutline} from '@mdi/js'

import {tagColorToCss} from '../color.js'

/* Compact, read-only tag chips for table cells and list rows: a smaller
version of the tonal chips on the object page: a light tint of the tag
colour with the label in the tag colour.

Tags are sorted by their Gramps priority. At most `max` chips are shown,
followed by a "+N" chip listing the rest in its tooltip. On narrow screens,
a single chip with the number of tags is shown instead, and so when the
chips would be wider than `maxWidth` (in pixels, if set). With `expanded`,
all tags are shown at any width. */
export class GrampsjsTagChips extends LitElement {
  static get styles() {
    return css`
      :host {
        display: inline-flex;
        vertical-align: middle;
        max-width: 100%;
      }

      .chips {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }

      .chip {
        box-sizing: border-box;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 24px;
        padding: 0 8px;
        border-radius: 8px;
        background-color: color-mix(
          in srgb,
          var(--tag-color) 14%,
          var(--md-sys-color-surface)
        );
        color: var(--tag-color);
        font-family: var(--grampsjs-body-font-family);
        font-size: 12px;
        font-weight: 500;
        line-height: 24px;
        white-space: nowrap;
        min-width: 0;
      }

      :host([dense]) .chip {
        height: 20px;
        line-height: 20px;
        padding: 0 6px;
        border-radius: 6px;
      }

      .name {
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 12em;
      }

      .chip.neutral {
        --tag-color: var(--grampsjs-text-secondary-color);
      }

      .chip svg {
        flex: none;
        width: 14px;
        height: 14px;
      }

      .count {
        display: none;
      }

      /* read by screen readers, which cannot see the title tooltips */
      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        clip-path: inset(50%);
        white-space: nowrap;
      }

      :host([expanded]) .chips {
        flex-wrap: wrap;
      }

      /* Wider than allowed: the chips are still laid out, out of sight, to
         measure whether they fit again when there is more room */
      :host([overflowing]) {
        position: relative;
      }

      :host([overflowing]:not([expanded])) .chips {
        position: absolute;
        visibility: hidden;
        pointer-events: none;
        width: max-content;
      }

      :host([overflowing]:not([expanded])) .count {
        display: inline-flex;
      }

      @media (max-width: 600px) {
        :host(:not([expanded])) .chips {
          display: none;
        }

        :host(:not([expanded])) .count {
          display: inline-flex;
        }
      }
    `
  }

  static get properties() {
    return {
      data: {type: Array},
      max: {type: Number},
      dense: {type: Boolean, reflect: true},
      expanded: {type: Boolean, reflect: true},
      maxWidth: {type: Number},
    }
  }

  constructor() {
    super()
    this.data = []
    this.max = 2
    this.dense = false
    this.expanded = false
    this.maxWidth = 0
  }

  updated() {
    const chips = this.renderRoot.querySelector('.chips')
    const width = chips?.getBoundingClientRect().width ?? 0
    // width 0: hidden on a narrow screen, where the count shows anyway.
    // Only styles depend on it, so it needs no new render
    this.toggleAttribute(
      'overflowing',
      this.maxWidth > 0 && width > this.maxWidth
    )
  }

  get _sortedTags() {
    return [...(this.data ?? [])]
      .filter(tag => tag?.name)
      .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))
  }

  render() {
    const tags = this._sortedTags
    if (tags.length === 0) {
      return ''
    }
    const max = this.expanded ? tags.length : this.max
    const shown = tags.slice(0, max)
    const rest = tags.slice(max)
    const restNames = rest.map(tag => tag.name).join(', ')
    const allNames = tags.map(tag => tag.name).join(', ')
    return html`
      <span class="chips" style="${this.maxWidth > 0 ? 'flex: none' : ''}">
        ${shown.map(
          tag => html`<span
            class="chip"
            title="${tag.name}"
            style="--tag-color:${tagColorToCss(tag.color)}"
            ><span class="name">${tag.name}</span></span
          >`
        )}
        ${rest.length > 0
          ? html`<span class="chip neutral" title="${restNames}"
              ><span aria-hidden="true">+${rest.length}</span
              ><span class="visually-hidden">${restNames}</span></span
            >`
          : ''}
      </span>
      <span class="chip neutral count" title="${allNames}"
        ><svg viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="${mdiTagOutline}" /></svg
        ><span aria-hidden="true">${tags.length}</span
        ><span class="visually-hidden">${allNames}</span></span
      >
    `
  }
}

window.customElements.define('grampsjs-tag-chips', GrampsjsTagChips)
