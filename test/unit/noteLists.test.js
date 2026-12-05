import {describe, it, expect} from 'vitest'
import {renderLists} from '../../src/components/noteLists.js'
import {parseHtmlToStyledText} from '../../src/components/styledTextPaste.js'

describe('renderLists', () => {
  // HTML as the backend makes it: lines of a paragraph separated by <br />,
  // each on its own source line
  const note = (...paragraphs) =>
    `<div>\n${paragraphs
      .map(lines => `<p>\n${lines.join('<br />\n')}\n</p>`)
      .join('\n')}\n</div>`

  function render(html) {
    const container = document.createElement('div')
    container.innerHTML = html
    renderLists(container)
    return container
  }

  // the list items with their nesting depth, list type and own text
  const items = container =>
    [...container.querySelectorAll('li:not(.list-nest)')].map(li => {
      let depth = -1
      for (let el = li; el !== container; el = el.parentElement) {
        if (['UL', 'OL'].includes(el.nodeName)) depth += 1
      }
      const text = [...li.childNodes]
        .filter(node => !['UL', 'OL'].includes(node.nodeName))
        .map(node => node.textContent)
        .join('')
        .trim()
      const list = li.parentElement.nodeName
      return list === 'OL'
        ? {depth, list, value: li.value, text}
        : {depth, list, text}
    })

  it('nests list lines by their indent', () => {
    const container = render(
      note(['Intro:', '- a', '\t- b', '\t\t3. c', '\t2) d', '- e'])
    )
    expect(items(container)).toEqual([
      {depth: 0, list: 'UL', text: 'a'},
      {depth: 1, list: 'UL', text: 'b'},
      {depth: 2, list: 'OL', value: 3, text: 'c'},
      {depth: 1, list: 'OL', value: 2, text: 'd'},
      {depth: 0, list: 'UL', text: 'e'},
    ])
    const p = container.querySelector('p')
    expect(p.querySelectorAll(':scope > ul')).toHaveLength(1)
    expect(p.textContent).toContain('Intro:')
    // only the line before the list keeps its line break
    expect(p.querySelectorAll('br')).toHaveLength(1)
  })

  it('shows markers as the editor does, without text to copy', () => {
    const container = render(note(['- a', '\t* b', '\t\t9) c']))
    const markers = [...container.querySelectorAll('.list-marker')].map(el => ({
      ...el.dataset,
    }))
    expect(markers).toEqual([
      {marker: '-', bullet: '•'},
      {marker: '*', bullet: '◦'},
      {marker: '9)'},
    ])
    for (const li of container.querySelectorAll('li:not(.list-nest)')) {
      expect(li.firstChild.className).toBe('list-marker')
      expect(li.firstChild.nextSibling.className).toBe('list-gap')
      expect(
        li.firstChild.textContent + li.firstChild.nextSibling.textContent
      ).toBe('')
    }
  })

  it('keeps the formatting of the item text', () => {
    const container = render(
      note(['<b>- bold</b> item', '\t<span style="color:red">- red</span>'])
    )
    const [first, second] = container.querySelectorAll('li')
    expect(first.querySelector('b').textContent).toBe('bold')
    expect(second.querySelector('span[style]').textContent).toBe('red')
    expect(items(container)).toEqual([
      {depth: 0, list: 'UL', text: 'bold item'},
      {depth: 1, list: 'UL', text: 'red'},
    ])
  })

  it('keeps text after a list in its paragraph', () => {
    const container = render(note(['- a', 'after']))
    const p = container.querySelector('p')
    expect(p.firstElementChild.nodeName).toBe('UL')
    expect(p.lastChild.textContent.trim()).toBe('after')
  })

  it('keeps a list going across blank lines but not across text', () => {
    const across = render(note(['- a'], ['&nbsp;'], ['\t- b']))
    expect(items(across).map(item => item.depth)).toEqual([0, 1])
    // the indented list starts in an unmarked item
    expect(across.querySelectorAll('li.list-nest')).toHaveLength(1)
    const ended = render(note(['- a'], ['text'], ['\t- b']))
    expect(items(ended).map(item => item.depth)).toEqual([0, 0])
  })

  it('reads notes pasted with bullets and space indents', () => {
    const container = render(note(['• a', '  • b']))
    expect(items(container)).toEqual([
      {depth: 0, list: 'UL', text: 'a'},
      {depth: 1, list: 'UL', text: 'b'},
    ])
  })

  it('keeps nonconsecutive numbers when pasted back', () => {
    const container = render(note(['3. First', '7. Second']))
    // the HTML source ends the paragraph with a newline, pasted as a space
    expect(parseHtmlToStyledText(container.innerHTML).string.trimEnd()).toBe(
      '3. First\n7. Second'
    )
  })

  it('leaves other lines untouched', () => {
    const html = note(['text - with dash', '*1850 in Berlin'])
    const container = render(html)
    const parsed = document.createElement('div')
    parsed.innerHTML = html
    expect(container.innerHTML).toBe(parsed.innerHTML)
  })
})
