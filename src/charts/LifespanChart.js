// Lifespan (pedigree timeline) chart: each ancestor as a single lifespan bar
// on one shared calendar, clustered by generation (parents, grandparents,
// great-grandparents, ...), colour-coded by sex to match the other tree
// charts, with small on-bar markers for the birth of a child, marriages, and
// death. The event colours are the ones of the Timeline.

import {create} from 'd3-selection'
import {scaleTime} from 'd3-scale'
import {axisBottom} from 'd3-axis'
import {zoom as d3zoom, zoomIdentity, zoomTransform} from 'd3-zoom'
import {formatChartName, getTree, isHoverDevice} from './util.js'
import {categoricalColors, chartPalette} from './palette.js'
import {clipString} from './personCard.js'
import {chartNameDisplayFormat, fireEvent} from '../util.js'
import {SYMBOL_SETS, SYMBOL_SET_DEFAULT} from '../symbols.js'

// The colours of the event types, as in the Timeline
const EVENT_COLOR = {
  birth: categoricalColors[0],
  death: categoricalColors[1],
  marriage: categoricalColors[2],
}

// Same neutral background as the person boxes of the other tree charts, so the
// bars read as subtle by default
const BAR_FILL = chartPalette.personBox

const BAR_H = 18
// Extra vertical gap reserved between generation clusters for the divider
// line and headline (e.g. "Parents", "Grandparents").
const HEADER_H = 34
// Gramps default uncertainty for an "about"/estimated date is ±50 years
// total, i.e. 25 years either side of the recorded value.
const APPROX_YEARS = 25
// Width of the fade of a date that is only a limit ("before", "after"), and
// of the fade of an end that is not known at all
const MISSING_YEARS = 50
// A person without a death event who was born longer ago than this is
// treated as dead, with an unknown date of death
const LIVING_AGE_LIMIT = 100
const MOBILE_WIDTH = 560
const NAME_COLUMN_WIDTH = 220
// Width one needs for the symbol and the age of a child marker
const KID_LABEL_WIDTH = 30
const FONT_FAMILY = "'Inter var', 'Gramps Symbols', sans-serif"

// Gramps date modifiers (gramps.gen.lib.date.Date) and quality
const MOD_BEFORE = 1
const MOD_AFTER = 2
const MOD_ABOUT = 3
const MOD_RANGE = 4
const MOD_SPAN = 5
const QUAL_ESTIMATED = 1

// Chart counter, for ids that are unique in the document
let chartCount = 0

function personDate(person, which) {
  const idx = person?.[`${which}_ref_index`]
  if (idx === undefined || idx === -1) return null
  const event = person?.extended?.events?.[idx]
  const date = event?.date
  if (!date || !date.sortval) return null
  return date
}

// "About" dates and estimated dates carry the Gramps default uncertainty
function isApprox(date) {
  if (!date) return false
  return (
    (date.modifier ?? 0) === MOD_ABOUT || (date.quality ?? 0) === QUAL_ESTIMATED
  )
}

// Converts a Julian Day Number, as in the sort value of a Gramps date, to a
// Date (JDN 2440588 is 1970-01-01, the start of Unix time)
export function sortvalToDate(sortval) {
  return new Date((sortval - 2440588) * 86400000)
}

function addYears(date, years) {
  const d = new Date(date)
  d.setUTCFullYear(d.getUTCFullYear() + years)
  return d
}

function midDate(a, b) {
  return new Date((a.getTime() + b.getTime()) / 2)
}

// Returns the date at the day, month and year of a Gramps date value, with
// the first of the month or year for a missing day or month
function valueToDate(day, month, year) {
  const d = new Date(0)
  d.setUTCFullYear(year, (month || 1) - 1, day || 1)
  return d
}

// The day, month and year of a Gramps date, where a missing day or month is 0
export function dateParts(date) {
  const [day, month, year] = date.dateval ?? []
  if (year) {
    return {day, month, year}
  }
  const d = sortvalToDate(date.sortval)
  return {
    day: d.getUTCDate(),
    month: d.getUTCMonth() + 1,
    year: d.getUTCFullYear(),
  }
}

// The age in whole years at the date `to` of a person born on `from`, both
// as the parts of dates. The birthday counts only if both dates have a month
// (and a day).
export function ageBetween(from, to) {
  let age = to.year - from.year
  if (from.month && to.month) {
    const beforeBirthday =
      to.month < from.month ||
      (to.month === from.month && from.day && to.day && to.day < from.day)
    if (beforeBirthday) {
      age -= 1
    }
  }
  return age
}

function datePartsOfJsDate(d) {
  return {
    day: d.getDate(),
    month: d.getMonth() + 1,
    year: d.getFullYear(),
  }
}

// Whether a Gramps date fades: "about", estimated, "before", "after", range
// and span dates
export function isUncertain(date) {
  return Boolean(date) && dateEdge(date).faded
}

// The uncertain extent of a date as the dates `from` and `to`, which are
// equal for an exact date. `faded` is true if the date is uncertain: "about"
// and estimated dates cover 25 years on both sides, a limit ("before",
// "after") the 50 years before or after it, and a range or span its extent.
export function dateEdge(date) {
  const anchor = sortvalToDate(date.sortval)
  const modifier = date.modifier ?? 0
  if (modifier === MOD_BEFORE) {
    return {from: addYears(anchor, -MISSING_YEARS), to: anchor, faded: true}
  }
  if (modifier === MOD_AFTER) {
    return {from: anchor, to: addYears(anchor, MISSING_YEARS), faded: true}
  }
  if (modifier === MOD_RANGE || modifier === MOD_SPAN) {
    const [d1, m1, y1, , d2, m2, y2] = date.dateval ?? []
    if (y1 && y2) {
      return {
        from: valueToDate(d1, m1, y1),
        to: valueToDate(d2, m2, y2),
        faded: true,
      }
    }
  }
  if (isApprox(date)) {
    return {
      from: addYears(anchor, -APPROX_YEARS),
      to: addYears(anchor, APPROX_YEARS),
      faded: true,
    }
  }
  return {from: anchor, to: anchor, faded: false}
}

// The extent of a person's bar and its uncertain parts as `fades`. A fade "in"
// becomes solid from left to right, a fade "out" the other way around. A
// missing birth or death makes the bar fade over 50 years. `birth` and
// `death` are the Gramps dates, and `alive` ends the bar at `today`. Returns
// null if there is nothing to draw.
export function lifeBar(birth, death, alive, today) {
  const b = birth ? dateEdge(birth) : null
  if (alive && !b) {
    return null
  }
  const d = alive
    ? {from: today, to: today, faded: false}
    : death
    ? dateEdge(death)
    : null
  if (!b && !d) {
    return null
  }
  const fades = []
  let start
  let end
  if (b && d) {
    start = b.from
    end = d.to
    if (
      b.faded &&
      d.faded &&
      ((isApprox(birth) && isApprox(death)) || b.to > d.from)
    ) {
      // No solid part: in until the middle of the life, out from there
      const mid = midDate(midDate(b.from, b.to), midDate(d.from, d.to))
      fades.push({from: start, to: mid, kind: 'in'})
      fades.push({from: mid, to: end, kind: 'out'})
    } else {
      if (b.faded) fades.push({from: b.from, to: b.to, kind: 'in'})
      if (d.faded) fades.push({from: d.from, to: d.to, kind: 'out'})
    }
  } else if (d) {
    // Only the death is known
    end = d.to
    start = addYears(d.from, -MISSING_YEARS)
    fades.push({from: start, to: d.from, kind: 'in'})
    if (d.faded) fades.push({from: d.from, to: d.to, kind: 'out'})
  } else {
    // Only the birth is known
    start = b.from
    end = addYears(b.to, MISSING_YEARS)
    if (b.faded) fades.push({from: b.from, to: b.to, kind: 'in'})
    fades.push({from: b.to, to: end, kind: 'out'})
  }
  return {start, end, fades}
}

// The opacity of a bar at the pixel `px`, as the product of its fades
function opacityAt(px, fades, scale) {
  return fades.reduce((opacity, {from, to, kind}) => {
    const a = scale(from)
    const b = scale(to)
    let t
    if (b > a) {
      t = Math.min(1, Math.max(0, (px - a) / (b - a)))
    } else {
      t = px >= a ? 1 : 0
    }
    return opacity * (kind === 'in' ? t : 1 - t)
  }, 1)
}

// Merges overlapping ranges of pixels
function mergeRanges(ranges) {
  const sorted = ranges.filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0])
  const merged = []
  sorted.forEach(([a, b]) => {
    const last = merged[merged.length - 1]
    if (last && a <= last[1]) {
      last[1] = Math.max(last[1], b)
    } else {
      merged.push([a, b])
    }
  })
  return merged
}

// The parts of [x0, x1] outside `ranges`
function complementRanges(ranges, x0, x1) {
  const result = []
  let pos = x0
  ranges.forEach(([a, b]) => {
    if (a > pos) result.push([pos, Math.min(a, x1)])
    pos = Math.max(pos, b)
  })
  if (pos < x1) result.push([pos, x1])
  return result.filter(([a, b]) => b > a)
}

// The headline of a generation: 0 is the person the chart is centred on
// ("Central Person", the term Gramps uses for the root of a pedigree chart),
// 1 is "Parents", 2 is "Grandparents", and later generations are named by
// `labels`. -1 is the children of the central person.
function generationLabel(gen, labels) {
  if (gen === -1) return labels.children
  if (gen < 0) return null
  return labels.generations[gen] ?? labels.generation(gen)
}

// Collects every ancestor in the tree, along with the direct parent->child
// edges, using the tree's own father/mother links (tree.children[0] is
// always the father, tree.children[1] the mother — see charts/util.js's
// getTree) rather than any positional ordering, so a rendered connector
// always joins the two people it actually represents. A person who appears
// more than once gets one node for each appearance.
function flattenAncestors(tree) {
  const nodes = []
  const edges = []
  function visit(node) {
    if (!node || !node.person?.handle) return
    nodes.push({person: node.person, depth: node.depth, id: node.id})
    const father = node.children?.[0]
    const mother = node.children?.[1]
    if (father && father.person?.handle) {
      visit(father)
      edges.push({parent: father, child: node})
    }
    if (mother && mother.person?.handle) {
      visit(mother)
      edges.push({parent: mother, child: node})
    }
  }
  visit(tree)
  return {nodes, edges}
}

function barPath(x0, x1, top, bot, roundRight) {
  const r = Math.min(5, Math.max(1, (x1 - x0) / 2))
  if (roundRight) {
    return `M${x0 + r},${top} H${x1 - r} Q${x1},${top} ${x1},${top + r} V${
      bot - r
    } Q${x1},${bot} ${x1 - r},${bot} H${x0 + r} Q${x0},${bot} ${x0},${
      bot - r
    } V${top + r} Q${x0},${top} ${x0 + r},${top} Z`
  }
  return `M${x0 + r},${top} H${x1} V${bot} H${x0 + r} Q${x0},${bot} ${x0},${
    bot - r
  } V${top + r} Q${x0},${top} ${x0 + r},${top} Z`
}

// Sets the stops of a horizontal gradient of `color` that has the opacity of
// the bar at each pixel
function setFadeGradient(gradient, color, x0, x1, fades, scale) {
  const points = new Set([x0, x1])
  fades.forEach(({from, to}) => {
    ;[scale(from), scale(to)].forEach(px => {
      if (px > x0 && px < x1) points.add(px)
    })
  })
  gradient.attr('x1', x0).attr('x2', x1)
  gradient.selectAll('stop').remove()
  const width = x1 - x0
  ;[...points]
    .sort((a, b) => a - b)
    .forEach(px => {
      gradient
        .append('stop')
        .attr('offset', width > 0 ? (px - x0) / width : 0)
        .attr('stop-color', color)
        .attr('stop-opacity', opacityAt(px, fades, scale))
    })
}

// Sets the clip path with the pixel ranges `ranges` in `defs`
function setClipRanges(defs, id, ranges, top, height) {
  const clip = defs.append('clipPath').attr('id', id)
  ranges.forEach(([a, b]) => {
    clip
      .append('rect')
      .attr('x', a)
      .attr('y', top)
      .attr('width', b - a)
      .attr('height', height)
  })
}

export function LifespanChart(
  graph,
  {
    grampsId,
    depth = 5,
    familyEvents = {},
    bboxWidth = 900,
    bboxHeight = 600,
    initialZoom = null,
    nameDisplayFormat = chartNameDisplayFormat.surnameThenGiven,
    symbols = SYMBOL_SETS[SYMBOL_SET_DEFAULT],
    labels = {
      generations: [],
      generation: gen => `Generation ${gen}`,
      children: 'Children',
    },
  } = {}
) {
  chartCount += 1
  const uid = `lifespan-${chartCount}`
  const width = Math.max(320, bboxWidth)
  const height = Math.max(320, bboxHeight)
  // On narrow screens the fixed left-hand name gutter leaves almost no room
  // for the bars, so the name/dates move above the bar instead, which gets
  // the full width.
  const isMobile = width < MOBILE_WIDTH
  const MARGIN = {
    top: 24,
    right: isMobile ? 40 : 50,
    bottom: 36,
    left: isMobile ? 10 : NAME_COLUMN_WIDTH,
  }
  const LANE_H = isMobile ? 56 : 40

  const {handle} = graph.personByGrampsId(grampsId) ?? {}
  const svg = create('svg')
    .attr('viewBox', [0, 0, width, height])
    .attr('width', width)
    .attr('height', height)
    .attr('direction', 'ltr')
    // Dragging pans the time axis instead of selecting text, as in the
    // Timeline
    .style('user-select', 'none')
    .attr('font-family', FONT_FAMILY)
    .attr('font-size', 13)
  if (!handle) return svg.node()

  const tree = getTree(graph, handle, depth, false)
  const {nodes, edges} = flattenAncestors(tree)
  if (!nodes.length) return svg.node()

  // The children of the central person, one generation below them
  const rootNode = nodes[0]
  const seenChildren = new Set()
  graph.childRelations(handle).forEach(({handle: childHandle}, i) => {
    const person = graph.person(childHandle)
    if (!person?.handle || seenChildren.has(childHandle)) return
    seenChildren.add(childHandle)
    const child = {person, depth: -1, id: `pc${i}`, order: i}
    nodes.push(child)
    edges.push({parent: rootNode, child})
  })

  // Cluster by generation (oldest ancestors at the top, the person
  // themselves below them and their children at the bottom), and within a
  // generation keep the father's side before the mother's side
  // (ahnentafel-style ordering, via the tree's own id labels).
  const sortedNodes = [...nodes].sort((a, b) => {
    if (b.depth !== a.depth) return b.depth - a.depth
    if (a.depth < 0) return a.order - b.order
    if (a.id === b.id) return 0
    return a.id < b.id ? -1 : 1
  })

  const today = new Date()
  const plotLeft = MARGIN.left
  const plotRight = width - MARGIN.right

  const lives = {}
  let minDate = today
  let maxDate = today
  sortedNodes.forEach(({person, id}) => {
    const birth = personDate(person, 'birth')
    const death = personDate(person, 'death')
    const birthDate = birth ? sortvalToDate(birth.sortval) : null
    // Without a death event, only a person born recently enough is alive
    const alive =
      (person.death_ref_index === -1 || person.death_ref_index === undefined) &&
      !(birthDate && addYears(birthDate, LIVING_AGE_LIMIT) < today)
    const bar = lifeBar(birth, death, alive, today)
    lives[id] = {birth, death, alive, bar}
    if (bar) {
      minDate = Math.min(minDate, bar.start)
      maxDate = Math.max(maxDate, bar.end)
    }
  })
  minDate = new Date(minDate)
  maxDate = new Date(Math.max(maxDate, today))
  const span = maxDate - minDate || 1
  minDate = new Date(minDate.getTime() - span * 0.03)
  maxDate = new Date(maxDate.getTime() + span * 0.03)

  const x = scaleTime().domain([minDate, maxDate]).range([plotLeft, plotRight])

  const gRoot = svg.append('g')
  const gAxis = gRoot.append('g').attr('class', 'axis')
  const gToday = gRoot.append('g')
  const gEdges = gRoot.append('g')
  const gBars = gRoot.append('g')
  // labels and cluster headers are drawn at a fixed position each frame
  // (not scaled), so they live outside gRoot and don't need a clip-path
  const gLabels = svg.append('g')
  const gHeaders = svg.append('g')

  const laneY = {}
  const clusterHeaders = []
  let y = MARGIN.top
  let prevDepth
  sortedNodes.forEach(node => {
    if (node.depth !== prevDepth) {
      const label = generationLabel(node.depth, labels)
      if (label) {
        clusterHeaders.push({y: y + HEADER_H / 2, label})
        y += HEADER_H
      }
      prevDepth = node.depth
    }
    // On mobile the name/dates sit above the bar within the same (taller)
    // lane, so the bar itself sits toward the bottom of the slot.
    laneY[node.id] = isMobile ? y + LANE_H - BAR_H / 2 - 4 : y + LANE_H / 2
    y += LANE_H
  })
  const totalHeight = y + MARGIN.bottom
  svg.attr('viewBox', [0, 0, width, totalHeight]).attr('height', totalHeight)

  clusterHeaders.forEach(({y: hy, label}) => {
    gHeaders
      .append('line')
      .attr('x1', 8)
      .attr('x2', width - 8)
      .attr('y1', hy)
      .attr('y2', hy)
      .attr('stroke', 'var(--grampsjs-body-font-color-20)')
      .attr('stroke-dasharray', '4,3')
      .attr('stroke-width', 1)
    gHeaders
      .append('text')
      .attr('x', 12)
      .attr('y', hy + 17)
      .attr('font-weight', 500)
      .attr('fill', 'var(--grampsjs-body-font-color-50)')
      .text(label)
  })

  // The axis looks like the one of the Timeline
  function drawAxis(scale) {
    gAxis.attr('transform', `translate(0,${totalHeight - MARGIN.bottom})`)
    gAxis.call(
      axisBottom(scale)
        .ticks(Math.max(3, Math.floor((plotRight - plotLeft) / 90)))
        .tickSizeOuter(0)
    )
    gAxis
      .style('font-size', '14px')
      .style('font-family', 'var(--grampsjs-body-font-family)')
    gAxis
      .selectAll('text')
      .attr('fill', 'var(--grampsjs-body-font-color-50)')
      .attr('font-weight', 550)
    gAxis
      .selectAll('line,path')
      .attr('stroke', 'var(--grampsjs-body-font-color-50)')
      .attr('stroke-width', 1.5)
  }

  // The name and the years of a node, from its dates. Without any date
  // there are no years, as "?–" would read as living.
  function nodeTexts(node) {
    const {birth, death, alive} = lives[node.id]
    const birthDate = birth ? sortvalToDate(birth.sortval) : null
    const deathDate = death ? sortvalToDate(death.sortval) : null
    const nameStr =
      formatChartName(node.person.profile, nameDisplayFormat) ||
      node.person.gramps_id
    const yearsStr =
      !birthDate && !deathDate
        ? ''
        : `${birthDate ? birthDate.getUTCFullYear() : '?'}–${
            alive ? '' : deathDate ? deathDate.getUTCFullYear() : '?'
          }`
    return {nameStr, yearsStr}
  }

  // Selecting and previewing a person by click, Enter and hover. `key`
  // identifies the element for restoring its focus after a redraw.
  function addPersonInteraction(selection, node, {focusable, label}) {
    const {person} = node
    const select = () =>
      fireEvent(selection.node(), 'pedigree:person-selected', {
        grampsId: person.gramps_id,
      })
    selection
      .attr('data-focus', node.id)
      .attr('role', 'link')
      .attr('aria-label', label)
      .attr('tabindex', focusable ? 0 : null)
      .style('cursor', 'pointer')
      .on('click', select)
      .on('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          select()
        }
      })
      .on('mouseenter', function () {
        if (!isHoverDevice()) return
        fireEvent(window, 'object:preview-show', {
          objectType: 'person',
          grampsId: person.gramps_id,
          anchorRect: this.getBoundingClientRect(),
          chart: true,
        })
      })
      .on('mouseleave', () => {
        if (isHoverDevice()) {
          fireEvent(window, 'object:preview-hide')
        }
      })
    return select
  }

  // The names and years do not depend on the zoom, so they are drawn once.
  // They are above the bar on mobile (full-width bar below) and left of the
  // plot area in two lines on larger screens. People without a bar are
  // reached through their name.
  function drawLabels() {
    sortedNodes.forEach(node => {
      const cy = laneY[node.id]
      const top = cy - BAR_H / 2
      const {nameStr, yearsStr} = nodeTexts(node)
      const {bar} = lives[node.id]
      const label = gLabels.append('g')
      const name = label
        .append('text')
        .attr('x', isMobile ? 8 : 12)
        .attr('y', isMobile ? top - 6 : cy - 2)
        .attr('font-weight', 500)
        .attr('fill', 'var(--grampsjs-body-font-color-90)')
        .text(
          clipString(
            nameStr,
            isMobile
              ? width - 24 - (yearsStr ? yearsStr.length * 7 + 8 : 0)
              : NAME_COLUMN_WIDTH - 24
          )
        )
      addPersonInteraction(name, node, {
        focusable: !bar,
        label: yearsStr ? `${nameStr}, ${yearsStr}` : nameStr,
      })
      if (!yearsStr) return
      const years = label
        .append('text')
        .attr('font-weight', 350)
        .attr('fill', 'var(--grampsjs-body-font-color-50)')
        .text(yearsStr)
        .style('pointer-events', 'none')
      if (isMobile) {
        years
          .attr('x', width - 8)
          .attr('y', top - 6)
          .attr('text-anchor', 'end')
      } else {
        years
          .attr('x', 12)
          .attr('y', cy + 13)
          .attr('font-size', 12)
      }
    })
  }

  function drawFrame(scale) {
    gEdges.selectAll('*').remove()
    gToday.selectAll('*').remove()
    // gBars is intentionally NOT cleared here — see the per-person join below.

    const todayX = scale(today)
    if (todayX >= plotLeft && todayX <= plotRight) {
      gToday
        .append('line')
        .attr('x1', todayX)
        .attr('x2', todayX)
        .attr('y1', MARGIN.top - 10)
        .attr('y2', totalHeight - MARGIN.bottom)
        .attr('stroke', 'var(--md-sys-color-primary)')
        .attr('stroke-dasharray', '3,3')
        .attr('opacity', 0.6)
    }

    // parent -> child drop lines, anchored to whichever border of each bar
    // actually faces the other bar so the dashed line never runs through
    // (rather than up to the edge of) either one.
    edges.forEach(({parent, child}) => {
      const birth = personDate(child.person, 'birth')
      if (!birth) return
      const parentY = laneY[parent.id]
      const childY = laneY[child.id]
      if (parentY === undefined || childY === undefined) return
      const cx = scale(sortvalToDate(birth.sortval))
      const y1 = parentY < childY ? parentY + BAR_H / 2 : parentY - BAR_H / 2
      const y2 = childY < parentY ? childY + BAR_H / 2 : childY - BAR_H / 2
      gEdges
        .append('line')
        .attr('x1', cx)
        .attr('x2', cx)
        .attr('y1', y1)
        .attr('y2', y2)
        .attr('stroke', 'var(--grampsjs-body-font-color-30)')
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '2,2')
    })

    sortedNodes.forEach(node => {
      const {person} = node
      const cy = laneY[node.id]
      const top = cy - BAR_H / 2
      const bot = cy + BAR_H / 2
      const {birth, death, alive, bar} = lives[node.id]
      const deathDate = death ? sortvalToDate(death.sortval) : null
      const color = chartPalette.sex[person.profile?.sex] ?? chartPalette.sex.U

      const {nameStr, yearsStr} = nodeTexts(node)

      if (!bar) return
      const x0 = scale(bar.start)
      const x1 = scale(bar.end)
      const {fades} = bar

      // The bar <path> and its sex-accent <rect> are stable, keyed, reused
      // DOM nodes (never removed+recreated across zoom-driven redraws) —
      // only their attributes are updated in place. Everything else in the
      // group (outlines, markers) is cheap to rebuild every frame and isn't
      // what a drag gesture is usually anchored to. Destroying the exact
      // element a touch/pointer drag started on (as a blanket per-frame
      // redraw used to do) silently ends that gesture after the first move
      // on some browsers. The bars are keyed by the position in the tree,
      // as a person can appear more than once.
      let g = gBars.select(`g[data-node="${node.id}"]`)
      if (g.empty()) {
        g = gBars.append('g').attr('data-node', node.id)
        g.append('defs')
        g.append('path').attr('class', 'bar')
        g.append('rect')
          .attr('class', 'sex-accent')
          .style('pointer-events', 'none')
      } else {
        g.selectAll(
          '.outline, .end-age, .kid-symbol, .kid-age, .marriage-symbol'
        ).remove()
      }

      // The fill and the sex accent fade, the outline stays. The outline is
      // dashed where the dates are uncertain.
      const defs = g.select('defs')
      defs.selectAll('*').remove()
      const fillId = `${uid}-fill-${node.id}`
      const accentId = `${uid}-accent-${node.id}`
      setFadeGradient(
        defs
          .append('linearGradient')
          .attr('id', fillId)
          .attr('gradientUnits', 'userSpaceOnUse'),
        BAR_FILL,
        x0,
        x1,
        fades,
        scale
      )
      setFadeGradient(
        defs
          .append('linearGradient')
          .attr('id', accentId)
          .attr('gradientUnits', 'userSpaceOnUse'),
        color,
        x0,
        x1,
        fades,
        scale
      )

      const d = barPath(x0, x1, top, bot, !alive)
      const bio = yearsStr ? `${nameStr}, ${yearsStr}` : nameStr
      const barSelection = g
        .select('path.bar')
        .attr('d', d)
        .attr('fill', `url(#${fillId})`)
        .attr('stroke', 'none')
        .style('pointer-events', 'all')
      const select = addPersonInteraction(barSelection, node, {
        focusable: true,
        label: bio,
      })

      const dashed = mergeRanges(
        fades.map(({from, to}) => [
          Math.max(x0, scale(from)),
          Math.min(x1, scale(to)),
        ])
      )
      const solid = complementRanges(dashed, x0, x1)
      const outline = (cls, ranges, dasharray) => {
        if (!ranges.length) return
        const clipId = `${uid}-${cls}-${node.id}`
        setClipRanges(defs, clipId, ranges, top - 2, BAR_H + 4)
        g.append('path')
          .attr('class', `outline ${cls}`)
          .attr('d', d)
          .attr('fill', 'none')
          .attr('stroke', 'var(--grampsjs-body-font-color-20)')
          .attr('stroke-width', 1)
          .attr('stroke-dasharray', dasharray)
          .attr('clip-path', `url(#${clipId})`)
          .style('pointer-events', 'none')
      }
      outline('solid', solid, null)
      outline('dashed', dashed, '3,2')

      // sex indicator: a single subtle line along the bottom of the bar,
      // rather than colouring the whole bar
      g.select('rect.sex-accent')
        .attr('x', x0 + 2)
        .attr('y', bot - 2.5)
        .attr('width', Math.max(0, x1 - x0 - 4))
        .attr('height', 2.5)
        .attr('rx', 1.25)
        .attr('fill', `url(#${accentId})`)

      // end marker: death symbol and age at death, or the current age. The
      // age counts from the full dates.
      const birthParts = birth ? dateParts(birth) : null
      if (birthParts && (alive || deathDate)) {
        const age = ageBetween(
          birthParts,
          alive ? datePartsOfJsDate(today) : dateParts(death)
        )
        const ageApprox = alive
          ? isUncertain(birth)
          : isUncertain(birth) || isUncertain(death)
        g.append('text')
          .attr('class', 'end-age')
          .attr('x', x1 + 5)
          .attr('y', cy + 4.5)
          .attr('font-size', 12)
          .attr('fill', 'var(--grampsjs-body-font-color-60)')
          .text(
            `${alive ? '' : `${symbols.deathSymbol} `}${
              ageApprox ? '~' : ''
            }${age}`
          )
      }

      // birth-of-child markers, using each child's own already-fetched birth
      // date, drawn inside the bar itself rather than floating above it. The
      // age is shown only where the next marker leaves room for it, and is
      // always available as the title of the symbol.
      const kids = edges
        .filter(e => e.parent.id === node.id)
        .map(({child}) => {
          const kidBirth = personDate(child.person, 'birth')
          return kidBirth
            ? {
                child,
                kidBirth,
                kx: scale(sortvalToDate(kidBirth.sortval)),
              }
            : null
        })
        .filter(kid => kid && kid.kx >= x0 + 2 && kid.kx <= x1 - 2)
        .sort((p, q) => p.kx - q.kx)
      kids.forEach(({child, kidBirth, kx}, i) => {
        const age = birthParts
          ? ageBetween(birthParts, dateParts(kidBirth))
          : null
        const next = kids[i + 1]
        const hasRoom = !next || next.kx - kx >= KID_LABEL_WIDTH
        const childName =
          formatChartName(child.person.profile, nameDisplayFormat) ||
          child.person.gramps_id
        g.append('text')
          .attr('class', 'kid-symbol')
          .attr('x', kx - 1)
          .attr('y', cy + 4.5)
          .attr('text-anchor', 'end')
          .attr('font-size', 12)
          .attr('fill', EVENT_COLOR.birth)
          .on('click', select)
          .text(symbols.birthSymbol)
          .append('title')
          .text(age === null ? childName : `${childName}, ${age}`)
        if (age !== null && hasRoom) {
          g.append('text')
            .attr('class', 'kid-age')
            .attr('x', kx + 1)
            .attr('y', cy + 4.5)
            .attr('font-size', 12)
            .attr('fill', 'var(--grampsjs-body-font-color-60)')
            .style('pointer-events', 'none')
            .text(age)
        }
      })

      // marriage marker(s), from the secondary family-events lookup
      ;(person?.extended?.families ?? []).forEach(fam => {
        const marriage = (fam.event_ref_list ?? [])
          .map(ref => familyEvents[ref.ref])
          .find(ev => ev?.type === 'Marriage')
        if (!marriage?.date?.sortval) return
        const mx = scale(sortvalToDate(marriage.date.sortval))
        if (mx < x0 + 2 || mx > x1 - 2) return
        g.append('text')
          .attr('class', 'marriage-symbol')
          .attr('x', mx)
          .attr('y', cy + 4.5)
          .attr('text-anchor', 'middle')
          .attr('font-size', 13)
          .attr('fill', EVENT_COLOR.marriage)
          .style('pointer-events', 'none')
          .text(symbols.marriageSymbol)
      })
    })
  }

  const defs = svg.append('defs')
  const clip = defs.append('clipPath').attr('id', `${uid}-clip`)
  clip
    .append('rect')
    .attr('x', plotLeft)
    .attr('y', 0)
    // The end markers of the bars in the right margin are not clipped
    .attr('width', width - plotLeft - 4)
    .attr('height', totalHeight)
  gEdges.attr('clip-path', `url(#${uid}-clip)`)
  gBars.attr('clip-path', `url(#${uid}-clip)`)
  gToday.attr('clip-path', `url(#${uid}-clip)`)

  drawAxis(x)
  drawLabels()
  drawFrame(x)

  const zoomBehavior = d3zoom()
    .scaleExtent([1, 40])
    .translateExtent([
      [plotLeft, 0],
      [plotRight, totalHeight],
    ])
    .extent([
      [plotLeft, 0],
      [plotRight, totalHeight],
    ])
    // Plain wheel scrolls the chart, as it is taller than the view, and only
    // Ctrl/⌘ + wheel zooms. Touch is excluded: d3-zoom calls preventDefault()
    // on every touchmove of a gesture it has captured, whatever the
    // direction, which would block the native vertical scrolling. Touch
    // devices zoom with the zoom buttons instead.
    .filter(event => {
      if (event.type.startsWith('touch') || event.button) {
        return false
      }
      if (event.type === 'wheel') {
        return event.ctrlKey || event.metaKey
      }
      return !event.ctrlKey
    })
    .wheelDelta(
      event =>
        -event.deltaY *
        (event.deltaMode === 1 ? 0.05 : event.deltaMode ? 1 : 0.002) *
        (event.ctrlKey || event.metaKey ? 10 : 1)
    )
    .on('zoom', event => {
      const newScale = event.transform.rescaleX(x)
      drawAxis(newScale)
      drawFrame(newScale)
    })

  svg.call(zoomBehavior)
  // d3-zoom lets a wheel event through at the zoom limits, where Ctrl/⌘ +
  // wheel would zoom the whole page
  svg.on(
    'wheel.lifespan',
    event => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault()
      }
    },
    {passive: false}
  )
  if (initialZoom) {
    svg.call(zoomBehavior.transform, initialZoom)
  } else {
    svg.node().__zoom = zoomIdentity
  }

  // The same actions as the viewport of the other charts, for the buttons and
  // keys of the tree view. The time axis zooms and moves sideways; moving up
  // and down scrolls the chart.
  const transitioned = duration =>
    duration > 0 ? svg.transition().duration(duration) : svg
  const rootY = laneY[rootNode.id]
  svg.node().viewport = {
    zoomBy(factor, {duration = 0} = {}) {
      transitioned(duration).call(zoomBehavior.scaleBy, factor)
    },
    panBy(dx, dy, {duration = 0} = {}) {
      const {k} = zoomTransform(svg.node())
      transitioned(duration).call(zoomBehavior.translateBy, dx / k, 0)
      svg.node().parentElement?.scrollBy({
        top: -dy,
        behavior: duration > 0 ? 'smooth' : 'auto',
      })
    },
    fit({duration = 0} = {}) {
      transitioned(duration).call(zoomBehavior.transform, zoomIdentity)
    },
    // Scrolls the row of the central person to the middle of the view
    centreRoot({duration = 0} = {}) {
      const container = svg.node().parentElement
      if (!container) return
      const offset =
        svg.node().getBoundingClientRect().top -
        container.getBoundingClientRect().top +
        container.scrollTop
      container.scrollTo({
        top: offset + rootY - container.clientHeight / 2,
        behavior: duration > 0 ? 'smooth' : 'auto',
      })
    },
  }

  return svg.node()
}
