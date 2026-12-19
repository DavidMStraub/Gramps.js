import {describe, it, expect, afterEach, vi} from 'vitest'
import '../../src/views/GrampsjsViewReport.js'

const report = {
  id: 'test_report',
  name: 'Test report',
  description: 'Shows charts.',
  options_dict: {},
  options_help: {},
  options_labels: {},
}

async function flush(view) {
  await new Promise(resolve => {
    setTimeout(resolve)
  })
  await view.updateComplete
}

async function openReport(apiPost) {
  const view = document.createElement('grampsjs-view-report')
  view.appState = {
    i18n: {strings: {}, lang: 'de'},
    permissions: {},
    settings: {},
    apiGet: vi.fn(async () => ({data: report})),
    apiPost,
  }
  view.reportId = report.id
  view.active = true
  document.body.appendChild(view)
  await flush(view)
  return view
}

async function reopen(view) {
  view.active = false
  await flush(view)
  view.active = true
  await flush(view)
}

const description = view =>
  view.renderRoot.querySelector('.description').textContent.trim()

const translated = {
  data: [{original: 'Shows charts.', translation: 'Zeigt Diagramme.'}],
}

describe('translations of the report texts', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('are loaded again on the next visit after a failed request', async () => {
    const apiPost = vi
      .fn()
      .mockResolvedValueOnce({error: 'Network error'})
      .mockResolvedValueOnce(translated)
    const view = await openReport(apiPost)
    expect(description(view)).to.equal('Shows charts.')

    // other state changes do not repeat the failed request
    view.appState = {...view.appState}
    await flush(view)
    expect(apiPost).toHaveBeenCalledTimes(1)

    await reopen(view)
    expect(apiPost).toHaveBeenCalledTimes(2)
    expect(description(view)).to.equal('Zeigt Diagramme.')
  })

  it('are not loaded again after a successful request', async () => {
    const apiPost = vi.fn().mockResolvedValue(translated)
    const view = await openReport(apiPost)
    await reopen(view)
    expect(apiPost).toHaveBeenCalledTimes(1)
    expect(description(view)).to.equal('Zeigt Diagramme.')
  })
})
