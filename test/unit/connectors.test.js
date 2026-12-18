import {describe, it, expect} from 'vitest'
import {gapWidth, roundedPath} from '../../src/charts/connectors.js'

const half = gapWidth / 2

describe('roundedPath', () => {
  it('draws a straight line without gaps', () => {
    expect(
      roundedPath([
        [0, 0],
        [100, 0],
      ])
    ).toBe('M0,0L100,0')
  })

  it('breaks a horizontal line where another line crosses it', () => {
    expect(
      roundedPath(
        [
          [0, 0],
          [100, 0],
        ],
        [[50, 0]]
      )
    ).toBe(`M0,0L${50 - half},0M${50 + half},0L100,0`)
  })

  it('breaks a line drawn from right to left in order', () => {
    expect(
      roundedPath(
        [
          [100, 0],
          [0, 0],
        ],
        [
          [30, 0],
          [70, 0],
        ]
      )
    ).toBe(
      `M100,0L${70 + half},0M${70 - half},0L${30 + half},0M${30 - half},0L0,0`
    )
  })

  it('joins gaps that overlap', () => {
    expect(
      roundedPath(
        [
          [0, 0],
          [100, 0],
        ],
        [
          [50, 0],
          [55, 0],
        ]
      )
    ).toBe(`M0,0L${50 - half},0M${55 + half},0L100,0`)
  })

  it('leaves out gaps at the ends of a line and on other lines', () => {
    expect(
      roundedPath(
        [
          [0, 0],
          [100, 0],
        ],
        [
          [2, 0],
          [50, 10],
        ]
      )
    ).toBe('M0,0L100,0')
  })

  it('breaks only the straight part of a horizontal line between corners', () => {
    // Down, across and down: the corners take 8 pixels of the line each
    const path = roundedPath(
      [
        [0, 0],
        [0, 50],
        [100, 50],
        [100, 100],
      ],
      [
        [4, 50],
        [50, 50],
        [0, 25],
      ]
    )
    expect(path).toBe(
      `M0,0L0,42Q0,50 8,50L${50 - half},50M${
        50 + half
      },50L92,50Q100,50 100,58L100,100`
    )
  })
})
