import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest'
import {GrampsJs} from '../../src/GrampsJs.js'
import {
  adminUsersUrl,
  canUseConsole,
  isConsolePage,
  treeActions,
  treesWithOwners,
} from '../../src/adminConsole.js'
import {
  filterTrees,
  statusRule,
  treeFilterDefinitions,
} from '../../src/treeFilters.js'
import {
  LOADING_STATE_INITIAL,
  LOADING_STATE_NO_TREE,
  LOADING_STATE_UNAUTHORIZED_NOCONNECTION,
} from '../../src/routing.js'

if (!customElements.get('gramps-js')) {
  customElements.define('gramps-js', GrampsJs)
}

const signIn = claims =>
  localStorage.setItem(
    'access_token',
    `header.${btoa(JSON.stringify(claims))}.signature`
  )

const ADMIN = {permissions: ['ViewOtherTree']}
const TREES = [
  {id: 'id-smith', name: 'Smith', enabled: true, usage_people: 1234},
  {id: 'id-jones', name: 'Jones', enabled: false, usage_people: null},
]
const USERS = [
  {name: 'ann', full_name: 'Ann Smith', role: 4, tree: 'id-smith'},
  {name: 'bob', role: 1, tree: 'id-jones'},
  {name: 'root', role: 5, tree: null},
]

const mounted = []

async function mount(tag, props) {
  const el = Object.assign(document.createElement(tag), props)
  document.body.appendChild(el)
  mounted.push(el)
  await el.updateComplete
  return el
}

const settle = () =>
  new Promise(resolve => {
    setTimeout(resolve, 0)
  })

beforeEach(() => localStorage.clear())

afterEach(() => {
  mounted.splice(0).forEach(el => el.remove())
  vi.restoreAllMocks()
})

describe('canUseConsole', () => {
  const permissions = {canViewOtherTree: true}

  it('is for site admins only', () => {
    const dbInfo = {server: {multi_tree: true}}
    expect(canUseConsole({permissions, dbInfo})).toBe(true)
    expect(canUseConsole({permissions: {}, dbInfo})).toBe(false)
  })

  it('is for multi-tree servers only', () => {
    const dbInfo = {server: {multi_tree: false}}
    expect(canUseConsole({permissions, dbInfo})).toBe(false)
  })

  it('needs no metadata for an admin without a tree', () => {
    signIn(ADMIN)
    expect(canUseConsole({permissions, dbInfo: {}})).toBe(true)
    signIn({...ADMIN, tree: 'id-smith'})
    expect(canUseConsole({permissions, dbInfo: {}})).toBe(false)
  })
})

describe('adminUsersUrl', () => {
  const dbInfo = version => ({gramps_webapi: {version}})

  it('skips the linked people where the API can', () => {
    expect(adminUsersUrl(dbInfo('3.28.0'))).toBe(
      '/api/users/?check_person_links=false'
    )
    expect(adminUsersUrl(dbInfo('3.28.0'), {tree: 'a'})).toBe(
      '/api/users/?tree=a&check_person_links=false'
    )
    // these refuse unknown parameters
    expect(adminUsersUrl(dbInfo('3.27.4'), {tree: 'a'})).toBe(
      '/api/users/?tree=a'
    )
    expect(adminUsersUrl({})).toBe('/api/users/')
  })
})

describe('isConsolePage', () => {
  const appState = (page, pageId) => ({
    path: {page, pageId},
    permissions: {canViewOtherTree: true},
    dbInfo: {},
  })

  it('includes the own settings of an admin without a tree', () => {
    signIn(ADMIN)
    expect(isConsolePage(appState('settings', 'user'))).toBe(true)
    signIn({...ADMIN, tree: 'id-smith'})
    expect(isConsolePage(appState('settings', 'user'))).toBe(false)
    expect(isConsolePage(appState('admin', 'users'))).toBe(true)
  })
})

describe('trees', () => {
  it('get their owners, but not admins without a tree', () => {
    const admin = {name: 'eve', role: 5, tree: 'id-jones'}
    expect(
      treesWithOwners(TREES, [...USERS, admin]).map(tree => tree.owners)
    ).toEqual([['Ann Smith'], ['eve']])
  })

  const names = trees => trees.map(tree => tree.name)

  it('are found by name, ID and owner', () => {
    const trees = treesWithOwners(
      TREES.map(tree => ({...tree, enabled: true})),
      USERS
    )
    const find = text => names(filterTrees(trees, text).shown)
    expect(find(' JONES')).toEqual(['Jones'])
    expect(find('id-smith')).toEqual(['Smith'])
    expect(find('ann')).toEqual(['Smith'])
    expect(find('')).toEqual(['Smith', 'Jones'])
  })

  it('are hidden when disabled, and counted if they match', () => {
    const trees = treesWithOwners(TREES, USERS)
    expect(names(filterTrees(trees).shown)).toEqual(['Smith'])
    expect(filterTrees(trees).hidden).toBe(1)
    expect(filterTrees(trees, 'jones')).toEqual({shown: [], hidden: 1})
    expect(filterTrees(trees, 'smith').hidden).toBe(0)
  })

  it('are shown by the checked statuses', () => {
    const only = filterTrees(TREES, '', [statusRule('disabled')])
    expect(names(only.shown)).toEqual(['Jones'])
    // the user asked for them only, so the others are not reported
    expect(only.hidden).toBe(0)
    const both = [statusRule('enabled'), statusRule('disabled')]
    expect(filterTrees(TREES, '', both).shown).toHaveLength(2)
  })

  it('are found by what needs attention', () => {
    const [, attention] = treeFilterDefinitions(s => s)
    const [owner, limit] = attention.entries.map(entry => entry.rule)
    const trees = [
      {name: 'fine', owners: ['a'], usage_people: 89, quota_people: 100},
      {name: 'orphan', owners: []},
      {name: 'loading'},
      {name: 'people', owners: ['a'], usage_people: 90, quota_people: 100},
      {name: 'media', owners: ['a'], usage_media: 11, quota_media: 10},
    ]
    const find = (...rules) => names(filterTrees(trees, '', rules).shown)
    expect(find(owner)).toEqual(['orphan'])
    expect(find(limit)).toEqual(['people', 'media'])
    expect(find(owner, limit)).toEqual(['orphan', 'people', 'media'])
  })
})

describe('treeActions', () => {
  const [enabled, disabled] = TREES

  it('do not let an admin lock themselves out', () => {
    signIn({...ADMIN, tree: enabled.id})
    expect(treeActions(enabled)).toEqual(['edit'])
    expect(treeActions({...enabled, id: 'other'})).toEqual(['edit', 'disable'])
    signIn(ADMIN)
    expect(treeActions(enabled)).toEqual(['edit', 'own', 'disable'])
    // whoever joined it could not sign in again
    expect(treeActions(disabled)).toEqual(['edit', 'enable'])
  })
})

describe('startup without a tree', () => {
  function makeApp(result) {
    const app = document.createElement('gramps-js')
    app.appState = {
      ...app.appState,
      auth: {refreshToken: 'token'},
      apiGet: vi.fn().mockResolvedValue(result),
    }
    return app
  }

  it('shows an admin the console and asks for no tree data', async () => {
    signIn(ADMIN)
    const app = makeApp({data: {server: {multi_tree: true}}})
    app._loadDbInfo()
    expect(app.loadingState).toBe(LOADING_STATE_NO_TREE)
    await settle()
    expect(app.appState.apiGet.mock.calls).toEqual([['/api/metadata/server/']])
    expect(app.loadingState).toBe(LOADING_STATE_NO_TREE)
    expect(app.appState.dbInfo.server.multi_tree).toBe(true)
  })

  it('keeps the console on servers without the endpoint', async () => {
    signIn(ADMIN)
    const app = makeApp({error: 'Not found', errorDetail: {status: 404}})
    app._loadDbInfo()
    await settle()
    expect(app.loadingState).toBe(LOADING_STATE_NO_TREE)
  })

  it('reports a missing connection', async () => {
    signIn(ADMIN)
    const app = makeApp({error: 'Network error'})
    app._loadDbInfo()
    await settle()
    expect(app.loadingState).toBe(LOADING_STATE_UNAUTHORIZED_NOCONNECTION)
  })

  it('opens the tree the admin has been given meanwhile', async () => {
    signIn(ADMIN)
    const app = makeApp()
    app.appState.apiGet = vi.fn(async endpoint => {
      if (endpoint === '/api/metadata/server/') {
        signIn({...ADMIN, tree: 'id-smith'})
        return {data: {}}
      }
      return new Promise(() => {})
    })
    app._loadDbInfo()
    await settle()
    expect(app.loadingState).toBe(LOADING_STATE_INITIAL)
    expect(app.appState.apiGet).toHaveBeenLastCalledWith('/api/metadata/')
  })

  it('goes on to the metadata for everyone else', () => {
    signIn({permissions: []})
    const app = Object.create(GrampsJs.prototype)
    const apiGet = vi.fn().mockReturnValue(new Promise(() => {}))
    Object.defineProperty(app, 'appState', {value: {apiGet}})
    app._loadDbInfo()
    expect(apiGet).toHaveBeenCalledWith('/api/metadata/')
  })
})

describe('tree list', () => {
  const makeAppState = ({trees = TREES, users = {data: USERS}} = {}) => ({
    i18n: {strings: {}, lang: 'en'},
    apiGet: vi.fn(async url =>
      url.startsWith('/api/trees/') ? {data: trees} : users
    ),
    apiPost: vi.fn().mockResolvedValue({data: {id: 'new'}}),
    apiPut: vi.fn().mockResolvedValue({data: {}}),
    refreshTokenIfNeeded: vi.fn().mockResolvedValue(),
  })

  async function mountList(appState) {
    const el = await mount('grampsjs-view-admin-trees', {
      active: true,
      appState,
    })
    await settle()
    await el.updateComplete
    return el
  }

  const dialogOf = async el => {
    const dialog = el.renderRoot.querySelector('grampsjs-create-tree-dialog')
    await dialog.updateComplete
    // happens in the browser only
    const inner = dialog.renderRoot.querySelector('md-dialog')
    inner.show = vi.fn()
    inner.close = vi.fn()
    return dialog
  }

  const rowsOf = el => el.renderRoot.querySelector('grampsjs-table').data

  const click = (el, selector) => el.renderRoot.querySelector(selector).click()

  it('lists the trees with their owners', async () => {
    const el = await mountList(makeAppState())
    expect(rowsOf(el).map(([{tree}, owners]) => [tree.name, owners])).toEqual([
      ['Smith', ['Ann Smith']],
    ])
  })

  it('shows the ID of a tree', async () => {
    const el = await mountList(makeAppState())
    const table = el.renderRoot.querySelector('grampsjs-table')
    await table.updateComplete
    const text = table.renderRoot.querySelector('tbody').textContent
    expect(text).toContain('id-smith')
  })

  it('shows disabled trees on request, with their status', async () => {
    const el = await mountList(makeAppState())
    expect(rowsOf(el)[0]).toHaveLength(5)
    click(el, '.hidden-trees md-text-button')
    await el.updateComplete
    expect(rowsOf(el).map(row => [row[0].tree.name, row[4]])).toEqual([
      ['Jones', 'Disabled'],
      ['Smith', ''],
    ])
    expect(el.renderRoot.querySelector('.hidden-trees')).toBeNull()
  })

  it('shows the trees before the owners are known', async () => {
    const appState = makeAppState()
    const {apiGet} = appState
    let sendUsers
    appState.apiGet = vi.fn(url =>
      url.startsWith('/api/users/')
        ? new Promise(resolve => {
            sendUsers = resolve
          })
        : apiGet(url)
    )
    const el = await mountList(appState)
    expect(rowsOf(el)[0][1]).toBeUndefined()
    // an owner can still turn out to match
    const search = async text => {
      el._search = text
      await el.updateComplete
      return el.renderRoot.textContent.includes('No matching family trees.')
    }
    expect(await search('nobody')).toBe(false)
    await search('')
    sendUsers({data: USERS})
    await settle()
    await el.updateComplete
    expect(rowsOf(el)[0][1]).toEqual(['Ann Smith'])
    expect(await search('nobody')).toBe(true)
  })

  it('does not claim missing owners when users cannot be loaded', async () => {
    const el = await mountList(makeAppState({users: {error: 'Forbidden'}}))
    expect(rowsOf(el)[0][1]).toBeUndefined()
  })

  // the menu of the row of a tree
  async function menuOf(el, tree) {
    el._menuTree = tree
    await el.updateComplete
    return [...el.renderRoot.querySelectorAll('md-menu-item')].map(
      item => item.dataset.action
    )
  }

  it('offers what can be done with a tree', async () => {
    signIn({...ADMIN, tree: 'id-own'})
    const el = await mountList(makeAppState())
    expect(await menuOf(el, TREES[0])).toEqual(['edit', 'disable'])
    expect(await menuOf(el, TREES[1])).toEqual(['edit', 'enable'])
    // disabling it would lock the admin out
    expect(await menuOf(el, {id: 'id-own', name: 'Own'})).toEqual(['edit'])
  })

  it('opens the page of a new tree, where it can get an owner', async () => {
    signIn({...ADMIN, tree: 'id-smith'})
    const el = await mountList(makeAppState())
    const nav = vi.fn()
    el.addEventListener('nav', nav)
    const dialog = await dialogOf(el)
    dialog.show()
    dialog._name = 'Miller'
    await dialog._submit()
    expect(nav.mock.calls[0][0].detail.path).toBe('admin/trees/new')
  })

  it('requires a choice for the first tree', async () => {
    signIn(ADMIN)
    const el = await mountList(makeAppState({trees: []}))
    expect(el.renderRoot.querySelector('grampsjs-table')).toBeNull()
    const dialog = await dialogOf(el)
    dialog.show()
    dialog._name = 'Smith'
    expect(dialog._isValid).toBe(false)
    dialog._own = false
    expect(dialog._isValid).toBe(true)
  })

  it('makes a tree the own one only when chosen', async () => {
    signIn(ADMIN)
    const appState = makeAppState()
    const el = await mountList(appState)
    const joined = vi.fn()
    el.addEventListener('tree:joined', joined)
    const dialog = await dialogOf(el)

    dialog.show()
    dialog._name = ' Miller '
    await dialog._submit()
    expect(appState.apiPost.mock.calls[0][1]).toEqual({name: 'Miller'})
    expect(appState.apiPut).not.toHaveBeenCalled()
    expect(joined).not.toHaveBeenCalled()

    dialog.show()
    dialog._name = 'Miller'
    dialog._own = true
    await dialog._submit()
    expect(appState.apiPut).toHaveBeenCalledOnce()
    expect(joined).toHaveBeenCalledOnce()
  })

  it('does not offer an admin with a tree to change to the new one', async () => {
    signIn({...ADMIN, tree: 'id-smith'})
    const el = await mountList(makeAppState())
    const dialog = await dialogOf(el)
    expect(dialog.canOwn).toBe(false)
    expect(dialog.renderRoot.querySelector('md-checkbox, md-radio')).toBeNull()
  })
})

describe('tree actions', () => {
  const appState = () => ({
    i18n: {strings: {}, lang: 'en'},
    apiPost: vi.fn().mockResolvedValue({data: {}}),
    apiPut: vi.fn().mockResolvedValue({data: {}}),
    refreshTokenIfNeeded: vi.fn().mockResolvedValue(),
  })

  async function mountActions(state = appState()) {
    const el = await mount('grampsjs-tree-actions', {appState: state})
    const dialog = el.renderRoot.querySelector('md-dialog')
    dialog.show = vi.fn()
    dialog.close = vi.fn()
    const events = []
    ;['tree:changed', 'tree:joined', 'grampsjs:error'].forEach(name =>
      el.addEventListener(name, () => events.push(name))
    )
    const confirm = async () => {
      await el.updateComplete
      el.renderRoot.querySelector('md-filled-button').click()
      await settle()
    }
    return {el, state, dialog, events, confirm}
  }

  const TREE = {id: 'id-smith', name: 'Smith', quota_media: 5e9}

  it('saves only what was changed', async () => {
    const {el, state, events, confirm} = await mountActions()
    el.edit(TREE)
    expect(el._fields).toEqual({name: 'Smith', people: '', media: '5', ai: ''})
    el._fields = {...el._fields, media: '1.5', people: '100'}
    await confirm()
    expect(state.apiPut).toHaveBeenCalledWith(
      '/api/trees/id-smith',
      {quota_people: 100, quota_media: 1.5e9},
      {dbChanged: false}
    )
    expect(events).toEqual(['tree:changed'])
  })

  it('refuses what the API cannot do', async () => {
    const {el} = await mountActions()
    el.edit(TREE)
    const changesWith = fields => {
      el._fields = {...el._initialFields(TREE), ...fields}
      return el._changes
    }
    expect(changesWith({})).toEqual({})
    expect(changesWith({name: ' '})).toBeNull()
    // removing a limit
    expect(changesWith({media: ''})).toBeNull()
    expect(changesWith({people: '1.5'})).toBeNull()
    expect(changesWith({people: '-1'})).toBeNull()
  })

  it('removes limits and sets the one for AI since API 3.28', async () => {
    const dbInfo = {gramps_webapi: {version: '3.28.0'}, server: {chat: true}}
    const {el, state, confirm} = await mountActions({...appState(), dbInfo})
    el.edit(TREE)
    await el.updateComplete
    expect(el.renderRoot.getElementById('ai')).not.toBeNull()
    el._fields = {...el._fields, media: '', ai: '0'}
    await confirm()
    expect(state.apiPut.mock.calls[0][1]).toEqual({
      quota_media: null,
      quota_ai: 0,
    })
  })

  it('has no field for AI before', async () => {
    const dbInfo = {gramps_webapi: {version: '3.27.4'}, server: {chat: true}}
    const {el} = await mountActions({...appState(), dbInfo})
    el.edit(TREE)
    await el.updateComplete
    expect(el.renderRoot.getElementById('ai')).toBeNull()
  })

  it('disables a tree once confirmed, and enables it at once', async () => {
    const {el, state, dialog, events, confirm} = await mountActions()
    el.disable(TREE)
    expect(state.apiPost).not.toHaveBeenCalled()
    await confirm()
    expect(state.apiPost.mock.calls[0][0]).toBe('/api/trees/id-smith/disable')
    expect(dialog.close).toHaveBeenCalledOnce()
    await el.enable(TREE)
    expect(state.apiPost.mock.calls[1][0]).toBe('/api/trees/id-smith/enable')
    expect(events).toEqual(['tree:changed', 'tree:changed'])
  })

  it('keeps the dialog open with the error', async () => {
    const state = appState()
    state.apiPost.mockResolvedValue({error: 'Forbidden'})
    const {el, dialog, events, confirm} = await mountActions(state)
    el.disable(TREE)
    await confirm()
    await el.updateComplete
    expect(dialog.close).not.toHaveBeenCalled()
    expect(el.renderRoot.querySelector('.error').textContent).toBe('Forbidden')
    expect(events).toEqual([])
  })

  it('makes a tree the own one', async () => {
    const {el, state, events, confirm} = await mountActions()
    el.own(TREE)
    await confirm()
    expect(state.apiPut.mock.calls[0].slice(0, 2)).toEqual([
      '/api/users/-/',
      {tree: 'id-smith'},
    ])
    expect(state.refreshTokenIfNeeded).toHaveBeenCalledWith(true)
    expect(events).toEqual(['tree:joined'])
  })
})

describe('tree page', () => {
  const makeAppState = tree => ({
    i18n: {strings: {}, lang: 'en'},
    dbInfo: {server: {multi_tree: true}},
    permissions: {},
    auth: {claims: {}},
    settings: {},
    apiGet: vi.fn(async url => {
      if (url.startsWith('/api/trees/')) return {data: tree}
      return {
        data: url.startsWith('/api/users/?')
          ? USERS.filter(user => user.tree === tree.id)
          : {name: 'root'},
      }
    }),
    apiPost: vi.fn().mockResolvedValue({data: {}}),
  })

  async function mountPage(tree) {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({}),
    })
    const appState = makeAppState(tree)
    const el = await mount('grampsjs-view-admin-tree', {
      active: true,
      treeId: tree.id,
      appState,
    })
    await settle()
    await el.updateComplete
    await settle()
    const users = el.renderRoot.querySelector('grampsjs-view-admin-users')
    await users.updateComplete
    return {el, users, appState}
  }

  const buttonsOf = el =>
    ['own', 'enable', 'disable'].filter(id => el.renderRoot.getElementById(id))

  it('offers what fits the tree and the admin', async () => {
    signIn(ADMIN)
    expect(buttonsOf((await mountPage(TREES[0])).el)).toEqual([
      'own',
      'disable',
    ])
    // whoever joins a disabled tree cannot sign in again
    expect(buttonsOf((await mountPage(TREES[1])).el)).toEqual(['enable'])
    signIn({...ADMIN, tree: 'id-smith'})
    expect(buttonsOf((await mountPage(TREES[0])).el)).toEqual([])
  })

  it('shows and adds users of this tree only', async () => {
    signIn(ADMIN)
    const {users, appState} = await mountPage(TREES[1])
    expect(users.userData.map(user => user.name)).toEqual(['bob'])
    expect(users._lacksOwner).toBe(true)
    users._handleUserAdded({detail: {name: 'eve', role: 4, password: 'x'}})
    expect(appState.apiPost.mock.calls[0]).toMatchObject([
      '/api/users/eve/',
      {role: 4, tree: 'id-jones'},
    ])
  })

  it('offers registration once the tree has an owner', async () => {
    signIn(ADMIN)
    const {users} = await mountPage(TREES[1])
    const asked = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({enabled: true}),
    }))
    vi.spyOn(globalThis, 'fetch').mockImplementation(asked)
    users._registrationEnabled = false
    expect(users._showRegisterLink).toBe(false)
    users._handleUserAdded({detail: {name: 'eve', role: 4, password: 'x'}})
    await settle()
    await settle()
    expect(asked.mock.calls[0][0]).toContain('id-jones')
    expect(users._showRegisterLink).toBe(true)
  })

  it('can add the first user of a tree', async () => {
    signIn(ADMIN)
    const {users} = await mountPage({id: 'id-new', name: 'New', enabled: true})
    const list = users.renderRoot.querySelector('grampsjs-users')
    await list.updateComplete
    // but not import or export users
    expect(
      list.renderRoot.querySelectorAll('.actions md-outlined-button')
    ).toHaveLength(1)
    expect(list.renderRoot.getElementById('downloadanchor')).toBeNull()
    expect(list.newRole).toBe(4)
  })

  it('loads nothing after it was left', async () => {
    signIn(ADMIN)
    const {el} = await mountPage(TREES[0])
    el.active = false
    await el.updateComplete
    expect(el.renderRoot.querySelector('grampsjs-view-admin-users')).toBeNull()
  })
})

describe('tree usage', () => {
  async function usageOf(data, chat = true) {
    const el = await mount('grampsjs-tree-quotas', {
      treeId: 'id-smith',
      appState: {
        i18n: {strings: {}, lang: 'en'},
        dbInfo: {server: {chat}},
        apiGet: vi.fn().mockResolvedValue({data}),
      },
    })
    await settle()
    await el.updateComplete
    return el.renderRoot.textContent.replace(/\s+/g, ' ')
  }

  it('shows a limit of zero as reached and not as missing', async () => {
    const text = await usageOf({usage_people: 5, quota_people: 0})
    expect(text).toContain('100%')
    expect(text).not.toContain('∞')
    expect(await usageOf({usage_people: 5, quota_people: null})).toContain('∞')
  })

  it('counts chat messages only on servers with chat', async () => {
    const data = {usage_ai: 3, quota_ai: 10}
    expect(await usageOf(data)).toContain('Chat messages')
    expect(await usageOf(data, false)).not.toContain('Chat messages')
  })
})

describe('users in the settings', () => {
  const ADMIN_PERMISSIONS = {canViewOtherTree: true}

  async function mountUsers(props = {}, tag = 'grampsjs-view-user-management') {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({}),
    })
    const appState = {
      i18n: {strings: {}, lang: 'en'},
      permissions: ADMIN_PERMISSIONS,
      auth: {claims: {tree: 'id-smith'}},
      settings: {},
      apiGet: vi.fn(async url => ({
        data: url.startsWith('/api/users/-/')
          ? {name: 'root'}
          : USERS.filter(
              ({tree}) => !url.includes('?tree=') || url.endsWith(`=${tree}`)
            ),
      })),
    }
    const el = await mount(tag, {
      active: true,
      appState,
      ...props,
    })
    await settle()
    const urls = () =>
      appState.apiGet.mock.calls
        .map(([url]) => url)
        .filter(url => /^\/api\/users\/(\?|$)/.test(url))
    return {el, urls}
  }

  it('are those of the own tree, also for site admins', async () => {
    const {el, urls} = await mountUsers()
    // it is not known yet whether there are other trees
    expect(urls()).toEqual([])
    el.dbInfo = {server: {multi_tree: true}}
    await el.updateComplete
    await settle()
    expect(urls()).toEqual(['/api/users/?tree=id-smith'])
    expect(el.userData.map(user => user.name)).toEqual(['ann'])
  })

  it('are all users on single-tree servers', async () => {
    const dbInfo = {server: {multi_tree: false}}
    const {el, urls} = await mountUsers({dbInfo})
    expect(new Set(urls())).toEqual(new Set(['/api/users/']))
    expect(el.userData).toHaveLength(USERS.length)
  })

  it('have their linked person here only', async () => {
    const dbInfo = {
      server: {multi_tree: true},
      gramps_webapi: {version: '3.27.0'},
    }
    const shown = async (props, tag) => {
      const {el} = await mountUsers({dbInfo, ...props}, tag)
      return el.renderRoot.querySelector('grampsjs-users').personlink
    }
    expect(await shown()).toBe(true)
    const tag = 'grampsjs-view-admin-users'
    expect(await shown({}, tag)).toBe(false)
    expect(await shown({tree: 'id-smith'}, tag)).toBe(false)
  })

  it('are all users in the server administration', async () => {
    const dbInfo = {server: {multi_tree: true}}
    const {el} = await mountUsers({dbInfo}, 'grampsjs-view-admin-users')
    expect(el.userData).toHaveLength(USERS.length)
  })
})

describe('list of all users', () => {
  it('names the tree of each user and adds none', async () => {
    const el = await mount('grampsjs-users', {
      appState: {i18n: {strings: {}, lang: 'en'}, dbInfo: {}},
      data: USERS,
      trees: {'id-smith': 'Smith'},
      nocreate: true,
    })
    expect(el.renderRoot.querySelector('.actions')).toBeNull()
    expect(USERS.map(user => el._treeName(user))).toEqual([
      'Smith',
      'id-jones',
      '',
    ])
    el._localFilters = [{name: 'UserText', values: ['smith']}]
    expect(el._filteredData.map(user => user.name)).toEqual(['ann'])
  })
})

describe('account menu', () => {
  // the items' links, with '-' for a line
  async function menuOf(props = {}) {
    const el = await mount('grampsjs-settings-menu', {
      appState: {
        i18n: {strings: {}, lang: 'en'},
        permissions: {canViewOtherTree: true, canManageUsers: true},
        dbInfo: {server: {multi_tree: true}},
        frontendConfig: {},
        ...props,
      },
    })
    return [...el.renderRoot.querySelectorAll('md-menu-item, md-divider')].map(
      item =>
        item.localName === 'md-divider'
          ? '-'
          : item.getAttribute('href') ?? 'logout'
    )
  }

  it('leads an admin without a tree to their settings only', async () => {
    signIn(ADMIN)
    // everyone has the settings of their account, which need no tree
    expect(await menuOf()).toEqual(['/settings/user', '-', 'logout'])
  })

  it('separates the groups it shows', async () => {
    signIn(ADMIN)
    const frontendConfig = {accountUrl: 'https://a.example', accountName: 'A'}
    expect(await menuOf({frontendConfig})).toEqual([
      '/settings/user',
      '-',
      'https://a.example',
      '-',
      'logout',
    ])
  })

  it('leads an admin with a tree to the console', async () => {
    signIn({...ADMIN, tree: 'id-smith'})
    expect((await menuOf()).slice(-5)).toEqual([
      '/help',
      '-',
      '/admin/trees',
      '-',
      'logout',
    ])
  })

  it('hides the console on single-tree servers', async () => {
    signIn({...ADMIN, tree: 'id-smith'})
    const dbInfo = {server: {multi_tree: false}}
    expect((await menuOf({dbInfo})).slice(-3)).toEqual(['/help', '-', 'logout'])
  })
})
