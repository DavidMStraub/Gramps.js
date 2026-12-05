import {html} from 'lit'

import {GrampsjsObjectForm} from './GrampsjsObjectForm.js'
import {GrampsjsNewMediaMixin} from '../mixins/GrampsjsNewMediaMixin.js'

import './GrampsjsFormUpload.js'

import {fireEvent, emptyDate, fileWithMimeType} from '../util.js'

export class GrampsjsFormNewMedia extends GrampsjsNewMediaMixin(
  GrampsjsObjectForm
) {
  constructor() {
    super()
    this.data = {_class: 'Media'}
    // the chosen file and the media object created for it
    this._uploaded = null
  }

  renderForm() {
    return html`
      <h3 class="label">${this._('File')}</h3>
      <p>
        <grampsjs-form-upload
          preview
          id="upload"
          .appState="${this.appState}"
        ></grampsjs-form-upload>
      </p>

      ${super.renderForm()}
    `
  }

  get isValid() {
    return this.isFormValid
  }

  checkFormValidity() {
    const upload = this.shadowRoot.getElementById('upload')
    this.isFormValid = !!upload.file?.name
  }

  _handleFormData(e) {
    super._handleFormData(e)
    const originalTarget = e.composedPath()[0]
    if (originalTarget.id === 'date') {
      this.data = {...this.data, date: e.detail.data ?? emptyDate}
    }
    if (originalTarget.id === 'upload') {
      this.data = {
        ...this.data,
        desc: e.detail.data.name.replace(/\.[^/.]+$/, ''),
      }
    }
    this.checkFormValidity()
  }

  // Uploads the chosen file, then saves the form's metadata on the new media
  // object. A retry after a failed metadata save reuses the media object
  // created for the same file.
  async upload(submittedData) {
    const {file} = this.shadowRoot.getElementById('upload')
    if (this._uploaded?.file !== file) {
      const data = await this.appState.apiPost(
        '/api/media/',
        fileWithMimeType(file),
        {
          isJson: false,
          dbChanged: false,
        }
      )
      if ('error' in data) {
        fireEvent(this, 'grampsjs:error', {message: data.error})
        return {error: data.error}
      }
      this._uploaded = {file, media: data.data[0].new}
    }
    const finalData = {...this._uploaded.media, ...submittedData}
    const updateUrl = `/api/media/${finalData.handle}`
    const data = await this.appState.apiPut(updateUrl, finalData, {
      dbChanged: false,
    })
    if ('error' in data) {
      fireEvent(this, 'grampsjs:error', {message: data.error})
      return {error: data.error}
    }
    return {data: finalData}
  }
}

window.customElements.define('grampsjs-form-new-media', GrampsjsFormNewMedia)
