import {ChartCanvas, place} from './ChartCanvas.js'
import {cornerRadius, roundedPath, sameX, samePoint} from './connectors.js'
import {
  appendFamilyMarker,
  familyMarkerPosition,
  setFamilyInteraction,
} from './familyMarker.js'
import {relationshipLayoutDefaults} from './layout/relationshipLayout.js'

const {boxWidth, boxHeight} = relationshipLayoutDefaults

// A link runs from the marker of a family, or the bottom of a single
// parent's card, to the top of the child's card, along the right-angled
// route of its `points`. The line down from the source and the bar its links
// share are drawn once, as the source's trunk, and each link as the branch
// from where it leaves the bar, so that a dashed link does not run along the
// lines of the others.
const markerPosition = familyMarkerPosition

// Returns the trunk of each source and the branch of each link. A link up to
// a child in the same row, which arches over it, has no trunk.
//
// A line is dashed where all children it leads to are not birth children:
// the trunk if all of them are, and the bar beyond the last birth child on
// each side, which the outermost branch on that side draws as its start.
//
// Where one line turns from an end of the bar down, the corner is rounded:
// the stem's as part of the trunk, and a branch's as the start of the
// branch, from the bar, which then stops short of that end. Where the stem
// and a branch meet the bar at the same x, the lines meet square.
function trunksAndBranches(links) {
  const trunks = new Map()
  const branches = []
  for (const link of links) {
    const {points, source} = link
    if (points.length === 0) {
      continue
    }
    if (points[1][1] < points[0][1]) {
      branches.push({...link, route: points})
      continue
    }
    const [start, corner, leave] = points
    const trunk = trunks.get(source.key) ?? {
      key: `trunk:${source.key}`,
      kind: 'trunk',
      source,
      target: source,
      route: [start, corner],
      left: corner[0],
      right: corner[0],
      branches: [],
    }
    trunk.left = Math.min(trunk.left, leave[0])
    trunk.right = Math.max(trunk.right, leave[0])
    trunks.set(source.key, trunk)
    const branch = {...link, route: points.slice(2)}
    trunk.branches.push(branch)
    branches.push(branch)
  }
  const isBirth = link => link.relation === 'Birth'
  for (const trunk of trunks.values()) {
    const stemX = trunk.route[0][0]
    const half = (trunk.right - trunk.left) / 2
    trunk.dashed = !trunk.branches.some(isBirth)
    // A stem at one end of the bar turns into it, unless a branch goes on
    // straight down from it
    trunk.stemTurns =
      half > 0 &&
      (sameX(stemX, trunk.left) || sameX(stemX, trunk.right)) &&
      !trunk.branches.some(({route}) => sameX(route[0][0], stemX))
    // Where the trunk's bar ends on each side, short of a rounded corner
    trunk.barEnds = {left: stemX, right: stemX}
    for (const side of ['left', 'right']) {
      const sign = side === 'left' ? -1 : 1
      const end = trunk[side]
      const outward = trunk.branches.filter(
        ({route}) => sign * (route[0][0] - stemX) > 0.5
      )
      const [outer] = outward.filter(({route}) => sameX(route[0][0], end))
      if (!outer) {
        continue
      }
      // The bar reaches as far as the birth children on this side; beyond
      // them, the outermost branch draws it
      const solidEnd = trunk.dashed
        ? end
        : outward
            .filter(isBirth)
            .map(({route}) => route[0][0])
            .reduce((a, b) => (sign * (b - a) > 0 ? b : a), stemX)
      const [[x, y], next] = outer.route
      if (sameX(solidEnd, end)) {
        const down = next[1] - y
        const radius = Math.min(
          cornerRadius,
          half,
          outer.route.length === 2 ? down : down / 2
        )
        trunk.barEnds[side] = end - sign * radius
        outer.lead = [x - sign * radius, y]
      } else {
        trunk.barEnds[side] = solidEnd
        outer.lead = [solidEnd, y]
      }
    }
  }
  const drawn = [...trunks.values(), ...branches]
  addCrossingGaps(drawn)
  return drawn
}

// Returns the lines that make up the path of a drawn link, each as the
// points of its corners
function linesOf(link) {
  if (link.kind !== 'trunk') {
    return [[...(link.lead ? [link.lead] : []), ...link.route]]
  }
  const [stemStart, stemEnd] = link.route
  const {left, right} = link.barEnds
  const [stemX, barY] = stemEnd
  if (link.stemTurns) {
    const end = sameX(stemX, link.left) ? right : left
    return [[stemStart, stemEnd, [end, barY]]]
  }
  if (sameX(left, right)) {
    return [[stemStart, stemEnd]]
  }
  return [
    [stemStart, stemEnd],
    [
      [left, barY],
      [right, barY],
    ],
  ]
}

// Joins the vertical pieces of one source that continue each other into one
// line, such as the stem and the branch to a single child straight below,
// which meet where the source's bar would be
function joinVerticals(pieces) {
  const sorted = [...pieces].sort(
    (a, b) => a.source.localeCompare(b.source) || a.x - b.x || a.top - b.top
  )
  const joined = []
  for (const piece of sorted) {
    const last = joined.at(-1)
    if (
      last &&
      last.source === piece.source &&
      sameX(last.x, piece.x) &&
      piece.top <= last.bottom + 0.5
    ) {
      last.bottom = Math.max(last.bottom, piece.bottom)
    } else {
      joined.push({...piece})
    }
  }
  return joined
}

// Gives each drawn link the `gaps` of its horizontal lines: the points where
// a vertical line crosses them. A vertical line that only ends at a
// horizontal one joins it. So does a line of the same source that passes
// through its bar where its pieces meet, like the stem and a branch straight
// below it.
function addCrossingGaps(links) {
  const horizontal = []
  const pieces = []
  // Where the vertical pieces of each source end
  const ends = new Map()
  const addEnd = (source, end) => {
    if (!ends.has(source)) {
      ends.set(source, [])
    }
    ends.get(source).push(end)
  }
  const isEnd = (source, end) =>
    (ends.get(source) ?? []).some(other => samePoint(other, end))
  for (const link of links) {
    link.gaps = []
    const source = link.source.key
    for (const line of linesOf(link)) {
      for (let i = 1; i < line.length; i += 1) {
        const [[x0, y0], [x1, y1]] = [line[i - 1], line[i]]
        if (sameX(y0, y1) && !sameX(x0, x1)) {
          horizontal.push({
            link,
            source,
            y: y0,
            left: Math.min(x0, x1),
            right: Math.max(x0, x1),
          })
        } else if (sameX(x0, x1) && !sameX(y0, y1)) {
          pieces.push({
            source,
            x: x0,
            top: Math.min(y0, y1),
            bottom: Math.max(y0, y1),
          })
          addEnd(source, [x0, y0])
          addEnd(source, [x1, y1])
        }
      }
    }
  }
  const vertical = joinVerticals(pieces)
  const inside = (value, low, high) => value > low + 0.5 && value < high - 0.5
  for (const {link, source, y, left, right} of horizontal) {
    for (const other of vertical) {
      const {x, top, bottom} = other
      if (
        inside(x, left, right) &&
        inside(y, top, bottom) &&
        !(other.source === source && isEnd(source, [x, y]))
      ) {
        link.gaps.push([x, y])
      }
    }
  }
}

// Draws layouts from `layoutRelationships`. Nodes are matched across layouts
// by their keys, which stay the same when the root person changes.
export class RelationshipChart extends ChartCanvas {
  constructor() {
    super()
    this._rootHandle = null
    this._shadowHandles = new Set()
  }

  get boxSize() {
    return {boxWidth, boxHeight}
  }

  get nodeClass() {
    return 'node'
  }

  // Besides the root person's card, the cards of the people with
  // `shadowHandles` get a shadow
  prepare(layout, {shadowHandles = []} = {}) {
    this._rootHandle = layout.root?.handle ?? null
    this._shadowHandles = new Set(shadowHandles)
    return {
      bounds: layout.bounds,
      rootHandle: this._rootHandle,
      candidates: layout.nodes
        .filter(node => this.isRootPerson(node))
        .map(node => ({key: node.key, position: place(node)})),
    }
  }

  nodeKey(node) {
    return node.key
  }

  linkKey(link) {
    return link.key
  }

  drawnLinks(layout) {
    return trunksAndBranches(layout.links)
  }

  enterNode(enter) {
    const node = enter.append('g').attr('class', d => `node ${d.kind}`)
    node
      .filter(d => d.kind === 'person')
      .append('g')
      .attr('class', 'person-card')
    node
      .filter(d => d.kind === 'family')
      .append('g')
      .attr('class', 'family-marker')
    return node
  }

  isPerson(node) {
    return node.kind === 'person'
  }

  isRootPerson(node) {
    return this.isPerson(node) && node.handle === this._rootHandle
  }

  hasShadow(node) {
    return (
      this.isRootPerson(node) ||
      (this.isPerson(node) && this._shadowHandles.has(node.handle))
    )
  }

  linkEnds({route}) {
    return [route[0], route.at(-1)]
  }

  get fadesLinks() {
    return true
  }

  // A link is drawn along its route, moved with its start, with gaps where
  // other lines cross it
  linkPath([start], link) {
    const {route} = link
    const [dx, dy] = [start[0] - route[0][0], start[1] - route[0][1]]
    const move = ([x, y]) => [x + dx, y + dy]
    const gaps = (link.gaps ?? []).map(move)
    return linesOf(link)
      .map(line => roundedPath(line.map(move), gaps))
      .join('')
  }

  styleLinks(links, palette) {
    this._links.attr('stroke', palette.link).attr('stroke-width', 1.5)
    links.attr('stroke-dasharray', link =>
      (link.kind === 'child' && link.relation !== 'Birth') || link.dashed
        ? '6 4'
        : null
    )
  }

  // Family markers are small, so they are redrawn on every update. The
  // marker of a family whose partners are not next to each other sits on a
  // bracket that joins the bottoms of their cards. Outside edit mode, the
  // marker opens the preview of its family, like the cards of people do.
  drawExtras(nodes, {palette, interactive, canEdit = false}) {
    const markers = nodes
      .filter(node => node.kind === 'family')
      .select('.family-marker')
    markers.selectChildren().remove()
    markers
      .filter(node => node.bracket)
      .append('path')
      .attr('class', 'bracket')
      .attr('fill', 'none')
      .attr('stroke', palette.link)
      .attr('stroke-width', 1.5)
      .attr('d', ({bracket: {left, right, top}}) =>
        [
          `M${left},${top}`,
          `V${markerPosition[1]}`,
          `H${right}`,
          `V${top}`,
        ].join('')
      )
    appendFamilyMarker(markers, {palette})
    if (interactive && !canEdit) {
      setFamilyInteraction(markers, {palette})
    }
  }
}
