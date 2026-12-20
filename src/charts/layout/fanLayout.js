import {hierarchy} from 'd3-hierarchy'
import {getTree} from '../util.js'

// Dimensions for laying out fan charts, in SVG units
export const fanLayoutDefaults = {
  arcRadius: 60, // width of the ring of one generation
}

// Returns the bounding rectangle of a list of rectangles
function unionBounds(...bounds) {
  return {
    minX: Math.min(...bounds.map(({minX}) => minX)),
    minY: Math.min(...bounds.map(({minY}) => minY)),
    maxX: Math.max(...bounds.map(({maxX}) => maxX)),
    maxY: Math.max(...bounds.map(({maxY}) => maxY)),
  }
}

// Returns the cartesian coordinates of a polar coordinate as a bounding box
function angleBounds(radius, theta) {
  const x1 = radius * Math.cos(theta)
  const y1 = radius * Math.sin(theta)
  return {minX: x1, minY: y1, maxX: x1, maxY: y1}
}

// Returns whether the tree data contains a real person
function isRealPerson(treeData) {
  return treeData != null && Object.keys(treeData.person).length > 0
}

// Returns the start and end angle of the arc with the path `key` from
// `getTree`, where the parents fill `ancestorSweep`. Each letter after the
// root halves the arc, and 'm' takes the second half.
function arcAngles(key, ancestorSweep) {
  if (key.length === 1) {
    return {x0: 0, x1: 2 * Math.PI}
  }
  const sweep = ancestorSweep / 2 ** (key.length - 1)
  const index = [...key.slice(1)].reduce(
    (sum, letter) => sum * 2 + (letter === 'm' ? 1 : 0),
    0
  )
  return {x0: index * sweep, x1: (index + 1) * sweep}
}

// Returns the inner radius of the ring of `generation`, where the rings from
// `radialFrom` on, whose names run along the radius, are twice as wide
const ringStart = (generation, radialFrom, arcRadius) =>
  (generation + Math.max(0, generation - radialFrom)) * arcRadius

// Returns the bounding box of the arcs of the people in the tree data from
// `getTree`, where the arcs of a generation are `radius` wide. Each arc is
// placed by the path `id` of its node.
function arcBounds(
  treeData,
  radius,
  geometry,
  currentBounds = {minX: -radius, minY: -radius, maxX: radius, maxY: radius}
) {
  if (!isRealPerson(treeData)) {
    return currentBounds
  }
  if (treeData?.children?.some(isRealPerson)) {
    return unionBounds(
      ...treeData.children.map(child =>
        arcBounds(child, radius, geometry, currentBounds)
      )
    )
  }
  // The layout's angles start at the left, the polar angles at the right
  const {sweep, rotation, radialFrom} = geometry
  const {x0, x1} = arcAngles(treeData.id, sweep)
  const minAngle = x0 - Math.PI - rotation
  const arcSweep = x1 - x0
  // The beginning, middle and end of the arc
  const anglesToCheck = [minAngle, minAngle + arcSweep / 2, minAngle + arcSweep]
  const outerRadius = ringStart(treeData.id.length, radialFrom, radius)
  return unionBounds(
    currentBounds,
    ...anglesToCheck.map(theta => angleBounds(outerRadius, theta))
  )
}

// The number of places for children in the 2-way fan chart
const childPlaces = 5

// The width of the tabs with a menu button beside a ring
export const tabWidth = 24

// Returns the nodes of the partner and the first five children of the family
// with `index`, or the last family, of the person with `handle`, in the
// sector of `span` radians around `centre`, from left to right. An unknown
// partner has `unknown` set and an empty profile. Returns `{nodes, partner,
// more, family}`, where `partner` is the node of the partner, and `more` the
// right edge of the ring of the children, for their menu, if not all of them
// fit, both otherwise null.
function familyNodes(graph, handle, arcRadius, {centre, span}, index) {
  const families = graph.partnerFamilies(handle)
  const family = families[Math.min(index, families.length - 1)]
  const children = family?.child_ref_list ?? []
  // The angles of the places from `p0` to `p1`, counted from the left
  const angles = (p0, p1) => ({
    x0: centre + span / 2 - (p1 / childPlaces) * span,
    x1: centre + span / 2 - (p0 / childPlaces) * span,
  })
  // The partner is generation 1, and the children's ring is twice as wide
  const ring = generation => ringStart(generation, 2, arcRadius)
  const nodes = []
  const add = (key, personHandle, generation, p0, p1) =>
    nodes.push({
      key,
      handle: personHandle,
      person: (personHandle && graph.person(personHandle)) || {},
      generation,
      ...angles(p0, p1),
      y0: ring(generation),
      y1: ring(generation + 1),
      side: '',
      descendant: true,
      radial: generation >= 2,
    })
  const partnerHandle =
    family?.father_handle === handle
      ? family.mother_handle
      : family?.father_handle
  if (family) {
    add('d0', partnerHandle || '', 1, 0, childPlaces)
    if (!partnerHandle) {
      // Drawn, with an empty profile
      Object.assign(nodes[0], {unknown: true, person: {profile: {}}})
    }
  }
  children.slice(0, childPlaces).forEach(({ref}, j) => {
    add(`d0c${j}`, ref, 2, j, j + 1)
  })
  const more =
    children.length > childPlaces
      ? {x0: angles(childPlaces, childPlaces).x0, y0: ring(2), y1: ring(3)}
      : null
  return {nodes, partner: family ? nodes[0] : null, more, family}
}

// Lays out the ancestors of the person with `handle` as rings around them,
// with `depth` generations including the root person, who is a disc at the
// origin. Each parent gets half of their child's arc, the father the first
// half. Unknown ancestors have no node, and their arcs stay empty. With
// `family`, the ancestors fill the top of `familyGeometry`, and the
// family with `familyIndex` of the root person follows below as nodes with
// `descendant` set, from `familyNodes`.
//
// Returns `{nodes, bounds, radius, sweep, rotation, partner, more, family}`,
// with the ancestors first, by generation. Each node has a unique `key`, the
// person's `handle` and `person`, which is empty if not fetched, the
// `generation`, the start and end angle `x0`, `x1` in radians clockwise from
// the left, the inner and outer radius `y0`, `y1`, the `side` 'father',
// 'mother' or '', and `radial` if the names run along the radius. `radius`
// is the outer radius of the last generation, `sweep` the angle of the
// ancestors, and `rotation` the angle by which the chart is turned
// counterclockwise when drawn. `partner`, `more` and `family` come from
// `familyNodes`, and are null without `family`.
export function layoutFan(
  graph,
  handle,
  {depth, family = false, familyIndex = 0, ...options}
) {
  const {arcRadius} = {...fanLayoutDefaults, ...options}
  const geometry = family
    ? familyGeometry()
    : {sweep: 2 * Math.PI, rotation: 0, radialFrom: Infinity}
  const {sweep, rotation, radialFrom} = geometry
  const ring = generation => ringStart(generation, radialFrom, arcRadius)
  const data = getTree(graph, handle, Math.max(depth, 1), false)
  const nodes = hierarchy(data)
    .descendants()
    .map(d => ({
      key: d.data.id,
      handle: d.data.person?.handle,
      person: d.data.person,
      generation: d.depth,
      ...arcAngles(d.data.id, sweep),
      y0: ring(d.depth),
      y1: ring(d.depth + 1),
      side: {f: 'father', m: 'mother'}[d.data.id.slice(-1)] ?? '',
      radial: d.depth >= radialFrom,
    }))
  const {
    nodes: descendants,
    partner,
    more,
    family: shownFamily,
  } = family
    ? familyNodes(graph, handle, arcRadius, geometry.family, familyIndex)
    : {nodes: [], partner: null, more: null, family: null}
  const {minX, minY, maxX, maxY} = arcBounds(data, arcRadius, geometry)
  // The sector of the partner and children reaches down to the outer edge
  // of its outer ring, and sideways as far as its edges
  const lower = Math.max(0, ...descendants.map(node => node.y1))
  const side = lower * Math.sin(geometry.family?.span / 2 || 0)
  return {
    nodes: [...nodes, ...descendants],
    sweep,
    rotation,
    partner,
    more,
    family: shownFamily ?? null,
    bounds: {
      xMin: Math.min(minX, -side),
      // With room for the menu tabs on the right of the family, which reach
      // tabWidth + 2 beyond its edge
      xMax: Math.max(maxX, side + (family ? tabWidth + 6 : 0)),
      yMin: minY,
      yMax: Math.max(maxY, lower),
    },
    radius: ring(Math.max(depth, 1)),
  }
}

// The geometry of the 2-way fan chart. The ancestors fill 216 degrees, from
// 18 degrees below the left to 18 degrees below the right, and the partner
// and children the 100 degrees at the bottom. The names of the generation with
// eight ancestors and later ones run along the radius.
function familyGeometry() {
  const sweep = 1.2 * Math.PI
  const rotation = (sweep - Math.PI) / 2
  return {
    sweep,
    rotation,
    // The bottom is at 3π/2 before the chart is turned
    family: {centre: 1.5 * Math.PI + rotation, span: (100 / 180) * Math.PI},
    radialFrom: 3,
  }
}

// The frame of two layouts that share their coordinates
const sameFrame = {scale: 1, offset: 0, shift: 0}

// Returns how the arcs of the fan layout `previous` relate to those of
// `layout`. `key(k)` is the key in `layout` of the arc with key `k` in
// `previous`, or undefined if `layout` has no such arc. `frame` maps the arcs
// of `previous` to their place in `layout`: an angle x becomes
// x * scale + offset, and a radius y becomes y + shift. `kind` is 'sameRoot'
// for layouts of the same root person, 'lineage' when the root person of one
// layout is an ancestor of the other, and 'unrelated' otherwise.
//
// When the root person of one layout is an ancestor of the root person of
// the other, the ancestor's arc in one layout fills the angle `sweep` of the
// other, and `lineageArc` of the relation is that arc: the `key` of the arc
// of the `ancestor` in the layout of the `descendant`, where both are
// handles. An ancestor with several arcs is related by the arc
// `lineageArc` of the options if it is about the same two people, and
// otherwise by their arc nearest to the centre. Layouts of different people
// that are not related this way have no arcs in common.
export function relateFanLayouts(previous, layout, {lineageArc} = {}) {
  const unrelated = {
    key: () => undefined,
    frame: sameFrame,
    kind: 'unrelated',
  }
  if (!previous) {
    return unrelated
  }
  const [before] = previous.nodes
  const [after] = layout.nodes
  if (before.handle === after.handle) {
    return {key: key => key, frame: sameFrame, kind: 'sameRoot'}
  }
  // Returns the arc of `ancestor` in the layout of `descendant` with `nodes`.
  // The nodes of the ancestors are ordered by generation, so the first arc of
  // an ancestor is the one nearest to the centre.
  const arcOf = (nodes, descendant, ancestor) => {
    if (!ancestor) {
      return undefined
    }
    const preferredKey =
      lineageArc?.descendant === descendant && lineageArc?.ancestor === ancestor
        ? lineageArc.key
        : undefined
    const ancestors = nodes.filter(node => !node.descendant)
    return (
      ancestors.find(
        node => node.key === preferredKey && node.handle === ancestor
      ) ??
      ancestors.find(node => node.generation > 0 && node.handle === ancestor)
    )
  }
  const ancestor = arcOf(previous.nodes, before.handle, after.handle)
  if (ancestor) {
    const scale = layout.sweep / (ancestor.x1 - ancestor.x0)
    return {
      key: key =>
        key.startsWith(ancestor.key)
          ? `p${key.slice(ancestor.key.length)}`
          : undefined,
      frame: {scale, offset: -ancestor.x0 * scale, shift: -ancestor.y0},
      kind: 'lineage',
      lineageArc: {
        descendant: before.handle,
        ancestor: after.handle,
        key: ancestor.key,
      },
    }
  }
  const previousRoot = arcOf(layout.nodes, after.handle, before.handle)
  if (previousRoot) {
    return {
      key: key => `${previousRoot.key}${key.slice(1)}`,
      frame: {
        scale: (previousRoot.x1 - previousRoot.x0) / previous.sweep,
        offset: previousRoot.x0,
        shift: previousRoot.y0,
      },
      kind: 'lineage',
      lineageArc: {
        descendant: after.handle,
        ancestor: before.handle,
        key: previousRoot.key,
      },
    }
  }
  return unrelated
}

// Returns the angles and radii of `arc` moved by `frame` from
// `relateFanLayouts`
export function placeArc({x0, x1, y0, y1}, {scale, offset, shift}) {
  return {
    x0: x0 * scale + offset,
    x1: x1 * scale + offset,
    y0: y0 + shift,
    y1: y1 + shift,
  }
}

// Returns the frame that moves arcs back where `frame` moved them from
export function invertFrame({scale, offset, shift}) {
  return {scale: 1 / scale, offset: -offset / scale, shift: -shift}
}
