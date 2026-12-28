import {describe, it, expect, afterEach, vi} from 'vitest'
import {apiGetOIDCConfig} from '../../src/api.js'
import '../../src/components/GrampsjsFormUser.js'
import '../../src/components/GrampsjsUsers.js'
import '../../src/views/GrampsjsViewUserManagement.js'

vi.mock('../../src/api.js', async importActual => ({
  ...(await importActual()),
  apiGetOIDCConfig: vi.fn(),
}))

const i18n = {lang: 'de', strings: {}}
const mounted = []

async function mount(tag, props = {}) {
  const el = document.createElement(tag)
  Object.assign(el, {appState: {i18n}, ...props})
  document.body.appendChild(el)
  mounted.push(el)
  await el.updateComplete
  return el
}

afterEach(() => {
  mounted.splice(0).forEach(el => el.remove())
})

const users = [
  {name: 'owner', role: 4, email: 'owner@example.com'},
  {name: 'member', role: 1, email: 'member@example.com'},
  {name: 'nomail', role: 1, email: ''},
  {name: 'admin', role: 5, email: 'admin@example.com'},
]

describe('new user form', () => {
  const checkbox = el => el.shadowRoot.querySelector('md-checkbox')
  const password = el => el.shadowRoot.getElementById('password')

  it('offers a welcome e-mail in place of the password', async () => {
    const el = await mount('grampsjs-form-user', {
      newUser: true,
      canwelcome: true,
    })
    expect(checkbox(el).checked).toBe(true)
    expect(password(el)).toBeNull()
    expect(el.welcome).toBe(true)
  })

  it('asks for a password without the welcome e-mail', async () => {
    const el = await mount('grampsjs-form-user', {
      newUser: true,
      canwelcome: true,
    })
    checkbox(el).checked = false
    checkbox(el).dispatchEvent(new Event('change'))
    await el.updateComplete
    expect(password(el)).not.toBeNull()
    expect(el.welcome).toBe(false)
  })

  it('asks for a password when the server cannot send it', async () => {
    const el = await mount('grampsjs-form-user', {newUser: true})
    expect(checkbox(el)).toBeNull()
    expect(password(el)).not.toBeNull()
    expect(el.welcome).toBe(false)
  })

  it('has no welcome e-mail for existing users', async () => {
    const el = await mount('grampsjs-form-user', {
      canwelcome: true,
      data: users[1],
    })
    expect(checkbox(el)).toBeNull()
    expect(el.welcome).toBe(false)
  })
})

describe('users table', () => {
  // The add user dialog's form with `email` entered. happy-dom has no
  // validity for the text field, so whether the browser finds the address
  // valid is given as `valid`.
  async function addUserForm(el, email, valid) {
    el._handleAddClick()
    await el.updateComplete
    const form = el.shadowRoot.querySelector('grampsjs-form-user')
    await form.updateComplete
    form.data = {...form.data, name: 'new', email}
    form.isEmailValid = () => valid
    return form
  }

  // The users table with the menu of the user `name`
  async function userMenu(name, props = {}) {
    const el = await mount('grampsjs-users', {
      data: users,
      ownName: 'owner',
      canwelcome: true,
      ...props,
    })
    el._menuUser = name
    await el.updateComplete
    return el
  }
  const menuItem = (el, action) =>
    el.shadowRoot.querySelector(
      `#user-menu md-menu-item[data-action="${action}"]`
    )
  const welcomeItem = el => menuItem(el, 'welcome')

  it('sends a new welcome e-mail from the user menu', async () => {
    const el = await userMenu('member')
    const events = []
    el.addEventListener('user:welcome', e => events.push(e.detail))
    el._selectUserMenuItem(welcomeItem(el))
    expect(events).toEqual(['member'])
    expect(el.dialogContent).toBe('')
  })

  it('offers no welcome e-mail to the own user', async () => {
    expect(welcomeItem(await userMenu('owner'))).toBeNull()
  })

  it('offers no welcome e-mail without an e-mail address', async () => {
    expect(welcomeItem(await userMenu('nomail'))).toBeNull()
  })

  it('offers no welcome e-mail to users with a higher role', async () => {
    expect(welcomeItem(await userMenu('admin'))).toBeNull()
  })

  it('offers no welcome e-mail when the server cannot send it', async () => {
    const el = await userMenu('member', {canwelcome: false})
    expect(welcomeItem(el)).toBeNull()
  })

  it('offers to delete every user from the menu', async () => {
    const el = await userMenu('owner')
    el._selectUserMenuItem(menuItem(el, 'delete'))
    await el.updateComplete
    expect(el.shadowRoot.querySelector('md-dialog').textContent).toContain(
      'owner'
    )
  })

  it('keeps the account actions out of the edit dialog', async () => {
    const el = await userMenu('member')
    el._handleEditClick(null, 'member')
    await el.updateComplete
    const actions = el.shadowRoot.querySelector('md-dialog [slot="actions"]')
    expect(actions.children).toHaveLength(2)
  })

  it('offers the person link for new users', async () => {
    const el = await mount('grampsjs-users', {data: users, personlink: true})
    el._handleAddClick()
    await el.updateComplete
    const form = el.shadowRoot.querySelector('grampsjs-form-user')
    expect(form.personLink).toBe(true)
  })

  it('passes the choice of the new user form on', async () => {
    const el = await mount('grampsjs-users', {data: users, canwelcome: true})
    await addUserForm(el, 'new@example.com', true)
    const events = []
    el.addEventListener('user:added', e => events.push(e.detail))
    el._handleSave()
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({name: 'new', welcome: true})
  })

  it('keeps the new user form open without an e-mail address', async () => {
    const el = await mount('grampsjs-users', {data: users, canwelcome: true})
    el._handleAddClick()
    await el.updateComplete
    const form = el.shadowRoot.querySelector('grampsjs-form-user')
    await form.updateComplete
    form.data = {...form.data, name: 'new'}
    const added = []
    const errors = []
    el.addEventListener('user:added', e => added.push(e.detail))
    el.addEventListener('grampsjs:error', e => errors.push(e.detail.message))
    el._handleSave()
    expect(added).toEqual([])
    expect(errors).toEqual(['Invalid E-mail address'])
    expect(el.dialogContent).not.toBe('')
  })

  it('keeps the new user form open with a malformed e-mail address', async () => {
    const el = await mount('grampsjs-users', {data: users, canwelcome: true})
    await addUserForm(el, 'not-an-email', false)
    const added = []
    el.addEventListener('user:added', e => added.push(e.detail))
    el._handleSave()
    expect(added).toEqual([])
    expect(el.dialogContent).not.toBe('')
  })
})

describe('user management view', () => {
  function makeView(apiPost) {
    const view = document.createElement('grampsjs-view-user-management')
    view.appState = {i18n, apiPost}
    view._fetchUserData = vi.fn()
    view.errors = []
    view.notifications = []
    view.addEventListener('grampsjs:error', e =>
      view.errors.push(e.detail.message)
    )
    view.addEventListener('grampsjs:notification', e =>
      view.notifications.push(e.detail.message)
    )
    return view
  }

  const newUser = {
    name: 'new user',
    role: 1,
    email: 'new@example.com',
    full_name: 'New User',
    password: 'typed before ticking the box',
    welcome: true,
  }

  it('offers the welcome e-mail from API 3.27.0 with e-mail set up', () => {
    const view = makeView(vi.fn())
    view._localAuth = true
    view.dbInfo = {gramps_webapi: {version: '3.27.0'}, server: {email: true}}
    expect(view._canWelcome).toBe(true)
    view.dbInfo = {gramps_webapi: {version: '3.27.0'}, server: {email: false}}
    expect(view._canWelcome).toBe(false)
    view.dbInfo = {gramps_webapi: {version: '3.26.2'}, server: {email: true}}
    expect(view._canWelcome).toBe(false)
  })

  it('offers no welcome e-mail without local sign-in', () => {
    const view = makeView(vi.fn())
    view.dbInfo = {gramps_webapi: {version: '3.27.0'}, server: {email: true}}
    view._localAuth = false
    expect(view._canWelcome).toBe(false)
  })

  it.each([
    [{enabled: false}, true],
    [{enabled: true, disable_local_auth: false}, true],
    [{enabled: true, disable_local_auth: true}, false],
    [{error: 'Not found'}, false],
  ])('reads local sign-in from the config %o', async (config, expected) => {
    apiGetOIDCConfig.mockResolvedValueOnce(config)
    const view = makeView(vi.fn())
    await view._fetchAuthConfig()
    expect(view._localAuth).toBe(expected)
  })

  it('creates the user without a password, then sends the e-mail', async () => {
    const apiPost = vi.fn().mockResolvedValue({data: ''})
    const view = makeView(apiPost)
    view._handleUserAdded({detail: newUser})
    await vi.waitFor(() => expect(apiPost).toHaveBeenCalledTimes(2))
    expect(apiPost.mock.calls[0][0]).toBe('/api/users/')
    expect(apiPost.mock.calls[0][1]).toEqual([
      {
        name: 'new user',
        role: 1,
        email: 'new@example.com',
        full_name: 'New User',
      },
    ])
    expect(apiPost.mock.calls[1][0]).toBe(
      '/api/users/new%20user/welcome/?locale=de'
    )
    expect(apiPost.mock.calls[1][2]).toEqual({dbChanged: false})
    await vi.waitFor(() =>
      expect(view.notifications).toEqual(['Welcome e-mail sent'])
    )
    expect(view._fetchUserData).toHaveBeenCalled()
  })

  it('links the person once the user is created', async () => {
    const apiPost = vi.fn().mockResolvedValue({data: ''})
    const view = makeView(apiPost)
    view.appState.apiPut = vi.fn().mockResolvedValue({data: ''})
    await view._addUserWithWelcome({...newUser, person_handle: 'H1'})
    expect(view.appState.apiPut).toHaveBeenCalledWith(
      '/api/users/new%20user/',
      {person_handle: 'H1'}
    )
    expect(apiPost).toHaveBeenCalledTimes(2)
  })

  it('links the person of a user with a password', async () => {
    const apiPost = vi.fn().mockResolvedValue({data: ''})
    const view = makeView(apiPost)
    view.appState.apiPut = vi.fn().mockResolvedValue({data: ''})
    await view._addUser('new user', {password: 'x'}, 'H1')
    expect(view.appState.apiPut).toHaveBeenCalledWith(
      '/api/users/new%20user/',
      {person_handle: 'H1'}
    )
    expect(view._fetchUserData).toHaveBeenCalled()
  })

  it('reports a person link that failed, keeping the new user', async () => {
    const apiPost = vi.fn().mockResolvedValue({data: ''})
    const view = makeView(apiPost)
    view.appState.apiPut = vi.fn().mockResolvedValue({error: 'Not found'})
    await view._addUser('new user', {password: 'x'}, 'H1')
    expect(view.errors).toEqual(['Not found'])
    expect(view._fetchUserData).toHaveBeenCalled()
  })

  it('shows the last reload of the list, even if an earlier one answers last', async () => {
    const answers = []
    const view = document.createElement('grampsjs-view-user-management')
    view.appState = {
      i18n,
      apiGet: () => new Promise(resolve => answers.push(resolve)),
    }
    view._fetchUserData()
    view._fetchUserData()
    const linked = [{name: 'new', person_handle: 'H1'}]
    answers[1]({data: linked})
    await vi.waitFor(() => expect(view.userData).toEqual(linked))
    answers[0]({data: [{name: 'new', person_handle: null}]})
    await new Promise(resolve => setTimeout(resolve))
    expect(view.userData).toEqual(linked)
  })

  it('makes no second request without a person', async () => {
    const apiPost = vi.fn().mockResolvedValue({data: ''})
    const view = makeView(apiPost)
    view.appState.apiPut = vi.fn()
    await view._addUser('new user', {password: 'x'}, null)
    expect(view.appState.apiPut).not.toHaveBeenCalled()
  })

  it('sends no e-mail if the user could not be created', async () => {
    const apiPost = vi.fn().mockResolvedValue({error: 'User already exists'})
    const view = makeView(apiPost)
    await view._addUserWithWelcome(newUser)
    expect(apiPost).toHaveBeenCalledTimes(1)
    expect(view.errors).toEqual(['User already exists'])
  })

  it('reports a welcome e-mail that could not be sent', async () => {
    const apiPost = vi.fn().mockResolvedValue({error: 'No e-mail address'})
    const view = makeView(apiPost)
    await view._sendWelcome('member')
    expect(view.errors).toEqual(['No e-mail address'])
    expect(view.notifications).toEqual([])
  })

  it('creates users with a password as before', async () => {
    const apiPost = vi.fn().mockResolvedValue({data: ''})
    const view = makeView(apiPost)
    view._handleUserAdded({detail: {...newUser, welcome: false}})
    await vi.waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1))
    expect(apiPost.mock.calls[0][0]).toBe('/api/users/new user/')
    expect(apiPost.mock.calls[0][1].password).toBe(
      'typed before ticking the box'
    )
  })
})
