import {describe, it, expect, vi} from 'vitest'
import {select} from 'd3-selection'
import {zoomIdentity, zoomTransform} from 'd3-zoom'
import {FanChart} from '../../src/charts/FanChart.js'
import {FamilyGraph} from '../../src/charts/model/FamilyGraph.js'
import {layoutFan} from '../../src/charts/layout/fanLayout.js'
import {chartPalette, exportPalette} from '../../src/charts/palette.js'
import {chartNameDisplayFormat} from '../../src/util.js'

const family = (handle, father, mother, children) => ({
  handle,
  father_handle: father,
  mother_handle: mother,
  child_ref_list: children.map(ref => ({ref, frel: 'Birth', mrel: 'Birth'})),
})

const person = (handle, surname, {parentFamily = {}, families = []} = {}) => ({
  handle,
  gramps_id: `I_${handle}`,
  event_ref_list: [{}, {}],
  primary_name: {surname_list: [{prefix: '', surname}]},
  profile: {
    gramps_id: `I_${handle}`,
    name_given: `Given${handle}`,
    name_surname: surname,
    sex: 'U',
  },
  extended: {primary_parent_family: parentFamily, families},
})

// R has parents F and M, whose parents are not known
const fR = family('fR', 'F', 'M', ['R'])
const graph = new FamilyGraph([
  person('R', 'Smith', {parentFamily: fR}),
  person('F', 'Smith', {families: [fR]}),
  person('M', 'Jones', {families: [fR]}),
])
const layout = layoutFan(graph, 'R', {depth: 3})
const size = {bboxWidth: 800, bboxHeight: 600}

const drawn = (options = {}) => {
  const chart = new FanChart()
  chart.update(layout, {...size, ...options})
  return chart
}

const cells = chart => [...chart.node.querySelectorAll('.fan-cell')]
const texts = chart =>
  [...chart.node.querySelectorAll('#chart-content text')].map(
    text => text.textContent
  )

describe('FanChart', () => {
  it('draws an arc for each known person', () => {
    const chart = drawn()
    expect(cells(chart).map(cell => cell.__data__.key)).toEqual([
      'p',
      'pf',
      'pm',
    ])
    expect(chart.node.querySelector('path#pf')).not.toBeNull()
  })

  it('marks the side of each ancestor with a stripe', () => {
    const stripe = key =>
      cells(drawn())
        .find(cell => cell.__data__.key === key)
        .querySelectorAll('path')[1]
        .getAttribute('fill')
    expect(stripe('pf')).toBe(chartPalette.sex.M)
    expect(stripe('pm')).toBe(chartPalette.sex.F)
  })

  it('writes names in the name display format', () => {
    expect(texts(drawn()).slice(0, 2)).toEqual(['Smith', 'GivenR'])
    expect(
      texts(
        drawn({nameDisplayFormat: chartNameDisplayFormat.givenThenSurname})
      ).slice(0, 2)
    ).toEqual(['GivenR', 'Smith'])
  })

  it('centres the chart in the view', () => {
    // The bounds are a square of 2 × 120 around the root person
    expect(drawn().node.getAttribute('viewBox')).toBe('-400,-300,800,600')
  })

  it('draws the legend of a colour mode in the top left corner', () => {
    const chart = drawn({color: 'surname'})
    const legend = chart.node.querySelector('#legend')
    expect(legend.getAttribute('transform')).toBe('translate(-340, -148)')
    expect(
      [...legend.querySelectorAll('text')].map(text => text.textContent)
    ).toEqual(['Smith', 'Jones'])
    expect(legend.querySelector('text').getAttribute('fill')).toBe(
      chartPalette.legendText
    )
    expect(drawn().node.querySelector('#legend').childElementCount).toBe(0)
  })

  it('orders categories by their share of the chart', () => {
    // Brown has three arcs in the outermost generation, which together are
    // smaller than the one arc of Jones
    const families = {
      fR: family('fR', 'F', 'M', ['R']),
      fF: family('fF', 'FF', 'FM', ['F']),
      fFF: family('fFF', 'FFF', 'FFM', ['FF']),
      fFM: family('fFM', 'FMF', '', ['FM']),
    }
    const shares = new FamilyGraph([
      person('R', 'Smith', {parentFamily: families.fR}),
      person('F', 'Smith', {
        parentFamily: families.fF,
        families: [families.fR],
      }),
      person('M', 'Jones', {families: [families.fR]}),
      person('FF', 'Smith', {
        parentFamily: families.fFF,
        families: [families.fF],
      }),
      person('FM', 'White', {
        parentFamily: families.fFM,
        families: [families.fF],
      }),
      person('FFF', 'Brown', {families: [families.fFF]}),
      person('FFM', 'Brown', {families: [families.fFF]}),
      person('FMF', 'Brown', {families: [families.fFM]}),
    ])
    const chart = new FanChart()
    chart.update(layoutFan(shares, 'R', {depth: 4}), {
      ...size,
      color: 'surname',
    })
    expect(
      [...chart.node.querySelectorAll('#legend text')].map(
        text => text.textContent
      )
    ).toEqual(['Smith', 'Jones', 'Brown', 'White'])
  })

  it('colours by birth surname, else by primary surname', () => {
    const married = {
      ...person('M', 'Ganster', {families: [fR]}),
      primary_name: {
        type: 'Married Name',
        surname_list: [{prefix: '', surname: 'Ganster'}],
      },
      alternate_names: [
        {type: 'Also Known As', surname_list: [{prefix: '', surname: 'Huber'}]},
        {type: 'Birth Name', surname_list: [{prefix: 'von', surname: 'Berg'}]},
      ],
    }
    const chart = new FanChart()
    chart.update(
      layoutFan(
        new FamilyGraph([
          person('R', 'Ganster', {parentFamily: fR}),
          person('F', 'Ganster', {families: [fR]}),
          married,
        ]),
        'R',
        {depth: 3}
      ),
      {...size, color: 'surname'}
    )
    expect(
      [...chart.node.querySelectorAll('#legend text')].map(t => t.textContent)
    ).toEqual(['Ganster', 'von Berg'])
  })

  it('takes colours from the palette', () => {
    const chart = drawn({color: 'nEvents', palette: exportPalette})
    expect(chart.node.outerHTML).not.toContain('var(')
  })

  it('selects a person when their arc is clicked', () => {
    const chart = drawn()
    const listener = vi.fn()
    chart.node.addEventListener('pedigree:person-selected', listener)
    cells(chart)[1].dispatchEvent(new MouseEvent('click'))
    expect(listener.mock.calls[0][0].detail).toEqual({grampsId: 'I_F'})
  })

  it('has no click handling or cursor without interactive', () => {
    const chart = drawn({interactive: false})
    const listener = vi.fn()
    chart.node.addEventListener('pedigree:person-selected', listener)
    cells(chart)[1].dispatchEvent(new MouseEvent('click'))
    expect(listener).not.toHaveBeenCalled()
    expect(chart.node.outerHTML).not.toContain('cursor')
  })

  it('draws a menu button on the disc of the root person', () => {
    const button = chart => chart.node.querySelector('#triangle-children')
    expect(button(drawn())).toBeNull()
    expect(button(drawn({childrenButton: true, interactive: false}))).toBeNull()
    const chart = drawn({childrenButton: true, childrenLabel: 'Children'})
    expect(button(chart).getAttribute('aria-label')).toBe('Children')
    // Inside the disc, below the names
    const [x, y] = button(chart)
      .getAttribute('transform')
      .match(/-?[\d.]+/g)
      .map(Number)
    expect(x).toBe(0)
    expect(y).toBeGreaterThan(0)
    expect(y).toBeLessThan(layout.nodes[0].y1)
    const listener = vi.fn()
    chart.node.addEventListener('pedigree:show-children', listener)
    button(chart).dispatchEvent(new MouseEvent('click'))
    expect(listener).toHaveBeenCalledOnce()
  })

  it('hides the menu button while the arcs move to a new root person', async () => {
    const chart = drawn({childrenButton: true})
    const hidden = () =>
      chart.node
        .querySelector('#triangle-children')
        .parentNode.getAttribute('display') === 'none'
    expect(hidden()).toBe(false)
    chart.update(layoutFan(graph, 'F', {depth: 3}), {
      ...size,
      childrenButton: true,
      duration: 20,
    })
    expect(chart.node.querySelectorAll('#triangle-children')).toHaveLength(1)
    expect(cells(chart)).toHaveLength(1)
    expect(hidden()).toBe(true)
    await vi.waitFor(() => expect(hidden()).toBe(false))
  })

  it('draws into the same SVG on every update', () => {
    const chart = drawn()
    const {node} = chart
    chart.update(layout, {...size, color: 'surname'})
    expect(chart.node).toBe(node)
    expect(cells(chart)).toHaveLength(3)
  })

  it("widens the father's arc to the circle when he becomes the root person", async () => {
    const chart = drawn()
    const father = cells(chart)[1]
    const arcPath = () => father.querySelector('.fan-arc').getAttribute('d')
    const before = arcPath()
    const [mother] = cells(chart).slice(2)
    chart.update(layoutFan(graph, 'F', {depth: 3}), {...size, duration: 20})
    // The arcs start where they were, and names wait until they stop
    expect(cells(chart)).toEqual([father])
    expect(father.__data__.key).toBe('p')
    expect(arcPath()).toBe(before)
    expect(texts(chart)).toEqual([])
    expect(mother.classList.contains('fan-cell')).toBe(false)
    expect(mother.querySelector('[id]')).toBeNull()
    await vi.waitFor(() => expect(mother.parentNode).toBeNull())
    await vi.waitFor(() => expect(texts(chart)).toEqual(['Smith', 'GivenF']))
    const disc = new FanChart()
    disc.update(layoutFan(graph, 'F', {depth: 3}), size)
    expect(arcPath()).toBe(
      disc.node.querySelector('.fan-arc').getAttribute('d')
    )
  })

  it('narrows the circle to the arc of the child when going back', () => {
    const chart = new FanChart()
    chart.update(layoutFan(graph, 'F', {depth: 3}), size)
    const [father] = cells(chart)
    chart.update(layout, size)
    expect(father.__data__.key).toBe('pf')
    expect(father.querySelector('.fan-arc').getAttribute('d')).toBe(
      drawn().node.querySelector('path#pf').getAttribute('d')
    )
  })

  it('joins the movement with a layout that arrives while the arcs move', async () => {
    // F's father FF is only known once more data arrives
    const fF = family('fF', 'FF', '', ['F'])
    const more = new FamilyGraph([
      person('R', 'Smith', {parentFamily: fR}),
      person('F', 'Smith', {parentFamily: fF, families: [fR]}),
      person('M', 'Jones', {families: [fR]}),
      person('FF', 'Smith', {families: [fF]}),
    ])
    const chart = drawn()
    chart.update(layoutFan(graph, 'F', {depth: 3}), {...size, duration: 40})
    chart.update(layoutFan(more, 'F', {depth: 3}), {...size, duration: 40})
    // FF's arc starts where it would have been in R's chart
    const arcPath = key =>
      cells(chart)
        .find(cell => cell.__data__.key === key)
        .querySelector('.fan-arc')
        .getAttribute('d')
    const ofR = new FanChart()
    ofR.update(layoutFan(more, 'R', {depth: 3}), size)
    expect(arcPath('pf')).toBe(
      ofR.node.querySelector('path#pff').getAttribute('d')
    )
    expect(texts(chart)).toEqual([])
    await vi.waitFor(() =>
      expect(texts(chart)).toEqual(['Smith', 'GivenF', 'Smith', 'GivenFF'])
    )
  })

  it('moves leaving arcs on from where they are when the next movement starts', async () => {
    const chart = drawn()
    const mother = cells(chart)[2]
    // The first point of the arc of M
    const point = () =>
      mother
        .querySelector('.fan-arc')
        .getAttribute('d')
        .match(/-?[\d.]+/g)
        .slice(0, 2)
        .map(Number)
    const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
    const start = point()
    chart.update(layoutFan(graph, 'F', {depth: 3}), {...size, duration: 200})
    await new Promise(resolve => setTimeout(resolve, 100))
    const halfway = point()
    chart.update(layout, {...size, duration: 1000})
    await vi.waitFor(() => expect(point()).not.toEqual(halfway))
    expect(distance(point(), halfway)).toBeLessThan(
      distance(start, halfway) / 2
    )
    chart.clear()
  })

  it('keeps the origin in place when the root person moves to a parent', () => {
    const chart = drawn()
    select(chart.node).call(
      chart.viewport._zoom.transform,
      zoomIdentity.translate(50, 30)
    )
    chart.update(layoutFan(graph, 'F', {depth: 3}), size)
    const {x, y} = zoomTransform(chart.node)
    const [startX, startY] = chart.viewport.viewStart
    // The origin was shown 50, 30 from the centre of the view
    expect([x - startX - 400, y - startY - 300]).toEqual([50, 30])
  })

  it('blends arc colours, and changes CSS variables at the start', async () => {
    const chart = drawn()
    const father = cells(chart)[1].querySelector('.fan-arc')
    const before = father.getAttribute('d')
    chart.update(layoutFan(graph, 'F', {depth: 3}), {...size, duration: 1000})
    await vi.waitFor(() => expect(father.getAttribute('d')).not.toBe(before))
    expect(father.getAttribute('fill')).toBe(chartPalette.fanRoot)
    chart.clear()
  })

  it('goes back into the arc the chart zoomed from', () => {
    // G is the father of both of R's parents
    const fF = family('fF', 'G', '', ['F'])
    const fM = family('fM', 'G', '', ['M'])
    const collapsed = new FamilyGraph([
      person('R', 'Smith', {parentFamily: fR}),
      person('F', 'Smith', {parentFamily: fF, families: [fR]}),
      person('M', 'Jones', {parentFamily: fM, families: [fR]}),
      person('G', 'Smith', {families: [fF, fM]}),
    ])
    const chart = new FanChart()
    chart.update(layoutFan(collapsed, 'R', {depth: 3}), size)
    const viaMother = cells(chart).find(cell => cell.__data__.key === 'pmf')
    viaMother.dispatchEvent(new MouseEvent('click'))
    chart.update(layoutFan(collapsed, 'G', {depth: 3}), size)
    expect(viaMother.__data__.key).toBe('p')
    chart.update(layoutFan(collapsed, 'R', {depth: 3}), size)
    expect(viaMother.__data__.key).toBe('pmf')
  })

  it('does not relate the next layout to a cleared one', () => {
    const chart = drawn()
    chart.clear()
    chart.update(layoutFan(graph, 'F', {depth: 3}), {...size, duration: 1000})
    // Without a movement, names are drawn at once
    expect(texts(chart)).toEqual(['Smith', 'GivenF'])
    chart.clear()
  })

  it('removes the chart and legend on clear', () => {
    const chart = drawn({color: 'surname'})
    chart.clear()
    expect(cells(chart)).toHaveLength(0)
    expect(chart.node.querySelector('#legend').childElementCount).toBe(0)
  })
})

describe('FanChart of the family', () => {
  // R with the father, grandfather and great-grandfather F1 to F3, a
  // partner P and a child C
  const fRP = family('fRP', 'R', 'P', ['C'])
  const line = ['R', 'F1', 'F2', 'F3']
  const parents = line.map((h, i) => family(`f${h}`, line[i + 1], '', [h]))
  const people = line.map((h, i) =>
    person(h, `S${h}`, {parentFamily: i < 3 ? parents[i] : {}})
  )
  people[0].extended.families = [fRP]
  const familyGraph = new FamilyGraph([
    ...people,
    person('P', 'SP', {families: [fRP]}),
    person('C', 'SC', {parentFamily: fRP}),
  ])
  const familyLayout = layoutFan(familyGraph, 'R', {depth: 4, family: true})
  const chart = new FanChart()
  chart.update(familyLayout, size)
  const cell = key => cells(chart).find(element => element.__data__.key === key)

  it('draws the partner and child without a side stripe', () => {
    for (const key of ['d0', 'd0c0']) {
      expect(
        cell(key).querySelectorAll('path')[1].getAttribute('display')
      ).toBe('none')
    }
  })

  it('writes the names of great-grandparents along the radius', () => {
    const radial = cell('pfff').querySelector('text')
    expect(radial.getAttribute('transform')).toMatch(/^rotate\(/)
    expect(cell('pfff').querySelector('textPath')).toBeNull()
    expect(
      cell('pff').querySelector('text').getAttribute('transform')
    ).toBeNull()
    expect(cell('pff').querySelector('textPath')).not.toBeNull()
  })

  it('writes an unknown partner as unknown, who cannot be selected', () => {
    const fR0 = family('fR0', 'R', '', ['C'])
    const alone = new FamilyGraph([
      person('R', 'SR', {families: [fR0]}),
      person('C', 'SC', {parentFamily: fR0}),
    ])
    const unknownChart = new FanChart()
    unknownChart.update(layoutFan(alone, 'R', {depth: 1, family: true}), {
      ...size,
      unknownLabel: 'Onbekend',
    })
    const partner = cells(unknownChart).find(
      element => element.__data__.key === 'd0'
    )
    expect(
      [...partner.querySelectorAll('textPath')].map(t => t.textContent)
    ).toEqual(['', 'Onbekend'])
    const listener = vi.fn()
    unknownChart.node.addEventListener('pedigree:person-selected', listener)
    partner.dispatchEvent(new MouseEvent('click'))
    expect(listener).not.toHaveBeenCalled()
  })

  it('draws the menu buttons of the family as tabs, only in the 2-way fan chart', () => {
    const many = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6']
    const fRQ = family('fRQ', 'R', 'Q', many)
    const big = new FamilyGraph([
      person('R', 'SR', {families: [fRQ]}),
      person('Q', 'SQ', {families: [fRQ]}),
      ...many.map(handle => person(handle, 'SC', {parentFamily: fRQ})),
    ])
    const tabsChart = new FanChart()
    const options = {...size, childrenButton: true, familiesButton: true}
    tabsChart.update(layoutFan(big, 'R', {depth: 2, family: true}), options)
    for (const id of ['#triangle-children', '#triangle-families']) {
      const button = tabsChart.node.querySelector(id)
      expect(button.getAttribute('transform')).toMatch(/^rotate\(/)
      expect(button.querySelector('path.tab')).not.toBeNull()
    }
    const tab = tabsChart.node.querySelector('#triangle-children .tab')
    expect(tab.getAttribute('fill-opacity')).toBe('0.5')
    // The DOM has no hover, so the button says the pointer is on it
    tab.parentNode.matches = () => true
    tab.parentNode.dispatchEvent(new MouseEvent('mouseenter'))
    expect(tab.getAttribute('fill-opacity')).toBe('0.8')
    const listener = vi.fn()
    tabsChart.node.addEventListener('pedigree:show-families', listener)
    tabsChart.node
      .querySelector('#triangle-families')
      .dispatchEvent(new MouseEvent('click'))
    expect(listener).toHaveBeenCalledTimes(1)
    // The full circle has no partner, and the button of the children is on
    // the disc
    tabsChart.update(layoutFan(big, 'R', {depth: 2}), options)
    const button = tabsChart.node.querySelector('#triangle-children')
    expect(button.getAttribute('transform')).toMatch(/^translate\(/)
    expect(button.querySelector('path.tab')).toBeNull()
    expect(tabsChart.node.querySelector('#triangle-families')).toBeNull()
  })

  it('writes the partner along an arc below the root person', () => {
    expect(
      [...cell('d0').querySelectorAll('textPath')].map(t => t.textContent)
    ).toEqual(['SP', 'GivenP'])
    // Each line runs from the left to the right, centred below the centre
    for (const line of cell('d0').querySelectorAll('.fan-line')) {
      const [x0, y0, x1, y1] = line
        .getAttribute('d')
        .match(/^M(.+),(.+)A.*,(.+),(.+)$/)
        .slice(1)
        .map(Number)
      expect(x0 < 0 && y0 > 0).toBe(true)
      expect(x1 + x0).toBeCloseTo(0)
      expect(y1 - y0).toBeCloseTo(0)
    }
  })
})
