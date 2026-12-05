import {describe, it, expect, afterEach} from 'vitest'
import '../../src/components/GrampsjsEditor.js'

const GrampsjsEditor = customElements.get('grampsjs-editor')

async function mountEditor(string, tags = []) {
  const ed = new GrampsjsEditor()
  ed.appState = {
    path: {page: 'note', pageId: 'N1'},
    i18n: {strings: {}},
    apiGet: async () => ({}),
  }
  ed.initialData = {_class: 'StyledText', string, tags}
  document.body.append(ed)
  await ed.updateComplete
  // DOM positions are character positions in these tests
  ed._charPos = (container, offset) => offset
  return ed
}

const event = props => ({
  preventDefault() {},
  stopPropagation() {},
  ...props,
})

function pressEnter(ed, pos, inputType = 'insertParagraph') {
  ed._handleBeforeInput(
    event({
      inputType,
      getTargetRanges: () => [
        {startOffset: pos, endOffset: pos, collapsed: true},
      ],
    })
  )
}

function pressTab(ed, start, end = start, shiftKey = false) {
  ed._getSelectionRange = () => ({startOffset: start, endOffset: end})
  const e = event({key: 'Tab', shiftKey})
  let prevented = false
  e.preventDefault = () => {
    prevented = true
  }
  ed._handleKeydown(e)
  return prevented
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('editor lists', () => {
  it('continues a list on Enter', async () => {
    const ed = await mountEditor('\t1. one')
    pressEnter(ed, 7)
    expect(ed.data.string).toBe('\t1. one\n\t2. ')
    expect(ed.cursorPosition).toEqual([12])
  })

  it('ends the list on Enter in an empty item', async () => {
    const ed = await mountEditor('- one\n- ')
    pressEnter(ed, 8)
    expect(ed.data.string).toBe('- one\n')
    expect(ed.cursorPosition).toEqual([6])
  })

  it('inserts a plain newline on Shift+Enter', async () => {
    const ed = await mountEditor('- one')
    pressEnter(ed, 5, 'insertLineBreak')
    expect(ed.data.string).toBe('- one\n')
  })

  it('undoes a continued item in one step', async () => {
    const ed = await mountEditor('- one')
    pressEnter(ed, 5)
    ed._undo()
    expect(ed.data.string).toBe('- one')
  })

  it('does not extend formatting at the end of an item over the marker', async () => {
    const ed = await mountEditor('- one', [
      {_class: 'StyledTextTag', name: 'bold', value: null, ranges: [[2, 5]]},
    ])
    pressEnter(ed, 5)
    expect(ed.data.tags[0].ranges).toEqual([[2, 5]])
  })

  it('links a URL at the end of an item and keeps the cursor after the marker', async () => {
    const ed = await mountEditor('- https://example.org')
    pressEnter(ed, 21)
    expect(ed.data.string).toBe('- https://example.org\n- ')
    expect(ed.data.tags).toMatchObject([{name: 'link', ranges: [[2, 21]]}])
    expect(ed.cursorPosition).toEqual([24])
  })

  it('indents and outdents list items with Tab and Shift+Tab', async () => {
    const ed = await mountEditor('- a\n- b')
    expect(pressTab(ed, 6)).toBe(true)
    expect(ed.data.string).toBe('- a\n\t- b')
    expect(ed.cursorPosition).toEqual([7])
    expect(pressTab(ed, 7, 7, true)).toBe(true)
    expect(ed.data.string).toBe('- a\n- b')
    expect(ed.cursorPosition).toEqual([6])
  })

  it('keeps a selection over the indented lines', async () => {
    const ed = await mountEditor('- a\n- b')
    pressTab(ed, 1, 6)
    expect(ed.data.string).toBe('\t- a\n\t- b')
    expect(ed.cursorPosition).toEqual([2, 8])
  })

  it('covers bullet markers with bullets and keeps the text', async () => {
    const ed = await mountEditor('- a\n\t- b', [
      {_class: 'StyledTextTag', name: 'bold', value: null, ranges: [[5, 8]]},
    ])
    const bullets = [...ed._editorDiv.querySelectorAll('.list-marker')]
    expect(bullets.map(el => [el.dataset.bullet, el.textContent])).toEqual([
      ['•', '-'],
      ['◦', '-'],
    ])
    expect(bullets[1].querySelector('b').textContent).toBe('-')
    expect(ed._editorDiv.textContent).toBe('- a\n\t- b\u200B')
  })

  it('leaves Tab outside lists to the browser', async () => {
    const ed = await mountEditor('text')
    expect(pressTab(ed, 2)).toBe(false)
    expect(ed.data.string).toBe('text')
  })
})
