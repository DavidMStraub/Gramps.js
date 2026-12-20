import {arc as d3arc} from 'd3-shape'
import {create, local, select} from 'd3-selection'
import {schemePaired, interpolateWarm, schemeYlOrRd} from 'd3-scale-chromatic'
import {ChartViewport} from './ChartViewport.js'
import {
  buttonRadius,
  enterChartButtons,
  styleChartButtons,
} from './chartButton.js'
import {joinWithTransitions, transitionColor} from './animatedJoin.js'
import {
  invertFrame,
  placeArc,
  relateFanLayouts,
  tabWidth,
} from './layout/fanLayout.js'
import {categoricalColors, categoricalOther, chartPalette} from './palette.js'
import {LegendCategorical, LegendColorBar, isHoverDevice} from './util.js'
import {chartNameDisplayFormat, fireEvent} from '../util.js'

// Values by which the arcs can be coloured. `fct` returns the value of a
// person, and `type` says how values are mapped to colours.
export const fanColorModes = {
  default: {},
  nEvents: {
    type: 'count',
    fct: person => person?.event_ref_list?.length,
  },
  nNotes: {
    type: 'count',
    fct: person => person?.note_list?.length,
  },
  nPaths: {
    type: 'multiplicity',
  },
  birthYear: {
    type: 'number',
    fct: person =>
      person?.extended?.events?.[person?.birth_ref_index]?.date?.year ||
      undefined,
  },
  deathYear: {
    type: 'number',
    fct: person =>
      person?.extended?.events?.[person?.death_ref_index]?.date?.year ||
      undefined,
  },
  age: {
    type: 'number',
    fct: person => {
      let dBirth = person?.extended?.events?.[person?.birth_ref_index]?.date
      dBirth =
        // only normal dates, no spans etc., quality not estimated
        dBirth !== undefined && dBirth.modifier === 0 && dBirth.quality !== 1
          ? dBirth.sortval || undefined
          : undefined
      let dDeath = person?.extended?.events?.[person?.death_ref_index]?.date
      dDeath =
        dDeath !== undefined && dDeath.modifier === 0 && dDeath.quality !== 1
          ? dDeath.sortval || undefined
          : undefined
      if (dBirth === undefined || dDeath === undefined) {
        return undefined
      }
      return (dDeath - dBirth) / 365.25
    },
  },
  // Surname of the birth name, else of the primary name
  surname: {
    type: 'category',
    fct: person => {
      const names = [person?.primary_name, ...(person?.alternate_names ?? [])]
      const name =
        names.find(n => n?.type === 'Birth Name') ?? person?.primary_name
      const surname = name?.surname_list?.[0]
      if (surname === undefined) {
        return undefined
      }
      return `${surname.prefix} ${surname.surname}`.trim()
    },
  },
  religion: {
    type: 'category',
    fct: person =>
      person?.extended?.events?.filter(event => event?.type === 'Religion')?.[0]
        ?.description,
  },
}

// The categorical colours, then the colour of all remaining categories
const schemeCategorical = [...categoricalColors, categoricalOther]
const maxCategories = categoricalColors.length

// The colour of a count from 1, with 8 and above sharing the last colour
const countColor = count => schemeYlOrRd[9][count > 8 ? 8 : count]

// Returns the categories of the people in `nodes` by `categoryOf(person)`,
// from the largest to the smallest share of the chart. The share of a
// category is the sum of the angles of its arcs. Each generation fills the
// circle, so an ancestor's angle is their share of the root person's
// ancestry, and categories of large branches come before those of many small
// arcs in the outer generations.
function categoriesByShare(nodes, categoryOf) {
  const shares = new Map()
  for (const node of nodes) {
    const category = categoryOf(node.person)
    if (category !== undefined) {
      shares.set(category, (shares.get(category) ?? 0) + node.x1 - node.x0)
    }
  }
  return [...shares.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([category]) => category)
}

// The legend of the counts 0 to 8 and above
function countLegend(palette) {
  const legendData = [...Array(8).keys()].map(i => ({
    label: i,
    color: schemeYlOrRd[9][i],
  }))
  legendData.push({label: '≥ 8', color: schemeYlOrRd[9][8]})
  legendData[0].color = palette.fanNoValue
  return legend =>
    LegendCategorical(legend, legendData, {
      opacity: 0.5,
      textColor: palette.legendText,
    })
}

// Returns the colour of each arc by node, its opacity and the legend of the
// colour mode `color` for the people in `nodes`, where the ancestors fill the
// angle `sweep`
function colorScheme(nodes, color, palette, otherLabel, sweep) {
  const mode = fanColorModes[color] ?? fanColorModes.default
  const people = nodes.map(node => node.person)
  const noLegend = () => null
  if (mode.type === 'number') {
    const values = people.map(mode.fct).filter(x => x !== undefined)
    const min = Math.min(...values)
    const max = Math.max(...values)
    return {
      fill: node => {
        const x = mode.fct(node.person)
        if (x === undefined) {
          return palette.fanNoValue
        }
        return interpolateWarm(max === min ? 0.5 : (x - min) / (max - min))
      },
      opacity: 0.5,
      legend: legend =>
        LegendColorBar(legend, {
          opacity: 0.5,
          maxColorValue: max,
          minColorValue: min,
          textColor: palette.legendText,
        }),
    }
  }
  if (mode.type === 'count') {
    return {
      fill: node => {
        const count = mode.fct(node.person)
        return count ? countColor(count) : palette.fanNoValue
      },
      opacity: 0.5,
      legend: countLegend(palette),
    }
  }
  if (mode.type === 'multiplicity') {
    const multiplicities = {}
    for (const {handle} of people) {
      if (handle) {
        multiplicities[handle] = (multiplicities[handle] ?? 0) + 1
      }
    }
    return {
      fill: node => {
        const count = multiplicities[node.person?.handle] ?? 0
        return node.generation === 0 || !count
          ? palette.fanNoValue
          : countColor(count)
      },
      opacity: 0.5,
      legend: countLegend(palette),
    }
  }
  if (mode.type === 'category') {
    const categories = categoriesByShare(nodes, mode.fct)
    const legendData = categories
      .slice(0, maxCategories)
      .map((category, i) => ({
        label: category,
        color: schemeCategorical[i],
      }))
    if (categories.length > maxCategories) {
      legendData.push({label: otherLabel, color: categoricalOther})
    }
    return {
      fill: node => {
        const category = mode.fct(node.person)
        if (category === undefined) {
          return palette.fanNoValue
        }
        const index = categories.indexOf(category)
        return schemeCategorical[
          index === -1 || index >= maxCategories ? maxCategories : index
        ]
      },
      opacity: 0.3,
      legend: legend =>
        LegendCategorical(legend, legendData, {
          opacity: 0.4,
          textColor: palette.legendText,
        }),
    }
  }
  // Each eighth of the ancestors has its own colour, and the partner and
  // children have the colour of the root person
  return {
    fill: node =>
      node.generation === 0 || node.descendant
        ? palette.fanRoot
        : schemePaired[
            Math.min(Math.max(0, Math.floor((node.x0 / sweep) * 8)), 8)
          ],
    opacity: 0.2,
    legend: noLegend,
  }
}

// Offset of the legend from the top left corner of the view, in pixels
const legendOffset = [60, 152]

// The angles and radii each arc moves `from` and `to`. They can be outside
// the circle while the arc moves in or out of the chart.
const arcMotion = local()

// Returns the arc at `t` of the way from `from` to `to`
const interpolateArc = (from, to, t) => ({
  x0: from.x0 + (to.x0 - from.x0) * t,
  x1: from.x1 + (to.x1 - from.x1) * t,
  y0: from.y0 + (to.y0 - from.y0) * t,
  y1: from.y1 + (to.y1 - from.y1) * t,
})

// Returns `arc` with its angles within the circle and its radii not negative
function clampArc({x0, x1, y0, y1}) {
  const clamp = x => Math.min(Math.max(x, 0), 2 * Math.PI)
  return {
    x0: clamp(x0),
    x1: clamp(x1),
    y0: Math.max(y0, 0),
    y1: Math.max(y1, 0),
  }
}

// Returns the path generators of the arcs of `layout`, with `padding`
// between them, and of the stripe in the colour of the side at the inner
// edge of each arc
function arcShape(layout, padding) {
  const {radius, rotation} = layout
  const arcOf = outerRadius =>
    d3arc()
      .startAngle(d => d.x0 - Math.PI / 2 - rotation)
      .endAngle(d => d.x1 - Math.PI / 2 - rotation)
      .padAngle(d => Math.min((d.x1 - d.x0) / 2, (2 * padding) / radius))
      .padRadius(radius / 2)
      .innerRadius(d => d.y0)
      .outerRadius(outerRadius)
  return {
    arc: arcOf(d => Math.max(d.y0, d.y1 - padding)),
    sideStripe: arcOf(d => d.y0 + 3),
  }
}

// Draws layouts from `layoutFan` into an SVG that is created once. The zoom
// transform is kept as described for `ChartViewport.show`.
//
// When the root person of a new layout is an ancestor or descendant of the
// previous root person, the arcs move as in a zoomable sunburst: the
// ancestor's arc widens to the full circle, or the full circle narrows to the
// arc of the descendant, and the arcs that are in only one of the layouts
// move in or out of the circle. The origin stays in place if it is in view.
// A layout of the same root person that arrives while the arcs move, such as
// one with more ancestors, joins the movement.
//
// With the update option `childrenButton`, the disc of the root person gets
// a menu button labelled `childrenLabel` at its bottom, which fires
// `pedigree:show-children`, or in the 2-way fan chart a tab beside the ring
// of the children. With `familiesButton`, the ring of the partner gets a tab
// labelled `familiesLabel`, which fires `pedigree:show-families`.
export class FanChart {
  constructor() {
    this._svg = create('svg')
      .attr('direction', 'ltr')
      .attr('font-family', 'Inter var')
      .attr('font-size', 12)
      .attr('text-anchor', 'middle')
    this._content = this._svg.append('g').attr('id', 'chart-content')
    this._viewport = new ChartViewport(this._svg, this._content)
    this._arcs = this._content.append('g')
    // The menu button lies on the arcs
    this._buttons = this._content.append('g')
    this._legend = this._svg.append('g').attr('id', 'legend')
    // The drawn layout, to which the next one is related
    this._layout = undefined
    // The movement of the arcs while they move: the frame from where they
    // started to the current layout, and how far they have moved
    this._motion = null
    // The arc that last related two root people, or the last clicked arc, as
    // described for `relateFanLayouts`. It names both people, so it stays
    // valid when the chart is cleared or the data changes.
    this._lineageArc = undefined
    this._arcShape = null
    this._nameOptions = {}
  }

  get node() {
    return this._svg.node()
  }

  get viewport() {
    return this._viewport
  }

  // Removes the chart and the legend, keeping the zoom transform. The next
  // layout is not related to the removed one.
  clear() {
    this._arcs.interrupt('arc')
    this._motion = null
    this._layout = undefined
    this._arcs.selectChildren().remove()
    this._buttons.selectChildren().remove()
    this._legend.selectChildren().remove()
  }

  // Draws `layout`, with the arcs coloured by the colour mode `color` from
  // `fanColorModes` and its legend in the top left corner of the view. A
  // legend with more categories than colours ends with `otherLabel`. Without
  // `interactive`, arcs have no click or hover handling or cursor. Colours
  // other than those of the colour modes come from `palette`. Arcs move and
  // change colour over `duration` milliseconds, and names are drawn once the
  // arcs have stopped moving.
  update(
    layout,
    {
      color = 'default',
      nameDisplayFormat = chartNameDisplayFormat.surnameThenGiven,
      otherLabel = 'Other',
      interactive = true,
      childrenButton = false,
      familiesButton = false,
      childrenLabel = '',
      familiesLabel = '',
      unknownLabel = 'Unknown',
      palette = chartPalette,
      padding = 3,
      fit = false,
      duration = 0,
      bboxWidth,
      bboxHeight,
    } = {}
  ) {
    const newLayout = layout !== this._layout
    const relation = relateFanLayouts(this._layout, layout, {
      lineageArc: this._lineageArc,
    })
    this._lineageArc = relation.lineageArc ?? this._lineageArc
    this._layout = layout
    const [root] = layout.nodes
    // The origin is the centre of both layouts
    const origin = [0, 0]
    this._viewport.show({
      bounds: layout.bounds,
      size: [bboxWidth, bboxHeight],
      rootHandle: root.handle,
      candidates:
        relation.kind === 'lineage' ? [{key: 'origin', position: origin}] : [],
      positions: new Map([['origin', origin]]),
      fit,
      newLayout,
    })
    const scheme = colorScheme(
      layout.nodes,
      color,
      palette,
      otherLabel,
      layout.sweep
    )
    this._arcShape = arcShape(layout, padding)
    this._nameOptions = {
      nameDisplayFormat,
      palette,
      padding,
      rotation: layout.rotation,
      unknownLabel,
    }
    const cells = this._joinArcs(layout, relation, duration)
    this._colorArcs(cells, {scheme, palette, duration})
    setFanInteraction(cells, {
      interactive,
      onClick: arc => {
        this._lineageArc = {
          descendant: root.handle,
          ancestor: arc.handle,
          key: arc.key,
        }
      },
    })
    this._updateButtons(
      [
        childrenButton && {
          name: 'children',
          place: layout.more ?? root,
          label: childrenLabel,
        },
        familiesButton &&
          layout.partner && {
            name: 'families',
            place: layout.partner,
            label: familiesLabel,
          },
      ].filter(button => interactive && button),
      {rotation: layout.rotation, palette, padding}
    )
    const [x, y] = this._viewport.viewStart
    this._legend.selectChildren().remove()
    this._legend
      .attr(
        'transform',
        `translate(${x + legendOffset[0]}, ${y + legendOffset[1]})`
      )
      .call(scheme.legend)
  }

  // Draws the menu `buttons`, each firing `pedigree:show-${name}` with its
  // `label`: at the bottom of the disc of the root person, or as a tab on the
  // right of a ring, beside the edge at the angle `x0` of its `place` from
  // `y0` to `y1`. Like the names, they are hidden while the arcs move.
  _updateButtons(buttons, {palette, rotation, padding}) {
    const middle = d => (d.y0 + d.y1) / 2
    // A tab is turned along the edge, in degrees clockwise from the right
    const angle = d => ((d.x0 - Math.PI - rotation) * 180) / Math.PI
    this._buttons.attr('display', this._motion ? 'none' : null)
    const joined = this._buttons
      .selectChildren('.chart-button')
      .data(buttons, d => d.name)
      .join(enter =>
        enterChartButtons(
          enter,
          function (e, d) {
            fireEvent(this, `pedigree:show-${d.name}`, {})
          },
          {backdrop: false}
        )
      )
      .attr('class', d => `chart-button ${d.name}-triangle`)
      .attr('id', d => `triangle-${d.name}`)
      .attr('aria-label', d => d.label)
      .attr('transform', ({place: d}) => {
        if (d.generation === 0) {
          return `translate(0,${d.y1 - buttonRadius - 4})`
        }
        return `rotate(${angle(d)}) translate(${middle(d)},${
          -tabWidth / 2 - 2
        })`
      })
    const isTab = ({place}) => place.generation !== 0
    // A tab is a piece of ring beside the edge, which runs along the x axis
    // of the turned button, whose origin is in the middle of the tab
    const tabShape = d3arc()
      // As deep as the cells of the ring
      .innerRadius(({place: d}) => d.y0)
      .outerRadius(({place: d}) => d.y1 - padding)
      .startAngle(({place: d}) => Math.PI / 2 - (tabWidth + 2) / middle(d))
      .endAngle(({place: d}) => Math.PI / 2 - 2 / middle(d))
    joined
      .selectAll('.tab')
      .data(d => (isTab(d) ? [d] : []))
      .join(enter => enter.insert('path', ':first-child').attr('class', 'tab'))
      .attr('d', tabShape)
      .attr(
        'transform',
        ({place: d}) => `translate(${-middle(d)},${tabWidth / 2 + 2})`
      )
      .attr('fill', palette.fanRoot)
    // The whole tab is shaded instead, a bit darker than the family beside it
    // and outlined instead of the button while it has keyboard focus
    const shadeTab = function () {
      select(this)
        .select('.tab')
        .attr('fill-opacity', this.matches(':hover, :focus') ? 0.8 : 0.5)
        .attr('stroke', this.matches(':focus-visible') ? palette.text : null)
        .attr('stroke-width', 2)
    }
    joined
      .on('mouseenter.tab mouseleave.tab focus.tab blur.tab', null)
      .style('outline', d => (isTab(d) ? 'none' : null))
      .filter(isTab)
      .on('mouseenter.tab mouseleave.tab focus.tab blur.tab', shadeTab)
      .each(shadeTab)
    joined.select('.shade').attr('r', d => (isTab(d) ? 0 : buttonRadius))
    styleChartButtons(joined, palette, () => 'bottom')
    // The chevron of a tab is white and points down, as of a menu
    joined
      .select('.chevron')
      .attr('fill', d => (isTab(d) ? '#ffffff' : palette.triangle))
      .attr('transform', d =>
        isTab(d)
          ? `rotate(${-angle(d.place)}) translate(-12,-12)`
          : 'translate(-12,-12)'
      )
  }

  // Joins the arcs of `layout` and moves them. For a layout of the same root
  // person, the arcs continue the current movement. Otherwise they start a
  // new one from where they are drawn, which is animated for a layout
  // related by `relation.kind` 'lineage' and drawn at its end for others.
  // Returns the cells of the arcs.
  _joinArcs(layout, relation, duration) {
    const continues =
      duration > 0 && relation.kind === 'sameRoot' && this._motion !== null
    const frame = continues ? this._motion.frame : relation.frame
    if (!continues) {
      // Every arc, also one that is leaving, moves from where it is drawn
      const t = this._motion?.t ?? 1
      this._arcs.selectChildren('g').each(function () {
        const {from, to} = arcMotion.get(this)
        const now = interpolateArc(from, to, t)
        arcMotion.set(this, {from: now, to: placeArc(now, frame)})
      })
    }
    // New arcs start where they are in the frame the movement started in
    const back = invertFrame(frame)
    // Unknown ancestors are not drawn
    const cells = joinWithTransitions(
      this._arcs,
      '.fan-cell',
      layout.nodes.filter(node => node.person?.profile),
      {
        key: node => node.key,
        previousKey: relation.key,
        enter: enter => {
          const entering = enter.append('g').attr('class', 'fan-cell')
          entering.append('path').attr('class', 'fan-arc')
          entering.append('path').attr('class', 'fan-side')
          return entering.each(function (d) {
            arcMotion.set(this, {from: placeArc(d, back), to: d})
          })
        },
        exit: exit => {
          exit.selectAll('text, .fan-line').remove()
          exit.select('.fan-arc').attr('id', null)
        },
        duration,
      }
    ).each(function (d) {
      arcMotion.set(this, {...arcMotion.get(this), to: d})
    })
    cells.select('.fan-arc').attr('id', d => d.key)

    cells.selectAll('text, .fan-line').remove()
    if (continues) {
      this._drawArcs(this._motion.t)
    } else if (duration > 0 && relation.kind === 'lineage') {
      this._startMotion(frame, duration)
    } else {
      this._arcs.interrupt('arc')
      this._motion = null
      this._drawArcs(1)
      this._drawNames()
    }
    return cells
  }

  // Fills the arcs with the colours of `scheme`, changing over `duration`
  // milliseconds, and colours the side stripes
  _colorArcs(cells, {scheme, palette, duration}) {
    const arcs = cells.select('.fan-arc').interrupt('fill')
    // New arcs start with their colour
    arcs
      .filter(function () {
        return !this.hasAttribute('fill')
      })
      .attr('fill', scheme.fill)
    if (duration > 0) {
      const fill = arcs.transition('fill').duration(duration)
      transitionColor(fill, 'fill', scheme.fill)
      fill.attr('fill-opacity', scheme.opacity)
    } else {
      arcs.attr('fill', scheme.fill).attr('fill-opacity', scheme.opacity)
    }
    cells
      .select('.fan-side')
      .attr('display', d => (d.side ? null : 'none'))
      .attr('fill', d => (d.side === 'mother' ? palette.sex.F : palette.sex.M))
  }

  // Moves the arcs over `duration` milliseconds, and draws the names and
  // shows the menu buttons when they stop. `frame` maps where the arcs start to the current layout.
  _startMotion(frame, duration) {
    const motion = {frame, t: 0}
    this._motion = motion
    this._arcs
      .interrupt('arc')
      .transition('arc')
      .duration(duration)
      .tween('arc', () => t => {
        motion.t = t
        this._drawArcs(t)
      })
      .on('end', () => {
        this._motion = null
        this._drawNames()
        this._buttons.attr('display', null)
      })
  }

  // Draws each arc, also those that are leaving, at `t` of its movement
  _drawArcs(t) {
    const {arc, sideStripe} = this._arcShape
    this._arcs.selectChildren('g').each(function () {
      const {from, to} = arcMotion.get(this)
      const clamped = clampArc(interpolateArc(from, to, t))
      const cell = select(this)
      cell.select('.fan-arc').attr('d', arc(clamped))
      cell.select('.fan-side').attr('d', sideStripe(clamped))
    })
  }

  _drawNames() {
    const cells = this._arcs.selectChildren('.fan-cell')
    cells.selectAll('text, .fan-line').remove()
    appendNames(cells, this._nameOptions)
  }
}

// Selects the person of an arc when it is clicked, after calling
// `onClick(node)` with the node of the arc, and shows a preview of the person
// while the pointer is on it. Without `interactive`, arcs have no click or
// hover handling.
function setFanInteraction(cells, {interactive, onClick}) {
  if (!interactive) {
    cells
      .style('cursor', null)
      .on('click', null)
      .on('mouseenter', null)
      .on('mouseleave', null)
    return
  }
  // An unknown partner is not a person to select
  cells
    .style('cursor', d => (d.unknown ? null : 'pointer'))
    .on('click', function (event, d) {
      if (d.unknown) {
        return
      }
      onClick(d)
      fireEvent(this, 'pedigree:person-selected', {
        grampsId: d.person?.gramps_id,
      })
    })
    .on('mouseenter', function (event, d) {
      const grampsId = d.person?.gramps_id
      if (!grampsId || !isHoverDevice()) {
        return
      }
      fireEvent(window, 'object:preview-show', {
        objectType: 'person',
        grampsId,
        anchorRect: this.getBoundingClientRect(),
        chart: true,
      })
    })
    .on('mouseleave', () => {
      if (isHoverDevice()) {
        fireEvent(window, 'object:preview-hide')
      }
    })
}

// Shortens `s` to fit `length` at the font size `size`
function clipString(s, length, size) {
  const nChar = length / (size * 0.6)
  if (s.length <= nChar) {
    return s
  }
  if (nChar < 2) {
    return ''
  }
  return `${s.slice(0, nChar - 2)}…`
}

// Appends the names of the people: two lines across the centre for the root
// person, and two lines along the arc for others whose arc is long enough,
// or along the radius for nodes with `radial`. The chart is turned by
// `rotation` as described for `layoutFan`.
function appendNames(
  cells,
  {nameDisplayFormat, palette, padding, rotation = 0, unknownLabel}
) {
  const surnameFirst =
    nameDisplayFormat === chartNameDisplayFormat.surnameThenGiven
  const [firstName, secondName] = surnameFirst
    ? [p => p.name_surname, p => p.name_given]
    : [p => p.name_given, p => p.name_surname]
  const [firstWeight, secondWeight] = surnameFirst ? [500, 300] : [300, 500]
  const profile = d => d.person.profile
  // An unknown partner has the label on the second line
  const lines = [
    {name: d => firstName(profile(d)), weight: firstWeight},
    {
      name: d => (d.unknown ? unknownLabel : secondName(profile(d))),
      weight: secondWeight,
    },
  ]

  const fontSize = d => Math.min(12, (((d.y0 + d.y1) / 2) * (d.x1 - d.x0)) / 10)
  const centre = cells.filter(d => d.generation === 0)

  // Each line of a name runs along an arc of its own, read from left to
  // right. The letters stand outward from it in both halves of the turned
  // chart.
  const lower = d => d.x0 - rotation >= Math.PI
  const lineRadius = (d, i) => {
    // 0.35em below the middle of the letters
    const middle = (d.y0 + d.y1 - padding) / 2 - 0.35 * fontSize(d)
    const offset = (i - (lines.length - 1) / 2) * 1.2 * fontSize(d)
    return lower(d) ? middle + offset : middle - offset
  }
  const point = (x, r) =>
    `${r * Math.cos(x - Math.PI - rotation)},${
      r * Math.sin(x - Math.PI - rotation)
    }`
  const linePath = (d, i) => {
    const r = lineRadius(d, i)
    return lower(d)
      ? `M${point(d.x1, r)}A${r},${r},0,0,0,${point(d.x0, r)}`
      : `M${point(d.x0, r)}A${r},${r},0,0,1,${point(d.x1, r)}`
  }
  const ancestors = cells
    .filter(d => d.generation > 0 && !d.radial)
    .filter(d => ((d.y0 + d.y1) / 2) * (d.x1 - d.x0) > 50)
  for (const [i, {name, weight}] of lines.entries()) {
    centre
      .append('text')
      .style('fill', palette.fanText)
      .attr('font-weight', weight)
      .attr('dy', `${(i - (lines.length - 1) / 2) * 1.2}em`)
      .text(d => clipString(name(d) || '', 2 * d.y1, fontSize(d)))
    ancestors
      .append('path')
      .attr('class', 'fan-line')
      .attr('id', d => `${d.key}-line${i}`)
      .attr('fill', 'none')
      .attr('d', d => linePath(d, i))
    ancestors
      .append('text')
      .style('fill', palette.fanText)
      .attr('font-weight', weight)
      .attr('font-size', fontSize)
      // The letters hang from the line by their capital height
      .attr('dy', d => (lower(d) ? '0.7em' : 0))
      .append('textPath')
      .attr('xlink:href', d => `#${d.key}-line${i}`)
      .attr('startOffset', '50%')
      .style('text-anchor', 'middle')
      .text(d =>
        clipString(
          name(d) || '',
          (d.x1 - d.x0) * lineRadius(d, i) - padding,
          fontSize(d)
        )
      )
  }
  appendRadialNames(
    cells.filter(d => d.radial),
    {lines, palette, padding, rotation}
  )
}

// Appends the `lines` of each person along the radius of their arc, if the
// arc is wide enough. They read outwards on the right and inwards on the
// left, and straight down they read upwards.
function appendRadialNames(cells, {lines, palette, padding, rotation}) {
  const middle = d => (d.y0 + d.y1) / 2
  // The font size at which the lines fill the width of the arc
  const fontSize = d =>
    Math.min(12, ((d.x1 - d.x0) * d.y0 - padding) / (lines.length * 1.2))
  const labels = cells.filter(d => fontSize(d) >= 5)
  // Each line runs along a radius of its own, `offset` from the middle one
  // at the middle of the ring
  const transform = (d, offset) => {
    // The direction of the radius, in degrees clockwise from the right
    const angle = ((d.x0 + d.x1) / 2 - rotation - Math.PI) * (180 / Math.PI)
    // Rounded, so that straight down reads upwards
    const direction = ((Math.round(angle) % 360) + 360) % 360
    const left = direction >= 90 && direction < 270
    const turn = (((left ? -1 : 1) * offset) / middle(d)) * (180 / Math.PI)
    return `rotate(${angle + turn}) translate(${middle(d)},0)${
      left ? ' rotate(180)' : ''
    }`
  }
  for (const [i, {name, weight}] of lines.entries()) {
    labels
      .append('text')
      .attr('transform', d =>
        transform(d, (i - (lines.length - 1) / 2) * 1.2 * fontSize(d))
      )
      .style('fill', palette.fanText)
      .attr('font-weight', weight)
      .attr('font-size', fontSize)
      .attr('dy', '0.35em')
      .text(d =>
        clipString(name(d) || '', d.y1 - d.y0 - 2 * padding, fontSize(d))
      )
  }
}
