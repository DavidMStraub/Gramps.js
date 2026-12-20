import {html} from 'lit'

import {FanChart} from '../charts/FanChart.js'
import {layoutFan} from '../charts/layout/fanLayout.js'
import {chartTransitionDuration} from '../charts/util.js'
import {GrampsjsChartBase} from './GrampsjsChartBase.js'
import {rootRelatives} from './GrampsjsChartRelativesMenu.js'

// Properties that change the layout of the chart
const layoutProperties = ['data', 'grampsId', 'depth', 'family', '_familyIndex']

class GrampsjsFanChart extends GrampsjsChartBase {
  static get properties() {
    return {
      grampsId: {type: String},
      depth: {type: Number},
      family: {type: Boolean},
      color: {type: String},
      nameDisplayFormat: {type: String},
      // The family of the root person shown in the 2-way fan chart
      _familyIndex: {state: true},
    }
  }

  constructor() {
    super()
    this.grampsId = ''
    this.depth = 5
    this.family = false
    this.color = ''
    this._familyIndex = 0
    this._chart = new FanChart()
  }

  render() {
    return html`
      <div
        @pedigree:show-children="${this._openMenu}"
        @pedigree:show-families="${this._openFamiliesMenu}"
        style="position:relative;"
      >
        <div id="container"></div>
        <grampsjs-chart-relatives-menu
          id="relatives-menu"
          .relatives=${this._children()}
          nameDisplayFormat=${this.nameDisplayFormat}
          .appState=${this.appState}
        ></grampsjs-chart-relatives-menu>
        <grampsjs-chart-relatives-menu
          id="families-menu"
          .relatives=${this._partners()}
          selected=${this._partnerFamilies().indexOf(this._layout?.family)}
          event="pedigree:family-selected"
          @pedigree:family-selected=${e => {
            this._familyIndex = e.detail.index
          }}
          nameDisplayFormat=${this.nameDisplayFormat}
          .appState=${this.appState}
        ></grampsjs-chart-relatives-menu>
      </div>
    `
  }

  // The families of the root person in the 2-way fan chart
  _partnerFamilies() {
    const {handle} = this._graph.personByGrampsId(this.grampsId) ?? {}
    return this.family && handle ? this._graph.partnerFamilies(handle) : []
  }

  // The partner of each family of the root person, `null` if unknown
  _partners() {
    const {handle} = this._graph.personByGrampsId(this.grampsId) ?? {}
    return this._partnerFamilies().map(family => {
      const partner =
        family.father_handle === handle
          ? family.mother_handle
          : family.father_handle
      return (partner && this._graph.person(partner)) || null
    })
  }

  firstUpdated() {
    super.firstUpdated()
    this.renderRoot.getElementById('container').append(this._chart.node)
  }

  willUpdate(changed) {
    super.willUpdate(changed)
    if (!layoutProperties.some(name => changed.has(name))) {
      return
    }
    // Another root person starts with their first family
    if (changed.has('grampsId') && !changed.has('_familyIndex')) {
      this._familyIndex = 0
    }
    // A selected person who is not in the data yet is still being fetched, so
    // the current chart stays until new data arrives. If the new data does not
    // contain them either, the chart is cleared.
    const {handle} = this._graph.personByGrampsId(this.grampsId) ?? {}
    if (handle) {
      this._layout = layoutFan(this._graph, handle, {
        depth: this.depth,
        family: this.family,
        familyIndex: this._familyIndex,
      })
    } else if (changed.has('data')) {
      this._layout = null
    }
  }

  updated() {
    if (!this._layout) {
      this._chart.clear()
      return
    }
    this._chart.update(this._layout, this.chartOptions())
  }

  chartOptions() {
    return {
      color: this.color || 'default',
      nameDisplayFormat: this.nameDisplayFormat,
      otherLabel: this._('Other'),
      // The 2-way fan chart shows the children itself, and the menu only in
      // a tab beside them when they do not all fit
      childrenButton:
        this._children().length > 0 &&
        (!this.family || Boolean(this._layout?.more)),
      familiesButton: this._partnerFamilies().length > 1,
      childrenLabel: this._('Children'),
      familiesLabel: this._('Families'),
      unknownLabel: this._('Unknown'),
      duration: chartTransitionDuration(),
      bboxWidth: this.containerWidth,
      bboxHeight: this.containerHeight,
    }
  }

  // The children of the root person, in the 2-way fan chart those of the
  // shown family
  _children() {
    const shown = this.family && this._layout?.family
    if (!shown) {
      return rootRelatives(this._graph, this.grampsId, 'children')
    }
    return (shown.child_ref_list ?? [])
      .map(({ref}) => this._graph.person(ref))
      .filter(person => person?.gramps_id)
  }

  _openMenu(e) {
    this.renderRoot.getElementById('relatives-menu').open(e.target)
  }

  _openFamiliesMenu(e) {
    this.renderRoot.getElementById('families-menu').open(e.target)
  }
}

window.customElements.define('grampsjs-fan-chart', GrampsjsFanChart)
