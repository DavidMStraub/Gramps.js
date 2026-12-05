import {describe, it, expect} from 'vitest'
import {
  indentWidth,
  listBullets,
  listItems,
  listEnter,
  listIndentEdits,
  mapPosition,
  parseListItem,
  textLines,
} from '../../src/components/styledTextLists.js'

// apply edits as the editor does, last first
const apply = (text, edits) =>
  [...edits].reverse().reduce((str, {range: [s, e], text: t}) => {
    const chars = Array.from(str)
    return [...chars.slice(0, s), t, ...chars.slice(e)].join('')
  }, text)

describe('parseListItem', () => {
  it('parses Markdown bullets', () => {
    for (const marker of ['-', '*', '+']) {
      expect(parseListItem(`${marker} item`)).toMatchObject({
        indent: '',
        marker,
        number: null,
        contentStart: 2,
      })
    }
  })

  it('parses numbered items with either delimiter', () => {
    expect(parseListItem('12. item')).toMatchObject({
      number: 12,
      delimiter: '.',
      contentStart: 4,
    })
    expect(parseListItem('3) item')).toMatchObject({number: 3, delimiter: ')'})
  })

  it('parses tab and space indents and bullet characters', () => {
    expect(parseListItem('\t\t- item')).toMatchObject({
      indent: '\t\t',
      contentStart: 4,
    })
    expect(parseListItem('  • item')).toMatchObject({
      indent: '  ',
      marker: '•',
      contentStart: 4,
    })
  })

  it('parses an empty item', () => {
    expect(parseListItem('- ')).toMatchObject({contentStart: 2})
  })

  it('needs a space after the marker', () => {
    expect(parseListItem('-item')).toBeNull()
    expect(parseListItem('*1850 in Berlin')).toBeNull()
    expect(parseListItem('1.5 km')).toBeNull()
    expect(parseListItem('-')).toBeNull()
  })

  it('does not parse other lines', () => {
    expect(parseListItem('text - with dash')).toBeNull()
    expect(parseListItem('')).toBeNull()
  })
})

describe('indentWidth', () => {
  it('counts spaces as one column and tabs up to the next tab stop', () => {
    expect(indentWidth('')).toBe(0)
    expect(indentWidth('  ')).toBe(2)
    expect(indentWidth('\t')).toBe(4)
    expect(indentWidth('  \t')).toBe(4)
    expect(indentWidth('\t\t ')).toBe(9)
  })
})

describe('listItems', () => {
  const depths = lines => listItems(lines).map(entry => entry?.depth ?? null)

  it('nests deeper indents whatever their size', () => {
    expect(depths(['- a', '\t- b', '\t\t- c', '\t- d', '- e'])).toEqual([
      0, 1, 2, 1, 0,
    ])
    expect(depths(['- a', '  - b', '    - c', '  - d'])).toEqual([0, 1, 2, 1])
  })

  it('goes back to the closest open level for a misaligned indent', () => {
    expect(depths(['- a', '    - b', '        - c', '      - d'])).toEqual([
      0, 1, 2, 2,
    ])
    expect(depths(['- a', '    - b', '  - c'])).toEqual([0, 1, 1])
  })

  it('starts an indented first item at depth 0', () => {
    expect(depths(['\t- a', '\t\t- b', '- c'])).toEqual([0, 1, 0])
  })

  it('keeps a list going across blank lines but not across text', () => {
    expect(depths(['- a', '', '\t- b'])).toEqual([0, null, 1])
    expect(depths(['- a', 'text', '\t- b'])).toEqual([0, null, 0])
  })

  it('returns the parsed items', () => {
    expect(listItems(['1. a'])[0].item).toMatchObject({number: 1})
  })
})

describe('textLines', () => {
  it('returns the lines with their code-point offsets', () => {
    expect(textLines('a\n🎉b\n\nc')).toEqual([
      {line: 'a', start: 0},
      {line: '🎉b', start: 2},
      {line: '', start: 5},
      {line: 'c', start: 6},
    ])
  })
})

describe('listEnter', () => {
  it('starts the next bullet item at the same indent', () => {
    expect(listEnter('\t- item', 7)).toEqual({range: [7, 7], text: '\n\t- '})
    expect(listEnter('• item', 6)).toEqual({range: [6, 6], text: '\n• '})
  })

  it('counts up numbered items', () => {
    expect(listEnter('9) item', 7)).toEqual({range: [7, 7], text: '\n10) '})
  })

  it('splits an item at the cursor', () => {
    expect(listEnter('- one two', 5)).toEqual({range: [5, 5], text: '\n- '})
  })

  it('ends the list on an empty item', () => {
    expect(listEnter('- a\n\t- ', 7)).toEqual({range: [4, 7], text: ''})
    expect(listEnter('- a\n-  ', 7)).toEqual({range: [4, 7], text: ''})
  })

  it('is a plain newline before the item text and outside lists', () => {
    expect(listEnter('- item', 0)).toBeNull()
    expect(listEnter('- item', 1)).toBeNull()
    expect(listEnter('- ', 1)).toBeNull()
    expect(listEnter('text', 4)).toBeNull()
  })

  it('uses code-point positions', () => {
    expect(listEnter('🎉\n- a', 5)).toEqual({range: [5, 5], text: '\n- '})
  })
})

describe('listIndentEdits', () => {
  it('indents the list item at the cursor with a tab', () => {
    const text = 'intro\n- a\n- b'
    const edits = listIndentEdits(text, 12, 12, false)
    expect(apply(text, edits)).toBe('intro\n- a\n\t- b')
  })

  it('indents all list lines of a selection and skips other lines', () => {
    const text = '- a\ntext\n- b\n- c'
    const edits = listIndentEdits(text, 1, 10, false)
    expect(apply(text, edits)).toBe('\t- a\ntext\n\t- b\n- c')
  })

  it('leaves out the next line when a selection ends at its start', () => {
    const text = '- a\n- b'
    expect(apply(text, listIndentEdits(text, 0, 4, false))).toBe('\t- a\n- b')
  })

  it('returns null when no list line is touched', () => {
    expect(listIndentEdits('text\n- a', 2, 2, false)).toBeNull()
    expect(listIndentEdits('text', 0, 4, true)).toBeNull()
  })

  it('outdents to the indent of the parent item', () => {
    const text = '- a\n\t- b\n\t\t- c'
    expect(apply(text, listIndentEdits(text, 13, 13, true))).toBe(
      '- a\n\t- b\n\t- c'
    )
    expect(apply(text, listIndentEdits(text, 7, 7, true))).toBe(
      '- a\n- b\n\t\t- c'
    )
  })

  it('outdents space indents of any size by one level', () => {
    const text = '- a\n    - b\n        - c'
    expect(apply(text, listIndentEdits(text, 22, 22, true))).toBe(
      '- a\n    - b\n    - c'
    )
    const pasted = '• a\n  • b'
    expect(apply(pasted, listIndentEdits(pasted, 9, 9, true))).toBe('• a\n• b')
  })

  it('keeps the nesting of selected items when outdenting', () => {
    const text = '- a\n\t- b\n\t\t- c'
    expect(apply(text, listIndentEdits(text, 4, 14, true))).toBe(
      '- a\n- b\n\t- c'
    )
  })

  it('finds the parent across blank lines but not across text', () => {
    const blank = '\t- a\n\n\t\t- b'
    expect(apply(blank, listIndentEdits(blank, 10, 10, true))).toBe(
      '\t- a\n\n\t- b'
    )
    const text = '\t- a\ntext\n\t\t- b'
    expect(apply(text, listIndentEdits(text, 14, 14, true))).toBe(
      '\t- a\ntext\n- b'
    )
  })

  it('has no edits for outdenting top-level items', () => {
    expect(listIndentEdits('- a', 3, 3, true)).toEqual([])
  })
})

describe('mapPosition', () => {
  it('moves positions after an edit and keeps those before', () => {
    const edits = [{range: [4, 4], text: '\t'}]
    expect(mapPosition(edits, 2)).toBe(2)
    expect(mapPosition(edits, 4)).toBe(5)
    expect(mapPosition(edits, 7)).toBe(8)
  })

  it('keeps positions inside a replaced indent within the new one', () => {
    const edits = [{range: [4, 6], text: '\t'}]
    expect(mapPosition(edits, 4)).toBe(4)
    expect(mapPosition(edits, 5)).toBe(5)
    expect(mapPosition(edits, 6)).toBe(5)
    expect(mapPosition(edits, 9)).toBe(8)
  })

  it('adds up several edits', () => {
    const edits = [
      {range: [0, 0], text: '\t'},
      {range: [4, 4], text: '\t'},
    ]
    expect(mapPosition(edits, 0)).toBe(1)
    expect(mapPosition(edits, 5)).toBe(7)
  })
})

describe('listBullets', () => {
  it('shows bullet markers by depth and leaves out numbered items', () => {
    expect(listBullets('- a\n\t* b\n\t\t1. c\n\t\t+ d\n\t\t\t• e')).toEqual([
      {pos: 0, bullet: '•'},
      {pos: 5, bullet: '◦'},
      {pos: 18, bullet: '▪'},
      {pos: 25, bullet: '▪'},
    ])
  })

  it('keeps a list going across blank lines but not across text', () => {
    expect(listBullets('- a\n\n\t- b').map(b => b.bullet)).toEqual(['•', '◦'])
    expect(listBullets('- a\ntext\n\t- b').map(b => b.bullet)).toEqual([
      '•',
      '•',
    ])
  })

  it('uses code-point positions', () => {
    expect(listBullets('🎉\n- a')).toEqual([{pos: 2, bullet: '•'}])
  })
})
