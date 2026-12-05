import {describe, it, expect, vi} from 'vitest'
import '../../src/components/GrampsjsFormNewCitation.js'
import '../../src/components/GrampsjsFormSelectObject.js'
import {GrampsjsFormNewMedia} from '../../src/components/GrampsjsFormNewMedia.js'
import {GrampsjsFormNewPerson} from '../../src/components/GrampsjsFormNewPerson.js'
import {GrampsjsFormNewSource} from '../../src/components/GrampsjsFormNewSource.js'
import {GrampsjsViewNewCitation} from '../../src/views/GrampsjsViewNewCitation.js'
import {GrampsjsViewNewPerson} from '../../src/views/GrampsjsViewNewPerson.js'
import {GrampsjsViewNewSource} from '../../src/views/GrampsjsViewNewSource.js'

const formDataEvent = (id, detail) => ({
  composedPath: () => [{id}],
  detail,
  preventDefault: () => {},
  stopPropagation: () => {},
})

const makeElement = element => {
  element.createRenderRoot()
  return element
}

describe('new object forms: gallery', () => {
  it('maps selected media to media references in a dialog form', () => {
    const form = makeElement(
      document.createElement('grampsjs-form-new-citation')
    )

    form._handleFormData(
      formDataEvent('object-media-list', {data: ['media-1', 'media-2']})
    )

    expect(form.data.media_list).toEqual([
      {_class: 'MediaRef', ref: 'media-1'},
      {_class: 'MediaRef', ref: 'media-2'},
    ])
  })

  it('maps selected media to media references in a view', () => {
    const view = makeElement(new GrampsjsViewNewCitation())

    view._handleFormData(formDataEvent('object-media-list', {data: ['m']}))

    expect(view.data.media_list).toEqual([{_class: 'MediaRef', ref: 'm'}])
  })

  it('clears the gallery when all media are removed', () => {
    const form = makeElement(new GrampsjsFormNewSource())
    form._handleFormData(formDataEvent('object-media-list', {data: ['m']}))

    form._handleFormData(formDataEvent('object-media-list', {data: []}))

    expect(form.data.media_list).toEqual([])
  })

  it('keeps the gallery on the person, not on birth and death', () => {
    const view = makeElement(new GrampsjsViewNewPerson())
    view.data = {
      _class: 'Person',
      media_list: [{_class: 'MediaRef', ref: 'm'}],
      birth: {place: 'place-1'},
      death: {place: 'place-2'},
    }

    const [person, birth, death] = view._processedData()

    expect(person.media_list).toEqual([{_class: 'MediaRef', ref: 'm'}])
    expect(birth).not.toHaveProperty('media_list')
    expect(death).not.toHaveProperty('media_list')
  })
})

describe('new object views: creating media', () => {
  it('is offered in the New Person and New Source views', () => {
    expect(new GrampsjsViewNewPerson().allowNewMedia).toBe(true)
    expect(new GrampsjsViewNewSource().allowNewMedia).toBe(true)
  })

  it('is not offered in the person and source dialogs', () => {
    expect(new GrampsjsFormNewPerson().allowNewMedia).toBe(false)
    expect(new GrampsjsFormNewSource().allowNewMedia).toBe(false)
  })
})

describe('new media form: validity', () => {
  it('needs a file', () => {
    const form = makeElement(new GrampsjsFormNewMedia())
    const upload = document.createElement('div')
    upload.id = 'upload'
    form.shadowRoot.appendChild(upload)

    form.checkFormValidity()
    expect(form.isValid).toBe(false)

    upload.file = new File(['x'], 'photo.jpg')
    form.checkFormValidity()
    expect(form.isValid).toBe(true)
  })
})

describe('new media form: upload', () => {
  const makeForm = (apiPost, apiPut) => {
    const form = makeElement(new GrampsjsFormNewMedia())
    form.appState = {apiPost, apiPut}
    const upload = document.createElement('div')
    upload.id = 'upload'
    upload.file = new File(['x'], 'photo.jpg', {type: 'image/jpeg'})
    form.shadowRoot.appendChild(upload)
    return {form, upload}
  }

  const created = {_class: 'Media', handle: 'h1', gramps_id: 'O0001'}

  it('retries a failed metadata save without uploading again', async () => {
    const apiPost = vi.fn(async () => ({data: [{new: created}]}))
    const apiPut = vi
      .fn()
      .mockResolvedValueOnce({error: 'timeout'})
      .mockResolvedValueOnce({data: []})
    const {form} = makeForm(apiPost, apiPut)

    expect(await form.upload({desc: 'Wedding'})).toEqual({error: 'timeout'})
    expect(await form.upload({desc: 'Wedding'})).toEqual({
      data: {...created, desc: 'Wedding'},
    })

    expect(apiPost).toHaveBeenCalledOnce()
    expect(apiPut).toHaveBeenCalledTimes(2)
    expect(apiPut.mock.calls[1][0]).toBe('/api/media/h1')
  })

  it('uploads again when another file was chosen', async () => {
    const apiPost = vi.fn(async () => ({data: [{new: created}]}))
    const apiPut = vi
      .fn()
      .mockResolvedValueOnce({error: 'timeout'})
      .mockResolvedValueOnce({data: []})
    const {form, upload} = makeForm(apiPost, apiPut)

    await form.upload({desc: 'Wedding'})
    upload.file = new File(['y'], 'other.jpg', {type: 'image/jpeg'})
    await form.upload({desc: 'Wedding'})

    expect(apiPost).toHaveBeenCalledTimes(2)
  })
})

describe('object selector: new media', () => {
  const saveEvent = data => ({
    detail: {data},
    preventDefault: () => {},
    stopPropagation: () => {},
  })

  const makeSelector = upload => {
    const element = document.createElement('grampsjs-form-select-object')
    element.objectType = 'media'
    element.multiple = true
    element.allowNew = true
    element.appState = {permissions: {canAdd: true, canEdit: true}}
    // The save bails out when the selector was removed during the request.
    Object.defineProperty(element, 'isConnected', {value: true})
    Object.defineProperty(element, 'renderRoot', {
      value: {querySelector: () => ({upload})},
    })
    element._newObjectDialogOpen = true
    return element
  }

  it('offers creating media only with add and edit permission', () => {
    const selector = makeSelector()
    expect(selector._canCreate()).toBe(true)
    selector.appState = {permissions: {canAdd: false}}
    expect(selector._canCreate()).toBe(false)
  })

  it('does not offer creating media to contributors', () => {
    const selector = makeSelector()
    selector.appState = {permissions: {canAdd: true, canEdit: false}}
    expect(selector._canCreate()).toBe(false)
  })

  it('uploads the file and selects the new media object', async () => {
    const media = {_class: 'Media', handle: 'h1', gramps_id: 'O0001'}
    const upload = vi.fn(async data => ({data: {...media, ...data}}))
    const selector = makeSelector(upload)
    const changed = vi.fn()
    const dbChanged = vi.fn()
    selector.addEventListener('select-object:changed', changed)
    window.addEventListener('db:changed', dbChanged)

    await selector._handleNewObjectSave(saveEvent({desc: 'Wedding'}))
    window.removeEventListener('db:changed', dbChanged)

    expect(upload).toHaveBeenCalledWith({desc: 'Wedding'})
    expect(selector._newObjectDialogOpen).toBe(false)
    expect(selector.objects).toEqual([
      {object_type: 'media', handle: 'h1', object: {...media, desc: 'Wedding'}},
    ])
    expect(changed).toHaveBeenCalledOnce()
    expect(dbChanged).toHaveBeenCalledOnce()
  })

  it('keeps the dialog open when the upload fails', async () => {
    const selector = makeSelector(vi.fn(async () => ({error: 'too large'})))

    await selector._handleNewObjectSave(saveEvent({desc: 'Wedding'}))

    expect(selector._newObjectDialogOpen).toBe(true)
    expect(selector.objects).toEqual([])
    expect(selector._creatingObject).toBe(false)
  })
})
