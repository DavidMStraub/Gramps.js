import {describe, it, expect, afterEach} from 'vitest'
import {GrampsJs} from '../../src/GrampsJs.js'

function applyLanguage(lang) {
  const element = Object.create(GrampsJs.prototype)
  element.appState = {settings: {lang}}
  element._applyDocumentLanguage()
}

describe('document language', () => {
  afterEach(() => {
    document.documentElement.lang = 'en'
    document.documentElement.dir = ''
  })

  it('sets a right-to-left direction for Hebrew', () => {
    applyLanguage('he')
    expect(document.documentElement.lang).toBe('he')
    expect(document.documentElement.dir).toBe('rtl')
  })

  it('switches back to left to right', () => {
    applyLanguage('ar')
    applyLanguage('pt_BR')
    expect(document.documentElement.lang).toBe('pt-BR')
    expect(document.documentElement.dir).toBe('ltr')
  })

  it('keeps the page as it is without a language setting', () => {
    applyLanguage('')
    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('')
  })
})
