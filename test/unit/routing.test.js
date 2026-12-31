import {describe, it, expect} from 'vitest'
import {
  LOADING_STATE_INITIAL,
  LOADING_STATE_UNAUTHORIZED,
  LOADING_STATE_UNAUTHORIZED_NOCONNECTION,
  LOADING_STATE_NO_OWNER,
  LOADING_STATE_DB_SCHEMA_MISMATCH,
  LOADING_STATE_NO_TREE,
  LOADING_STATE_READY,
  selectPreReadyView,
  pageTitleParts,
  treeFromPath,
  parsePath,
} from '../../src/routing.js'

describe('parsePath', () => {
  it('reads the page and up to three IDs', () => {
    expect(parsePath('tree/relationship/I0001/I0002')).toEqual({
      page: 'tree',
      pageId: 'relationship',
      pageId2: 'I0001',
      pageId3: 'I0002',
    })
  })

  it('leaves missing IDs empty', () => {
    expect(parsePath('people')).toEqual({
      page: 'people',
      pageId: '',
      pageId2: '',
      pageId3: '',
    })
  })
})

describe('selectPreReadyView', () => {
  it('shows the initial loading view', () => {
    expect(selectPreReadyView(LOADING_STATE_INITIAL, {page: 'home'})).toEqual({
      view: 'initial',
    })
  })

  it('shows the no-connection view', () => {
    expect(
      selectPreReadyView(LOADING_STATE_UNAUTHORIZED_NOCONNECTION, {
        page: 'home',
      })
    ).toEqual({view: 'noconn'})
  })

  describe('unauthorized', () => {
    it('renders the register view without navigating when on the register page', () => {
      expect(
        selectPreReadyView(LOADING_STATE_UNAUTHORIZED, {page: 'register'})
      ).toEqual({view: 'register'})
    })

    it('navigates to login when not already there', () => {
      expect(
        selectPreReadyView(LOADING_STATE_UNAUTHORIZED, {page: 'home'})
      ).toEqual({view: 'login', navigateTo: 'login', redirect: null})
    })

    it('does not re-navigate when already on the login page', () => {
      expect(
        selectPreReadyView(LOADING_STATE_UNAUTHORIZED, {page: 'login'})
      ).toEqual({view: 'login', navigateTo: null, redirect: null})
    })

    it('sets an external redirect when loginRedirect is configured and not on login/register', () => {
      const decision = selectPreReadyView(LOADING_STATE_UNAUTHORIZED, {
        page: 'home',
        frontendConfig: {loginRedirect: 'https://sso.example.com'},
      })
      expect(decision.redirect).toBe('https://sso.example.com')
      expect(decision.navigateTo).toBe('login')
    })

    it('does not redirect when already on the login page', () => {
      const decision = selectPreReadyView(LOADING_STATE_UNAUTHORIZED, {
        page: 'login',
        frontendConfig: {loginRedirect: 'https://sso.example.com'},
      })
      expect(decision.redirect).toBe(null)
    })

    it('does not redirect from the firstrun page', () => {
      const decision = selectPreReadyView(LOADING_STATE_UNAUTHORIZED, {
        page: 'firstrun',
        frontendConfig: {loginRedirect: 'https://sso.example.com'},
      })
      expect(decision).toEqual({
        view: 'login',
        navigateTo: 'login',
        redirect: null,
      })
    })

    it('does not redirect on the register page', () => {
      const decision = selectPreReadyView(LOADING_STATE_UNAUTHORIZED, {
        page: 'register',
        frontendConfig: {loginRedirect: 'https://sso.example.com'},
      })
      expect(decision).toEqual({view: 'register'})
    })
  })

  describe('no owner (first run)', () => {
    it('navigates to firstrun when not already there', () => {
      expect(
        selectPreReadyView(LOADING_STATE_NO_OWNER, {page: 'home'})
      ).toEqual({view: 'firstrun', navigateTo: 'firstrun'})
    })

    it('does not re-navigate when already on firstrun', () => {
      expect(
        selectPreReadyView(LOADING_STATE_NO_OWNER, {page: 'firstrun'})
      ).toEqual({view: 'firstrun', navigateTo: null})
    })
  })

  describe('no tree', () => {
    it('leads a server administrator to the console from any other page', () => {
      const permissions = {canViewOtherTree: true}
      const pages = [
        {page: 'home', pageId: ''},
        {page: 'create-tree', pageId: ''},
        {page: 'settings', pageId: 'users'},
        {page: 'admin', pageId: ''},
        {page: 'admin', pageId: 'unknown'},
      ]
      pages.forEach(path => {
        expect(
          selectPreReadyView(LOADING_STATE_NO_TREE, {...path, permissions})
        ).toEqual({view: 'console', navigateTo: 'admin/trees'})
      })
    })

    it('keeps a server administrator on a page of the console', () => {
      const pages = [
        {page: 'admin', pageId: 'trees'},
        {page: 'admin', pageId: 'users'},
        // their own settings need no tree
        {page: 'settings', pageId: 'user'},
      ]
      pages.forEach(path => {
        expect(
          selectPreReadyView(LOADING_STATE_NO_TREE, {
            ...path,
            permissions: {canViewOtherTree: true},
          })
        ).toEqual({view: 'console', navigateTo: null})
      })
    })

    it('shows the waiting view for a non-administrator', () => {
      expect(
        selectPreReadyView(LOADING_STATE_NO_TREE, {
          page: 'home',
          permissions: {canViewOtherTree: false},
        })
      ).toEqual({view: 'no-tree-wait', navigateTo: 'create-tree'})
    })

    it('does not re-navigate when already on the create-tree page', () => {
      expect(
        selectPreReadyView(LOADING_STATE_NO_TREE, {
          page: 'create-tree',
          permissions: {canViewOtherTree: false},
        })
      ).toEqual({view: 'no-tree-wait', navigateTo: null})
    })

    it('treats missing permissions as non-administrator', () => {
      expect(
        selectPreReadyView(LOADING_STATE_NO_TREE, {page: 'home'}).view
      ).toBe('no-tree-wait')
    })
  })

  it('falls through for the schema-mismatch state', () => {
    expect(
      selectPreReadyView(LOADING_STATE_DB_SCHEMA_MISMATCH, {page: 'home'})
    ).toEqual({view: 'continue'})
  })

  it('falls through for the ready state', () => {
    expect(selectPreReadyView(LOADING_STATE_READY, {page: 'home'})).toEqual({
      view: 'continue',
    })
  })

  it('tolerates being called with no options', () => {
    expect(selectPreReadyView(LOADING_STATE_INITIAL)).toEqual({view: 'initial'})
  })
})

describe('treeFromPath', () => {
  it('takes the tree from the login and register pages', () => {
    expect(treeFromPath({page: 'login', pageId: 'abc'})).toBe('abc')
    expect(treeFromPath({page: 'register', pageId: 'abc'})).toBe('abc')
  })

  it('has no tree on the plain login page', () => {
    expect(treeFromPath({page: 'login', pageId: ''})).toBe('')
    expect(treeFromPath({page: 'login'})).toBe('')
  })

  it('ignores the ID of the page the login view replaces', () => {
    expect(treeFromPath({page: 'settings', pageId: 'users'})).toBe('')
    expect(treeFromPath({page: 'person', pageId: 'I0001'})).toBe('')
  })
})

describe('pageTitleParts in the server administration', () => {
  const path = {page: 'admin', pageId: 'trees', pageId2: 'id-smith'}

  it('names the tree once it has loaded', () => {
    const list = {title: 'Family Trees', href: '/admin/trees'}
    expect(pageTitleParts(path)).toEqual([list])
    expect(pageTitleParts(path, 'Smith')).toEqual([
      list,
      {title: 'Smith', literal: true},
    ])
  })

  it('ignores the name of a tree on the list', () => {
    expect(pageTitleParts({...path, pageId2: ''}, 'Smith')).toEqual([
      {title: 'Family Trees'},
    ])
  })
})
