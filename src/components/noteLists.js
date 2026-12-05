import {css} from 'lit'

import {listBullet, listItems} from './styledTextLists.js'

/**
 * Styles for lists in the note editor and the note view, which lay out list
 * lines alike: no indent at the top level, 1.5em per nesting level (a tab in
 * the editor), then the marker as text and a space.
 *
 * A `.list-marker` with `data-bullet` shows its bullet over the marker
 * character, which stays in the editor text. In the view, the marker is
 * generated content from `data-marker`, so copying copies only the item text.
 */
export const listStyles = css`
  .note {
    tab-size: 4;
    tab-size: 1.5em;
  }

  .note ul,
  .note ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .note li > ul,
  .note li > ol {
    padding-inline-start: 1.5em;
  }

  .list-marker {
    position: relative;
  }

  .list-marker[data-marker]::before {
    content: attr(data-marker);
  }

  .list-marker[data-bullet] {
    -webkit-text-fill-color: transparent;
  }

  .list-marker[data-bullet]::after {
    content: attr(data-bullet);
    position: absolute;
    inset-inline: 0;
    text-align: center;
    -webkit-text-fill-color: currentColor;
  }

  .list-gap::before {
    content: ' ';
    white-space: pre;
  }
`

// Remove the first `count` characters of the text in `nodes`
function _dropLeadingChars(nodes, count) {
  let n = count
  for (const node of nodes) {
    const texts = []
    if (node.nodeType === Node.TEXT_NODE) {
      texts.push(node)
    } else {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) texts.push(walker.currentNode)
    }
    for (const text of texts) {
      if (n === 0) return
      const k = Math.min(n, text.data.length)
      text.data = text.data.slice(k)
      n -= k
    }
  }
}

// The lines of the paragraphs of the backend HTML, which separates the lines
// of a paragraph by <br> and starts each on its own source line. `lead`
// counts the newlines of the HTML source before the text of the line.
function _noteLines(container) {
  const lines = []
  for (const p of container.querySelectorAll('p')) {
    const paragraph = [{p, nodes: [], br: null}]
    for (const node of [...p.childNodes]) {
      if (node.nodeName === 'BR') {
        paragraph[paragraph.length - 1].br = node
        paragraph.push({p, nodes: [], br: null})
      } else {
        paragraph[paragraph.length - 1].nodes.push(node)
      }
    }
    lines.push(...paragraph)
  }
  return lines.map(line => {
    const text = line.nodes.map(node => node.textContent).join('')
    const lead = /^[\r\n]*/.exec(text)[0].length
    return {...line, text: text.slice(lead), lead}
  })
}

// Append a list item for `item` at `depth` to the nested lists `open` (one
// entry per level, updated in place), starting a list in `parent` if none is
// open. A list that starts below its top level is nested in items of class
// list-nest, which have no marker.
function _appendListItem(parent, open, item, depth) {
  const tag = item.number === null ? 'UL' : 'OL'
  open.splice(depth + 1)
  if (open[depth] && open[depth].list.nodeName !== tag) {
    const list = document.createElement(tag)
    open[depth].list.after(list)
    open[depth] = {list, li: null}
  }
  while (open.length <= depth) {
    const level = open.length
    const list = document.createElement(level === depth ? tag : 'UL')
    if (level === 0) {
      parent.append(list)
    } else {
      const above = open[level - 1]
      if (!above.li) {
        above.li = document.createElement('li')
        above.li.className = 'list-nest'
        above.list.append(above.li)
      }
      above.li.append(list)
    }
    open.push({list, li: null})
  }
  const li = document.createElement('li')
  if (item.number !== null) li.value = item.number
  open[depth].list.append(li)
  open[depth].li = li
  return li
}

// The marker of a list item and the space after it, without text
function _listMarker(item, depth) {
  const marker = document.createElement('span')
  marker.className = 'list-marker'
  if (item.number === null) {
    marker.dataset.marker = item.marker
    marker.dataset.bullet = listBullet(depth)
  } else {
    marker.dataset.marker = `${item.number}${item.delimiter}`
  }
  const gap = document.createElement('span')
  gap.className = 'list-gap'
  return [marker, gap]
}

/** Turn the list lines of note HTML into nested <ul> and <ol> lists. */
export function renderLists(container) {
  const lines = _noteLines(container)
  const entries = listItems(lines.map(({text}) => text))
  let open = []
  let paragraph = null
  lines.forEach(({p, nodes, br, lead}, i) => {
    const entry = entries[i]
    if (!entry || p !== paragraph) open = []
    paragraph = p
    if (!entry) return
    const {item, depth} = entry
    _dropLeadingChars(nodes, lead + item.contentStart)
    const block = document.createDocumentFragment()
    const li = _appendListItem(block, open, item, depth)
    if (block.firstChild) nodes[0].before(block)
    li.append(..._listMarker(item, depth), ...nodes)
    br?.remove()
  })
}
