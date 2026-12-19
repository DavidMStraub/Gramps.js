import {describe, it, expect, vi} from 'vitest'
import {render} from 'lit'
import '../../src/components/GrampsjsReportOptions.js'
import {reportTexts} from '../../src/util.js'

const optionsDict = {
  compress_tree: true,
  inc_border: false,
  center_uses: 0,
  off: 'print',
  papers: 'Letter',
  maxgen: 10,
  father_disp: ['$n', 'b. $b'],
  undocumented: 'x',
  of: 'Ancestor Tree',
}

const optionsHelp = {
  compress_tree: ['', 'Compress', ['False', 'True']],
  inc_border: ['', 'Border', ['True', 'False']],
  center_uses: [
    '',
    'Center',
    ['1\tUse Mothers display format', '0\tUse Fathers Display format'],
  ],
  off: ['=format', 'Output file format.', ['odt\tODT', 'pdf\tPDF', 'svg\tSVG']],
  papers: ['=name', 'Paper size name.', ['Letter', 'A4']],
  maxgen: ['', 'Generations', 'A number'],
  father_disp: ['', 'Father', 'A list of text values.'],
  of: ['=filename', 'Output file name.', '/data/whatever_name'],
}

function makeElement() {
  const el = document.createElement('grampsjs-report-options')
  el.optionsDict = optionsDict
  el.optionsHelp = structuredClone(optionsHelp)
  return el
}

describe('report option defaults', () => {
  it('reads JSON booleans as switch values', () => {
    const el = makeElement()
    expect(el._defaultValue('compress_tree')).to.equal('True')
    expect(el._defaultValue('inc_border')).to.equal('False')
  })

  it('treats a boolean option as boolean in either order', () => {
    const el = makeElement()
    expect(el._optionType('inc_border')).to.equal('boolean')
  })

  it('does not reorder select choices', () => {
    const el = makeElement()
    el._optionType('center_uses')
    el._optionType('inc_border')
    expect(el.optionsHelp.center_uses[2][0]).to.match(/^1\t/)
    expect(el.optionsHelp.inc_border[2]).to.deep.equal(['True', 'False'])
  })

  it('keeps a select default that is among the choices', () => {
    const el = makeElement()
    expect(el._defaultValue('center_uses')).to.equal('0')
    expect(el._defaultValue('papers')).to.equal('Letter')
  })

  it('falls back to PDF when the default format is not a choice', () => {
    const el = makeElement()
    expect(el._defaultValue('off')).to.equal('pdf')
  })

  it('falls back to the first choice without PDF', () => {
    const el = makeElement()
    el.optionsDict = {...optionsDict, papers: 'Tabloid'}
    expect(el._defaultValue('papers')).to.equal('Letter')
  })

  it('defaults the translation to the UI language', () => {
    const el = makeElement()
    el.optionsDict = {...optionsDict, trans: 'default'}
    el.optionsHelp.trans = [
      '',
      'Translation',
      ['default\tDefault', 'de\tGerman', 'pt_BR\tPortuguese (Brazil)'],
    ]
    el.appState = {i18n: {lang: 'pt_BR', strings: {}}}
    expect(el._defaultValue('trans')).to.equal('pt_BR')
    el.appState = {i18n: {lang: 'de_AT', strings: {}}}
    expect(el._defaultValue('trans')).to.equal('de')
    el.appState = {i18n: {lang: 'fi', strings: {}}}
    expect(el._defaultValue('trans')).to.equal('default')
  })

  it('keeps an explicit translation default', () => {
    const el = makeElement()
    el.optionsDict = {...optionsDict, trans: 'pt_BR'}
    el.optionsHelp.trans = [
      '',
      'Translation',
      ['default\tDefault', 'de\tGerman', 'pt_BR\tPortuguese (Brazil)'],
    ]
    el.appState = {i18n: {lang: 'de', strings: {}}}
    expect(el._defaultValue('trans')).to.equal('pt_BR')
  })

  it('encodes string and list defaults as strings', () => {
    const el = makeElement()
    expect(el._defaultValue('maxgen')).to.equal('10')
    expect(el._defaultValue('father_disp')).to.equal('["$n","b. $b"]')
  })

  it('handles options without a help entry', () => {
    const el = makeElement()
    expect(el._optionType('undocumented')).to.equal('string')
    expect(el._label('undocumented')).to.equal('undocumented')
    expect(el._defaultValue('undocumented')).to.equal('x')
  })

  it('populates every shown option and skips forbidden ones', () => {
    const el = makeElement()
    el.willUpdate(new Map([['optionsDict', {}]]))
    expect(Object.keys(el._options)).to.not.include('of')
    expect(el._options).to.include({
      compress_tree: 'True',
      off: 'pdf',
      center_uses: '0',
      undocumented: 'x',
    })
  })
})

function renderLabel(el, key) {
  const container = document.createElement('div')
  render(el._label(key), container)
  return container
}

describe('report option labels', () => {
  it('uses the help text as the label without option labels', () => {
    const el = makeElement()
    expect(el._label('compress_tree')).to.equal('Compress')
  })

  it('tells apart options that share one help text', () => {
    const el = makeElement()
    el.optionsHelp = {
      data_age: ['', 'Include charts with indicated data.', ['False', 'True']],
      data_gender: [
        '',
        'Include charts with indicated data.',
        ['False', 'True'],
      ],
    }
    el.optionsLabels = {data_age: 'Age', data_gender: 'Gender'}
    const age = renderLabel(el, 'data_age')
    const gender = renderLabel(el, 'data_gender')
    expect(age.textContent).to.include('Age')
    expect(gender.textContent).to.include('Gender')
    expect(gender.querySelector('.help').textContent).to.equal(
      'Include charts with indicated data.'
    )
  })

  it('translates the label and joins its lines', () => {
    const el = makeElement()
    el.optionsLabels = {father_disp: 'Father\nDisplay Format'}
    el.appState = {
      i18n: {
        lang: 'de',
        strings: {'Father\nDisplay Format': 'Vater\nAnzeigeformat'},
      },
    }
    const label = renderLabel(el, 'father_disp')
    expect(label.textContent).to.include('Vater Anzeigeformat')
    expect(label.querySelector('.help').textContent).to.equal('Father')
  })

  it('leaves out a help text that repeats the label', () => {
    const el = makeElement()
    el.optionsLabels = {compress_tree: 'Compress'}
    const label = renderLabel(el, 'compress_tree')
    expect(label.textContent).to.include('Compress')
    expect(label.querySelector('.help')).to.equal(null)
  })
})

describe('report texts', () => {
  it('collects the description, labels and help texts once each', () => {
    expect(
      reportTexts({
        description: 'Shows charts.',
        options_labels: {a: 'Birth year', b: 'Death year', c: ''},
        options_help: {
          a: ['', 'Include charts with indicated data.', ['True', 'False']],
          b: ['', 'Include charts with indicated data.', ['True', 'False']],
        },
      })
    ).to.deep.equal([
      'Shows charts.',
      'Birth year',
      'Death year',
      'Include charts with indicated data.',
    ])
  })

  it('collects the choices that come from Gramps, but no data', () => {
    expect(
      reportTexts({
        options_help: {
          papero: ['=number', '', ['0\tPortrait', '1\tLandscape']],
          arrow: ['', '', ['d\t\tDescendants <- Ancestors']],
          place_format: ['', '', ['-1\tDefault']],
          structure: ['', '', ['by lineage\tshow people by lineage']],
          country: ['', '', ['0\t']],
          papers: ['=name', '', ['Letter', 'A4']],
          pid: ['', '', ['I0001\tWhite, ', 'I0002\tSmith, Anna']],
          family_id: ['', '', ['F0001:\tSmith, John, Doe, Jane']],
          tag: ['', '', ['ToDo\t\tToDo']],
          width: ['', '', 'A number'],
        },
      })
    ).to.deep.equal([
      'Portrait',
      'Landscape',
      'Descendants <- Ancestors',
      'Default',
      'show people by lineage',
    ])
  })

  it('returns nothing for a report without texts', () => {
    expect(reportTexts({})).to.deep.equal([])
  })
})

describe('translated report texts', () => {
  it('shows the translations loaded with the report', () => {
    const el = makeElement()
    el.optionsLabels = {compress_tree: 'Compress tree'}
    el.strings = {'Compress tree': 'Baum verdichten', Compress: 'Verdichten'}
    const container = document.createElement('div')
    render(el._label('compress_tree'), container)
    expect(container.textContent).to.contain('Baum verdichten')
    expect(container.textContent).to.contain('Verdichten')
  })

  it('translates the choices and updates the selected one', async () => {
    const el = makeElement()
    el.appState = {i18n: {strings: {}, lang: 'de'}}
    el.optionsDict = {papero: 1}
    el.optionsHelp = {papero: ['', 'Orientation', ['0\tPortrait', '1\tWide']]}
    document.body.appendChild(el)
    await el.updateComplete
    const select = el.renderRoot.querySelector('md-filled-select')
    const refresh = vi.fn()
    select.updateValueAndDisplayText = refresh
    el.strings = {Portrait: 'Hochformat', Wide: 'Breit'}
    await el.updateComplete
    expect(
      [...select.querySelectorAll('[slot=headline]')].map(i => i.textContent)
    ).to.deep.equal(['Hochformat', 'Breit'])
    expect(refresh).toHaveBeenCalled()
    el.remove()
  })
})
