import {describe, expect, it} from 'vitest'
import {treeViewPath} from '../../src/treeDefaults.js'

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
