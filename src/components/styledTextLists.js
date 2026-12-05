// Lists in notes are plain text in Markdown syntax, nested with tabs:
// "- item", "1. item", "\t- nested item". Lines with "•" bullets or space
// indents count as list lines as well.
//
// Positions are Unicode code-point offsets into the note string. Indents and
// markers are single-unit characters, so offsets within a line prefix are the
// same in code points and UTF-16 units.

const LIST_ITEM = /^([\t \u00a0]*)([-*+•]|(\d{1,9})([.)])) /

const TAB_SIZE = 4

/**
 * Parse a line of text as a list item.
 *
 * @param {string} line - a single line, without newline
 * @returns {null | {
 *   indent: string,
 *   marker: string,
 *   number: number | null,
 *   delimiter: string | null,
 *   contentStart: number
 * }} `contentStart` is the offset of the item text after the marker and its
 *   space.
 */
export function parseListItem(line) {
  const match = LIST_ITEM.exec(line)
  if (!match) return null
  const [prefix, indent, marker, number, delimiter] = match
  return {
    indent,
    marker,
    number: number === undefined ? null : Number(number),
    delimiter: delimiter ?? null,
    contentStart: prefix.length,
  }
}

/**
 * Width of an indent in columns, with a tab stop every four columns. It only
 * compares indents to nest list items; the displayed width of a tab is set
 * in noteLists.js.
 */
export function indentWidth(indent) {
  let width = 0
  for (const ch of indent) {
    width = ch === '\t' ? width - (width % TAB_SIZE) + TAB_SIZE : width + 1
  }
  return width
}

// Nesting depth of a list item with indent `width`, as Markdown nests
// consecutive items: deeper than the item before opens a level, shallower
// goes back to the closest open level. `stack` holds the widths of the open
// levels and is updated in place.
function listDepth(stack, width) {
  while (stack.length > 0 && stack[stack.length - 1] > width) stack.pop()
  if (stack.length === 0 || stack[stack.length - 1] < width) stack.push(width)
  return stack.length - 1
}

/**
 * The list items of consecutive lines, with their nesting depth. Blank lines
 * keep a list going, other lines end it.
 *
 * @param {string[]} lines
 * @returns {Array<null | {item: object, depth: number}>} one entry per line,
 *   null for lines that are not list items. `item` is as from parseListItem.
 */
export function listItems(lines) {
  const stack = []
  return lines.map(line => {
    const item = parseListItem(line)
    if (!item) {
      if (line.trim() !== '') stack.length = 0
      return null
    }
    return {item, depth: listDepth(stack, indentWidth(item.indent))}
  })
}

/** The lines of `text`, each with the code-point offset where it starts. */
export function textLines(text) {
  let start = 0
  return text.split('\n').map(line => {
    const entry = {line, start}
    start += Array.from(line).length + 1
    return entry
  })
}

const BULLETS = ['•', '◦', '▪']

/** The bullet that a bullet marker shows as at nesting `depth`. */
export const listBullet = depth => BULLETS[Math.min(depth, BULLETS.length - 1)]

/**
 * The bullets that the bullet markers of list items show as, by nesting
 * depth.
 *
 * @returns {Array<{pos: number, bullet: string}>} marker positions, ascending
 */
export function listBullets(text) {
  const lines = textLines(text)
  return listItems(lines.map(({line}) => line)).flatMap((entry, i) =>
    entry && entry.item.number === null
      ? [
          {
            pos: lines[i].start + entry.item.indent.length,
            bullet: listBullet(entry.depth),
          },
        ]
      : []
  )
}

/**
 * The edit for Enter at `cursor` on a list line: a new item at the same
 * level, or, on an empty item, removing its marker to end the list.
 *
 * @returns {null | {range: number[], text: string}} null outside list items
 *   and before the item text, where Enter is a plain newline. The edit
 *   replaces `range` by `text`.
 */
export function listEnter(text, cursor) {
  const {line, start} = textLines(text).findLast(l => l.start <= cursor)
  const item = parseListItem(line)
  if (!item || cursor - start < item.contentStart) return null
  if (line.slice(item.contentStart).trim() === '') {
    return {range: [start, start + Array.from(line).length], text: ''}
  }
  const marker =
    item.number === null ? item.marker : `${item.number + 1}${item.delimiter}`
  return {range: [cursor, cursor], text: `\n${item.indent}${marker} `}
}

// Indent of the item that a list item with `width` on line `index` is nested
// in: the closest list item above with a smaller indent, within the list
function parentIndent(lines, index, width) {
  for (let i = index - 1; i >= 0; i -= 1) {
    if (lines[i].trim() !== '') {
      const item = parseListItem(lines[i])
      if (!item) return ''
      if (indentWidth(item.indent) < width) return item.indent
    }
  }
  return ''
}

/**
 * The edits for Tab (indent) or Shift+Tab (outdent) on the list lines
 * touched by the selection from `from` to `to`. Indenting adds a tab;
 * outdenting moves an item to the level of the item it is nested in.
 *
 * @returns {null | Array<{range: number[], text: string}>} null if no list
 *   line is touched, otherwise the edits in ascending order, possibly none.
 */
export function listIndentEdits(text, from, to, outdent) {
  const lines = textLines(text)
  const strings = lines.map(({line}) => line)
  // a selection of whole lines ends at the start of the next one
  const last = to > from && lines.some(l => l.start === to) ? to - 1 : to
  const edits = []
  let found = false
  lines.forEach(({line, start}, index) => {
    if (start > last || start + Array.from(line).length < from) return
    const item = parseListItem(line)
    if (!item) return
    found = true
    if (!outdent) {
      edits.push({range: [start, start], text: '\t'})
    } else if (item.indent !== '') {
      edits.push({
        range: [start, start + item.indent.length],
        text: parentIndent(strings, index, indentWidth(item.indent)),
      })
    }
  })
  return found ? edits : null
}

/** Position `pos` after applying `edits` (ascending, non-overlapping). */
export function mapPosition(edits, pos) {
  let shift = 0
  for (const {range, text} of edits) {
    const [start, end] = range
    const length = Array.from(text).length
    if (pos >= end) {
      shift += length - (end - start)
    } else if (pos > start) {
      return start + shift + Math.min(pos - start, length)
    }
  }
  return pos + shift
}
