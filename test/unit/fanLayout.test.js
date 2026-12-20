import {describe, it, expect} from 'vitest'
import {FamilyGraph} from '../../src/charts/model/FamilyGraph.js'
import {
  invertFrame,
  layoutFan,
  placeArc,
  relateFanLayouts,
} from '../../src/charts/layout/fanLayout.js'

const family = (handle, father, mother, children) => ({
  handle,
  father_handle: father,
  mother_handle: mother,
  child_ref_list: children.map(ref => ({ref, frel: 'Birth', mrel: 'Birth'})),
})

const person = (handle, {parentFamily = {}, families = []} = {}) => ({
  handle,
  gramps_id: `I_${handle}`,
  profile: {gramps_id: `I_${handle}`, sex: 'U'},
  extended: {primary_parent_family: parentFamily, families},
})

// R has parents F and M, and F has a father FF. M's parents are not known.
const fR = family('fR', 'F', 'M', ['R'])
const fF = family('fF', 'FF', '', ['F'])
const graph = new FamilyGraph([
  person('R', {parentFamily: fR}),
  person('F', {parentFamily: fF, families: [fR]}),
  person('M', {families: [fR]}),
  person('FF', {families: [fF]}),
])

describe('layoutFan', () => {
  const layout = layoutFan(graph, 'R', {depth: 3})
  const node = key => layout.nodes.find(n => n.key === key)

  it('has a node for every known person, ordered by generation', () => {
    expect(
      layout.nodes.map(({key, handle, generation, side}) => ({
        key,
        handle,
        generation,
        side,
      }))
    ).toEqual([
      {key: 'p', handle: 'R', generation: 0, side: ''},
      {key: 'pf', handle: 'F', generation: 1, side: 'father'},
      {key: 'pm', handle: 'M', generation: 1, side: 'mother'},
      {key: 'pff', handle: 'FF', generation: 2, side: 'father'},
    ])
  })

  it('places the root person in a disc and each generation in a ring', () => {
    expect(node('p')).toMatchObject({x0: 0, x1: 2 * Math.PI, y0: 0, y1: 60})
    expect(node('pf')).toMatchObject({x0: 0, x1: Math.PI, y0: 60, y1: 120})
    expect(node('pm')).toMatchObject({x0: Math.PI, x1: 2 * Math.PI})
    expect(node('pff')).toMatchObject({x0: 0, x1: Math.PI / 2, y0: 120})
    expect(layout.radius).toBe(180)
  })

  it('keeps the arcs of a known ancestor whose sibling is not known', () => {
    // M is known, her father MF is not, and her mother MM is
    const fM = family('fM', '', 'MM', ['M'])
    const sparse = new FamilyGraph([
      person('R', {parentFamily: fR}),
      person('F', {families: [fR]}),
      person('M', {parentFamily: fM, families: [fR]}),
      person('MM', {families: [fM]}),
    ])
    const pmm = layoutFan(sparse, 'R', {depth: 3}).nodes.find(
      n => n.key === 'pmm'
    )
    expect(pmm).toMatchObject({
      handle: 'MM',
      x0: (3 * Math.PI) / 2,
      x1: 2 * Math.PI,
      y0: 120,
      y1: 180,
    })
  })

  it('does not grow with the depth beyond the known ancestors', () => {
    const alone = layoutFan(graph, 'FF', {depth: 19})
    expect(alone.nodes).toHaveLength(1)
    expect(alone.nodes[0]).toMatchObject({y0: 0, y1: 60})
    expect(alone.radius).toBe(19 * 60)
  })

  it('bounds the root disc and the arcs of known people', () => {
    // FF's arc in the upper left reaches the outer radius 180, while the
    // lower half only has the parents' ring of radius 120
    const {xMin, xMax, yMin, yMax} = layout.bounds
    expect(xMin).toBeCloseTo(-180)
    expect(yMin).toBeCloseTo(-180)
    expect(xMax).toBeCloseTo(120)
    expect(yMax).toBeCloseTo(120)
  })

  it("bounds the mother's arc when the father is not known", () => {
    const fRM = family('fRM', '', 'M', ['R'])
    const motherOnly = new FamilyGraph([
      person('R', {parentFamily: fRM}),
      person('M', {families: [fRM]}),
    ])
    const {xMin, xMax, yMin, yMax} = layoutFan(motherOnly, 'R', {
      depth: 3,
    }).bounds
    // The mother's arc is the lower half of the ring of radius 120
    expect(xMin).toBeCloseTo(-120)
    expect(xMax).toBeCloseTo(120)
    expect(yMin).toBeCloseTo(-60)
    expect(yMax).toBeCloseTo(120)
  })

  it('bounds a person without known parents by their disc', () => {
    const alone = layoutFan(graph, 'FF', {depth: 4})
    expect(alone.bounds).toEqual({xMin: -60, xMax: 60, yMin: -60, yMax: 60})
  })
})

describe('relateFanLayouts', () => {
  const ofR = layoutFan(graph, 'R', {depth: 3})
  const ofF = layoutFan(graph, 'F', {depth: 3})
  const node = (layout, key) => layout.nodes.find(n => n.key === key)
  const geometry = ({x0, x1, y0, y1}) => ({x0, x1, y0, y1})
  const expectArc = (arc, expected) =>
    Object.entries(geometry(expected)).forEach(([name, value]) =>
      expect(arc[name]).toBeCloseTo(value)
    )

  it('relates nothing without a previous layout', () => {
    const relation = relateFanLayouts(undefined, ofR)
    expect(relation.key('p')).toBeUndefined()
    expect(relation.kind).toBe('unrelated')
  })

  it('keeps keys and places for the same root person', () => {
    const relation = relateFanLayouts(ofR, layoutFan(graph, 'R', {depth: 4}))
    expect(relation.key('pfm')).toBe('pfm')
    expect(relation.kind).toBe('sameRoot')
    expectArc(placeArc(node(ofR, 'pm'), relation.frame), node(ofR, 'pm'))
  })

  it("widens the father's arc to the circle when he becomes the root person", () => {
    const relation = relateFanLayouts(ofR, ofF)
    expect(relation.kind).toBe('lineage')
    expect(['p', 'pf', 'pff', 'pm', 'pfm'].map(relation.key)).toEqual([
      undefined,
      'p',
      'pf',
      undefined,
      'pm',
    ])
    for (const key of ['pf', 'pff']) {
      expectArc(
        placeArc(node(ofR, key), relation.frame),
        node(ofF, relation.key(key))
      )
    }
  })

  it('narrows the circle to the arc of the child when going back', () => {
    const relation = relateFanLayouts(ofF, ofR)
    expect(relation.kind).toBe('lineage')
    expect(['p', 'pf', 'pmm'].map(relation.key)).toEqual(['pf', 'pff', 'pfmm'])
    for (const key of ['p', 'pf']) {
      expectArc(
        placeArc(node(ofF, key), relation.frame),
        node(ofR, relation.key(key))
      )
    }
  })

  it("widens a grandparent's arc to the circle, and narrows it back", () => {
    const ofFF = layoutFan(graph, 'FF', {depth: 3})
    const relation = relateFanLayouts(ofR, ofFF)
    expect(['pf', 'pff', 'pffm'].map(relation.key)).toEqual([
      undefined,
      'p',
      'pm',
    ])
    expectArc(placeArc(node(ofR, 'pff'), relation.frame), node(ofFF, 'p'))
    const back = relateFanLayouts(ofFF, ofR)
    expect(back.key('pm')).toBe('pffm')
    expectArc(placeArc(node(ofFF, 'p'), back.frame), node(ofR, 'pff'))
  })

  describe('an ancestor with several arcs', () => {
    // G is the father of both of R's parents
    const fF = family('fF', 'G', '', ['F'])
    const fM = family('fM', 'G', '', ['M'])
    const collapsed = new FamilyGraph([
      person('R', {parentFamily: fR}),
      person('F', {parentFamily: fF, families: [fR]}),
      person('M', {parentFamily: fM, families: [fR]}),
      person('G', {families: [fF, fM]}),
    ])
    const ofCollapsedR = layoutFan(collapsed, 'R', {depth: 3})
    const ofG = layoutFan(collapsed, 'G', {depth: 3})
    const viaMother = {descendant: 'R', ancestor: 'G', key: 'pmf'}

    it('is related by their arc nearest to the centre', () => {
      const relation = relateFanLayouts(ofCollapsedR, ofG)
      expect(relation.key('pff')).toBe('p')
      expect(relation.lineageArc).toEqual({
        descendant: 'R',
        ancestor: 'G',
        key: 'pff',
      })
    })

    it('is related by the lineage arc of the same two people', () => {
      const relation = relateFanLayouts(ofCollapsedR, ofG, {
        lineageArc: viaMother,
      })
      expect(relation.key('pmf')).toBe('p')
      expect(relation.key('pff')).toBeUndefined()
      expect(relation.lineageArc).toEqual(viaMother)
      const back = relateFanLayouts(ofG, ofCollapsedR, {lineageArc: viaMother})
      expect(back.key('p')).toBe('pmf')
      expect(back.lineageArc).toEqual(viaMother)
    })

    it('ignores a lineage arc of other people', () => {
      const relation = relateFanLayouts(ofCollapsedR, ofG, {
        lineageArc: {...viaMother, descendant: 'F'},
      })
      expect(relation.key('pff')).toBe('p')
    })
  })

  it('relates nothing for unrelated root people', () => {
    const relation = relateFanLayouts(ofF, layoutFan(graph, 'M', {depth: 3}))
    expect(relation.key('p')).toBeUndefined()
    expect(relation.kind).toBe('unrelated')
  })

  it('inverts frames', () => {
    const {frame} = relateFanLayouts(ofR, ofF)
    const arc = node(ofR, 'pff')
    expectArc(placeArc(placeArc(arc, frame), invertFrame(frame)), arc)
  })
})

describe('layoutFan with the family', () => {
  // R has the partner P with the children C1 and C2, and a second family
  // with the child C3
  const fRP = family('fRP', 'R', 'P', ['C1', 'C2'])
  const fR3 = family('fR3', 'R', '', ['C3'])
  const withFamily = new FamilyGraph([
    person('R', {parentFamily: fR, families: [fRP, fR3]}),
    person('F', {parentFamily: fF, families: [fR]}),
    person('M', {families: [fR]}),
    person('FF', {families: [fF]}),
    person('P', {families: [fRP]}),
    person('C1', {parentFamily: fRP}),
    person('C2', {parentFamily: fRP}),
    person('C3', {parentFamily: fR3}),
  ])
  const layout = layoutFan(withFamily, 'R', {depth: 3, family: true})
  const node = key => layout.nodes.find(n => n.key === key)
  const expectArc = (arc, expected) =>
    Object.entries(expected).forEach(([name, value]) =>
      expect(arc[name]).toBeCloseTo(value)
    )

  // The ancestors fill 216 degrees, turned to be even around the top
  const sweep = 1.2 * Math.PI

  it('puts the ancestors in the upper part, the father on the left', () => {
    expect(layout.sweep).toBeCloseTo(sweep)
    expect(layout.rotation).toBeCloseTo(0.1 * Math.PI)
    expect(node('p')).toMatchObject({x0: 0, x1: 2 * Math.PI, y0: 0, y1: 60})
    expectArc(node('pf'), {x0: 0, x1: sweep / 2, y0: 60, y1: 120})
    expectArc(node('pm'), {x0: sweep / 2, x1: sweep})
    expectArc(node('pff'), {x0: 0, x1: sweep / 4, y0: 120, y1: 180})
  })

  it('widens the rings from the generation with eight ancestors', () => {
    const radius = depth =>
      layoutFan(withFamily, 'R', {depth, family: true}).radius
    expect([3, 4, 5].map(radius)).toEqual([180, 300, 420])
  })

  it('puts the first family below the ancestors, from left to right', () => {
    expect(
      layout.nodes
        .filter(n => n.descendant)
        .map(({key, handle, generation, side}) => ({
          key,
          handle,
          generation,
          side,
        }))
    ).toEqual([
      {key: 'd0', handle: 'P', generation: 1, side: ''},
      {key: 'd0c0', handle: 'C1', generation: 2, side: ''},
      {key: 'd0c1', handle: 'C2', generation: 2, side: ''},
    ])
    expect(layout.partner).toBe(node('d0'))
    // The children fill five places of 20 degrees around the bottom, from
    // the left, and the partner spans all of them
    const place = Math.PI / 9
    const left = 1.6 * Math.PI + 2.5 * place
    expectArc(node('d0'), {x0: left - 5 * place, x1: left, y0: 60, y1: 120})
    // The ring of the children is twice as wide, with radial names
    expectArc(node('d0c0'), {
      x0: left - place,
      x1: left,
      y0: 120,
      y1: 240,
    })
    expect(node('d0c0').radial).toBe(true)
    expect(node('d0').radial).toBe(false)
    expectArc(node('d0c1'), {x0: left - 2 * place, x1: left - place})
    expect(layout.more).toBeNull()
  })

  it('shows five children and the edge for a menu when more do not fit', () => {
    const many = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6']
    const fRQ = family('fRQ', 'R', 'Q', many)
    const big = new FamilyGraph([
      person('R', {families: [fRQ]}),
      person('Q', {families: [fRQ]}),
      ...many.map(handle => person(handle, {parentFamily: fRQ})),
    ])
    const ofR = layoutFan(big, 'R', {depth: 1, family: true})
    const place = Math.PI / 9
    const left = 1.6 * Math.PI + 2.5 * place
    expect(
      ofR.nodes.filter(n => n.generation === 2).map(n => n.handle)
    ).toEqual(['C1', 'C2', 'C3', 'C4', 'C5'])
    expectArc(ofR.more, {x0: left - 5 * place, y0: 120, y1: 240})
  })

  it('gives an unknown partner a node with an empty profile', () => {
    const fR0 = family('fR0', 'R', '', ['C1'])
    const ofR = layoutFan(
      new FamilyGraph([
        person('R', {families: [fR0]}),
        person('C1', {parentFamily: fR0}),
      ]),
      'R',
      {depth: 1, family: true}
    )
    expect(
      ofR.nodes
        .filter(n => n.descendant)
        .map(({key, handle, unknown}) => ({key, handle, unknown}))
    ).toEqual([
      {key: 'd0', handle: '', unknown: true},
      {key: 'd0c0', handle: 'C1', unknown: undefined},
    ])
    expect(ofR.nodes.find(n => n.key === 'd0').person).toEqual({profile: {}})
  })

  it('shows another family by its index', () => {
    const second = layoutFan(withFamily, 'R', {
      depth: 3,
      family: true,
      familyIndex: 1,
    })
    expect(
      second.nodes.filter(n => n.descendant).map(n => [n.key, n.handle])
    ).toEqual([
      ['d0', ''],
      ['d0c0', 'C3'],
    ])
    expect(second.family).toBe(fR3)
    expect(layout.family).toBe(fRP)
  })

  it('has no family nodes for a person without a family', () => {
    const alone = new FamilyGraph([person('R', {})])
    const ofR = layoutFan(alone, 'R', {depth: 1, family: true})
    expect(ofR.nodes.filter(n => n.descendant)).toEqual([])
    expect(ofR.more).toBeNull()
  })

  it('bounds the rings of the children', () => {
    expect(layout.bounds.yMax).toBeCloseTo(240)
  })

  it('has no family nodes without the option', () => {
    const full = layoutFan(withFamily, 'R', {depth: 3})
    expect(full.sweep).toBe(2 * Math.PI)
    expect(full.nodes.some(n => n.descendant)).toBe(false)
  })

  it('relates ancestors but not the family to the next root person', () => {
    const ofF = layoutFan(withFamily, 'F', {depth: 3, family: true})
    const relation = relateFanLayouts(layout, ofF)
    expect(['pf', 'd0', 'd0c0'].map(relation.key)).toEqual([
      'p',
      undefined,
      undefined,
    ])
    // The arc of F widens to the angle of the ancestors
    expectArc(placeArc(node('pf'), relation.frame), {x0: 0, x1: sweep})
  })

  it('does not take a child for an ancestor', () => {
    const ofC1 = layoutFan(withFamily, 'C1', {depth: 3, family: true})
    // The chart of R remembers the clicked arc of the child C1. That arc is
    // not one of R's ancestors, so R is found as C1's father instead.
    const relation = relateFanLayouts(layout, ofC1, {
      lineageArc: {descendant: 'R', ancestor: 'C1', key: 'd0c0'},
    })
    expect(relation.kind).toBe('lineage')
    expect(relation.lineageArc).toMatchObject({descendant: 'C1', key: 'pf'})
  })
})
