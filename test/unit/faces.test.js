import {describe, it, expect} from 'vitest'

import {GrampsjsFaces} from '../../src/components/GrampsjsFaces.js'

describe('GrampsjsFaces', () => {
  it('keeps the rectangles from the API', () => {
    const faces = new GrampsjsFaces()
    faces._data = {data: [[20, 20, 40, 40]]}
    expect(faces._getFaces()).toEqual([[20, 20, 40, 40]])
  })
})
