import {describe, it, expect, afterEach} from 'vitest'
import '../../src/components/GrampsjsAppBar.js'
import {GrampsjsViewObject} from '../../src/views/GrampsjsViewObject.js'
import {fireEvent} from '../../src/util.js'

customElements.define('test-view-object', class extends GrampsjsViewObject {})

const appState = {
  i18n: {lang: 'en', strings: {}},
  path: {page: 'family'},
  permissions: {canEdit: true},
  frontendConfig: {},
}

const mounted = []

async function mountAppBar() {
  const el = document.createElement('grampsjs-app-bar')
  el.appState = appState
  document.body.appendChild(el)
  mounted.push(el)
  await el.updateComplete
  return el
}

afterEach(() => {
  mounted.splice(0).forEach(el => el.remove())
})

const label = el =>
  el.shadowRoot.querySelector('#button-delete').getAttribute('aria-label')
const tooltip = el =>
  el.shadowRoot.querySelector('grampsjs-tooltip[for="button-delete"]').content

describe('delete button in the app bar', () => {
  it('names the type of the object being edited', async () => {
    const el = await mountAppBar()
    const view = document.createElement('test-view-object')
    view.appState = appState
    view._className = 'family'
    view.addEventListener('edit-mode:on', e =>
      fireEvent(window, 'edit-mode:on', e.detail)
    )
    view._activateEditMode()
    await el.updateComplete
    expect(label(el)).toBe('Delete Family')
    expect(tooltip(el)).toBe('Delete Family')
  })

  it('says only Delete for a view that does not name its object', async () => {
    const el = await mountAppBar()
    fireEvent(window, 'edit-mode:on', {title: 'Edit'})
    await el.updateComplete
    expect(label(el)).toBe('Delete')
    expect(tooltip(el)).toBe('Delete')
  })
})
