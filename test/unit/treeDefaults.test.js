import {describe, expect, it} from 'vitest'
import {
  DEFAULT_TREE_VIEW,
  TREE_VIEWS,
  getTreeViewTabIndex,
  treeViewPath,
} from '../../src/treeDefaults.js'

describe('treeViewPath', () => {
  it('names the chart, the person and the connected person', () => {
    expect(treeViewPath('relationship', 'I1', 'I2')).toBe(
      'tree/relationship/I1/I2'
    )
    expect(treeViewPath('fan', 'I1')).toBe('tree/fan/I1')
    expect(treeViewPath('fan', '')).toBe('tree/fan')
  })

  it('leaves out a connected person without a person', () => {
    expect(treeViewPath('relationship', '', 'I2')).toBe('tree/relationship')
  })
})

describe('treeDefaults', () => {
  it('returns the correct index for known tree views', () => {
    TREE_VIEWS.forEach((view, index) => {
      expect(getTreeViewTabIndex(view)).to.equal(index)
    })
  })

  it('falls back to default view index for unknown values', () => {
    const defaultIndex = TREE_VIEWS.indexOf(DEFAULT_TREE_VIEW)
    expect(getTreeViewTabIndex('unknown-view')).to.equal(defaultIndex)
  })
})
