import {html, css} from 'lit'
import {zoomTransform} from 'd3-zoom'

import {LifespanChart} from '../charts/LifespanChart.js'
import {getSymbols} from '../symbols.js'
import {GrampsjsChartBase} from './GrampsjsChartBase.js'

class GrampsjsLifespanChart extends GrampsjsChartBase {
  static get styles() {
    return [
      super.styles,
      css`
        div#container {
          display: block;
          height: auto;
          max-height: calc(var(--grampsjs-content-height) - 85px);
          overflow-y: auto;
          box-sizing: border-box;
        }

        div#container svg path.bar:focus-visible {
          outline: 2px solid var(--md-sys-color-primary);
          outline-offset: 2px;
        }

        div#container svg {
          display: block;
          max-width: 100%;
        }
      `,
    ]
  }

  static get properties() {
    return {
      grampsId: {type: String},
      depth: {type: Number},
      nameDisplayFormat: {type: String},
      _familyEvents: {state: true},
      _topPadding: {state: true},
    }
  }

  constructor() {
    super()
    this.grampsId = ''
    this.depth = 4
    this.nameDisplayFormat = ''
    this._familyEvents = {}
    this._familyEventsRequest = 0
    this._savedZoom = null
    this._topPadding = 0
    this._scrollToRoot = false
  }

  // The viewport of the time axis, for the zoom buttons and keys
  get viewport() {
    return this.renderRoot?.querySelector('svg')?.viewport
  }

  firstUpdated() {
    super.firstUpdated()
    // The controls and the selected person of the view lie over the chart,
    // so the first row starts below them. The selected person is rendered
    // only once it has loaded, so the elements are looked up again when the
    // view adds one.
    this._overlayObserver = new ResizeObserver(() => this._measureTopPadding())
    this._observedOverlays = new Set()
    this._observeOverlays()
    const wrapper =
      this.getRootNode().querySelector?.('#controls')?.parentElement
    if (wrapper) {
      this._overlayMutations = new MutationObserver(() =>
        this._observeOverlays()
      )
      this._overlayMutations.observe(wrapper, {childList: true})
    }
  }

  _observeOverlays() {
    const root = this.getRootNode()
    ;['#controls', '#selected-person'].forEach(selector => {
      const element = root.querySelector?.(selector)
      if (element && !this._observedOverlays.has(element)) {
        this._observedOverlays.add(element)
        this._overlayObserver.observe(element)
      }
    })
    this._measureTopPadding()
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    this._overlayObserver?.disconnect()
    this._overlayMutations?.disconnect()
  }

  // The space above the first row is the height of what lies over the chart
  _measureTopPadding() {
    const container = this.renderRoot?.getElementById('container')
    if (!container) {
      return
    }
    const root = this.getRootNode()
    const top = container.getBoundingClientRect().top
    const bottoms = ['#controls', '#selected-person']
      .map(selector => root.querySelector?.(selector))
      .filter(Boolean)
      .map(element => element.getBoundingClientRect().bottom - top)
    const padding = Math.max(0, ...bottoms) + 12
    if (Math.abs(padding - this._topPadding) > 0.5) {
      this._topPadding = padding
    }
  }

  render() {
    return html`<div id="container" style="padding-top: ${this._topPadding}px">
      ${this.renderChart()}
    </div>`
  }

  updated(changed) {
    if (changed.has('data') || changed.has('grampsId')) {
      this._scrollToRoot = true
    }
    // Opens at the central person, which is far down in a tall chart
    if (this._scrollToRoot && this.viewport) {
      this._scrollToRoot = false
      this.viewport.centreRoot()
    }
    if (this._focusKey) {
      this.renderRoot
        .querySelector(`svg [data-focus="${this._focusKey}"]`)
        ?.focus({preventScroll: true})
      this._focusKey = null
    }
  }

  willUpdate(changed) {
    super.willUpdate(changed)
    // Keeps the zoom of the chart that is replaced by the next one
    const svg = this.renderRoot
      ?.getElementById('container')
      ?.querySelector('svg')
    this._savedZoom = svg ? zoomTransform(svg) : null
    // The chart is rebuilt, which would drop the keyboard focus of a bar or a
    // name
    this._focusKey = svg?.contains(this.renderRoot.activeElement)
      ? this.renderRoot.activeElement.getAttribute('data-focus')
      : null
    if (changed.has('data')) {
      this._fetchFamilyEvents()
    }
  }

  // The marriages are events of the families, which the people do not include
  async _fetchFamilyEvents() {
    this._familyEventsRequest += 1
    const request = this._familyEventsRequest
    const handles = new Set(
      this.data.flatMap(person =>
        (person.extended?.families ?? []).flatMap(family =>
          (family.event_ref_list ?? []).map(ref => ref.ref)
        )
      )
    )
    if (handles.size === 0) {
      this._familyEvents = {}
      return
    }
    const result = await this.appState.apiGet(
      `/api/events/?handles=${[...handles].join(',')}&keys=handle,type,date`
    )
    if (request === this._familyEventsRequest) {
      this._familyEvents =
        'data' in result
          ? Object.fromEntries(result.data.map(event => [event.handle, event]))
          : {}
    }
  }

  chartLabels() {
    return {
      generations: [
        this._('Central Person'),
        this._('Parents'),
        this._('Grandparents'),
        this._('Great-grandparents'),
      ],
      generation: gen => this._('Ancestors, generation %s', gen),
      children: this._('Children'),
    }
  }

  renderChart() {
    if (
      !this._graph ||
      this.data.length === 0 ||
      !this.grampsId ||
      this.containerWidth <= 0
    ) {
      return ''
    }
    return html`
      ${LifespanChart(this._graph, {
        grampsId: this.grampsId,
        depth: this.depth,
        familyEvents: this._familyEvents,
        bboxWidth: this.containerWidth,
        bboxHeight: this.containerHeight,
        labels: this.chartLabels(),
        initialZoom: this._savedZoom,
        nameDisplayFormat: this.nameDisplayFormat,
        symbols: getSymbols(this.appState.settings, s => this._(s)),
      })}
    `
  }
}

window.customElements.define('grampsjs-lifespan-chart', GrampsjsLifespanChart)
