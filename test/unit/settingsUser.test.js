import {describe, it, expect, vi, afterEach} from 'vitest'
import * as api from '../../src/api.js'
import {GrampsjsOidcAccounts} from '../../src/components/GrampsjsOidcAccounts.js'
import {GrampsjsViewSettingsUser} from '../../src/views/GrampsjsViewSettingsUser.js'
import {SYMBOL_SET_DEFAULT, SYMBOL_SET_TEXT} from '../../src/symbols.js'

const makeElement = ({
  username,
  fullName,
  currentUsername = 'old-name',
  currentFullName = 'Old Full Name',
}) => {
  const element = new GrampsjsViewSettingsUser()
  const shadowRoot = element.createRenderRoot()
  const usernameField = document.createElement('input')
  const fullNameField = document.createElement('input')
  const apiPut = vi.fn().mockResolvedValue({data: {}})

  usernameField.id = 'change-username'
  usernameField.value = username
  fullNameField.id = 'change-full-name'
  fullNameField.value = fullName
  shadowRoot.append(usernameField, fullNameField)

  element.appState = {apiPut}
  element._userInfo = {name: currentUsername, full_name: currentFullName}
  element._fetchOwnUserDetails = vi.fn().mockResolvedValue()
  vi.spyOn(element, 'dispatchEvent')

  return {element, apiPut}
}

describe('user profile settings', () => {
  it('submits a changed username', async () => {
    const {element, apiPut} = makeElement({
      username: 'new-name',
      fullName: 'New Full Name',
    })

    await element._changeUsername()

    expect(apiPut).toHaveBeenCalledWith('/api/users/-/', {
      name_new: 'new-name',
    })
    expect(element.dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'grampsjs:notification',
        detail: {message: 'Username successfully updated'},
      })
    )
    expect(element._fetchOwnUserDetails).toHaveBeenCalledOnce()
  })

  it('does not submit an unchanged username', async () => {
    const {element, apiPut} = makeElement({
      username: ' old-name ',
      fullName: 'Updated Full Name',
    })

    await element._changeUsername()

    expect(apiPut).not.toHaveBeenCalled()
    expect(element._fetchOwnUserDetails).not.toHaveBeenCalled()
  })

  it('shows an error when the username is empty', async () => {
    const {element, apiPut} = makeElement({
      username: '   ',
      fullName: 'Old Full Name',
    })

    await element._changeUsername()

    expect(apiPut).not.toHaveBeenCalled()
    expect(element.dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'grampsjs:error',
        detail: {message: 'Username cannot be empty'},
      })
    )
    expect(element._fetchOwnUserDetails).not.toHaveBeenCalled()
  })

  it('submits a changed full name without resending the username', async () => {
    const {element, apiPut} = makeElement({
      username: 'old-name',
      fullName: 'Updated Full Name',
    })

    await element._changeFullName()

    expect(apiPut).toHaveBeenCalledWith('/api/users/-/', {
      full_name: 'Updated Full Name',
    })
    expect(element.dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'grampsjs:notification',
        detail: {message: 'Full name successfully updated'},
      })
    )
    expect(element._fetchOwnUserDetails).toHaveBeenCalledOnce()
  })

  it('does not submit an unchanged full name', async () => {
    const {element, apiPut} = makeElement({
      username: 'old-name',
      fullName: 'Old Full Name',
    })

    await element._changeFullName()

    expect(apiPut).not.toHaveBeenCalled()
    expect(element._fetchOwnUserDetails).not.toHaveBeenCalled()
  })

  it('shows a specific error when the username is already taken', async () => {
    const {element, apiPut} = makeElement({
      username: 'existing-name',
      fullName: 'Old Full Name',
    })
    apiPut.mockResolvedValue({
      error: 'Conflict',
      errorDetail: {status: 409},
    })

    await element._changeUsername()

    expect(element.error).toBe(true)
    expect(element._errorMessage).toBe('This user name is already in use')
    expect(element._fetchOwnUserDetails).not.toHaveBeenCalled()
  })
})

describe('password form visibility', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const localAuthDisabledFor = async config => {
    vi.spyOn(api, 'apiGetOIDCConfig').mockResolvedValue(config)
    const element = new GrampsjsViewSettingsUser()
    await element._fetchAuthConfig()
    return element._localAuthDisabled
  }

  it('hides the form when OIDC disables local auth', async () => {
    expect(
      await localAuthDisabledFor({enabled: true, disable_local_auth: true})
    ).toBe(true)
  })

  it('shows the form when local auth is enabled', async () => {
    expect(
      await localAuthDisabledFor({enabled: true, disable_local_auth: false})
    ).toBe(false)
  })

  it('shows the form when OIDC is off', async () => {
    expect(
      await localAuthDisabledFor({enabled: false, disable_local_auth: true})
    ).toBe(false)
  })

  it('shows the form when the config request fails', async () => {
    expect(await localAuthDisabledFor({error: 'Not Found'})).toBe(false)
  })
})

describe('identity provider hint', () => {
  it('reports the number of linked accounts', () => {
    const accounts = new GrampsjsOidcAccounts()
    vi.spyOn(accounts, 'dispatchEvent')
    accounts._accounts = [{id: 'a'}, {id: 'b'}]

    accounts.updated(new Map([['_accounts', []]]))

    expect(accounts.dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'oidc-accounts:changed',
        detail: {count: 2},
      })
    )
  })

  it('shows the hint while an account is linked', () => {
    const element = new GrampsjsViewSettingsUser()

    element._handleOidcAccountsChanged({detail: {count: 1}})
    expect(element._idpHint()).not.toBe('')

    element._handleOidcAccountsChanged({detail: {count: 0}})
    expect(element._idpHint()).toBe('')
  })
})

describe('genealogical symbols setting', () => {
  it('saves the selected symbol set', () => {
    const element = new GrampsjsViewSettingsUser()
    const updateSettings = vi.fn()
    element.appState = {settings: {}, updateSettings}

    element._handleSymbolsSelected({target: {value: SYMBOL_SET_TEXT}})

    expect(updateSettings).toHaveBeenCalledWith({symbolSet: SYMBOL_SET_TEXT})
  })

  it('falls back to the default set for an invalid value', () => {
    const element = new GrampsjsViewSettingsUser()
    const updateSettings = vi.fn()
    element.appState = {settings: {}, updateSettings}

    element._handleSymbolsSelected({target: {value: 'nonsense'}})

    expect(updateSettings).toHaveBeenCalledWith({symbolSet: SYMBOL_SET_DEFAULT})
  })
})

describe('account details', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const activate = element => {
    vi.spyOn(
      Object.getPrototypeOf(GrampsjsViewSettingsUser.prototype),
      'update'
    ).mockImplementation(() => {})
    element.renderRoot ??= element.createRenderRoot()
    element.active = true
    element.update(new Map([['active', false]]))
  }

  it('fetches the own user each time the view is shown', () => {
    const element = new GrampsjsViewSettingsUser()
    element.appState = {settings: {lang: 'en'}}
    element._fetchOwnUserDetails = vi.fn().mockResolvedValue()
    element._langLoading = true

    activate(element)
    activate(element)

    expect(element._fetchOwnUserDetails).toHaveBeenCalledTimes(2)
  })

  it('shows the person the account is linked to', async () => {
    const element = new GrampsjsViewSettingsUser()
    const person = {handle: 'H1', gramps_id: 'I0001'}
    element.appState = {
      apiGet: vi.fn(url =>
        Promise.resolve(
          url.startsWith('/api/users/')
            ? {data: {name: 'a', person_handle: 'H1'}}
            : {data: [person]}
        )
      ),
    }

    await element._fetchOwnUserDetails()
    await vi.waitFor(() => expect(element._person).toEqual(person))
  })

  it('ignores a person fetched for a link that changed meanwhile', async () => {
    const element = new GrampsjsViewSettingsUser()
    let resolvePeople
    element.appState = {
      apiGet: vi.fn(
        () =>
          new Promise(resolve => {
            resolvePeople = resolve
          })
      ),
    }
    element._userInfo = {person_handle: 'H1'}

    const pending = element._fetchPerson('H1')
    element._userInfo = {person_handle: 'H2'}
    resolvePeople({data: [{handle: 'H1', gramps_id: 'I0001'}]})
    await pending

    expect(element._person).toBeNull()
  })
})
