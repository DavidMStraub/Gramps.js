import {describe, it, expect, beforeEach, afterEach, vi} from 'vitest'
import {getInitialAppState} from '../../src/appState.js'
import {setTreeConfig} from '../../src/api.js'
import {createHost} from '../../src/plugins/host.js'
import {
  connectPluginConfig,
  removePluginUserConfigs,
  USER_CONFIG_STORAGE_KEY,
} from '../../src/plugins/pluginConfig.js'

const jwt = claims => `x.${btoa(JSON.stringify(claims))}.x`

const signIn = (tree, sub) =>
  localStorage.setItem('access_token', jwt({tree, sub, exp: 9999999999}))

const connectAs = (tree, sub) => {
  signIn(tree, sub)
  connectPluginConfig({auth: {claims: {sub}}})
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('user config of a plugin', () => {
  it('is kept per plugin, user and tree', async () => {
    const host = createHost('a')
    connectAs('tree1', 'user1')
    expect(host.getUserConfig()).toEqual({})
    expect(await host.setUserConfig({x: 1})).toEqual({data: {x: 1}})
    expect(host.getUserConfig()).toEqual({x: 1})
    expect(createHost('b').getUserConfig()).toEqual({})
    connectAs('tree1', 'user2')
    expect(host.getUserConfig()).toEqual({})
    connectAs('tree2', 'user1')
    expect(host.getUserConfig()).toEqual({})
  })

  it('announces changes and rejects anything but an object', async () => {
    connectAs('tree1', 'user1')
    const changed = vi.fn()
    window.addEventListener('settings:changed', changed)
    const host = createHost('a')
    await host.setUserConfig({x: 1})
    expect(changed).toHaveBeenCalledTimes(1)
    expect(await host.setUserConfig([1])).toHaveProperty('error')
    expect(await host.setUserConfig(null)).toHaveProperty('error')
    expect(host.getUserConfig()).toEqual({x: 1})
    window.removeEventListener('settings:changed', changed)
  })

  it('survives broken storage', () => {
    connectAs('tree1', 'user1')
    localStorage.setItem(USER_CONFIG_STORAGE_KEY, '{')
    expect(createHost('a').getUserConfig()).toEqual({})
  })

  it('is removed for the tree only', async () => {
    connectAs('tree2', 'user1')
    await createHost('a').setUserConfig({x: 2})
    connectAs('tree1', 'user1')
    await createHost('a').setUserConfig({x: 1})
    await createHost('b').setUserConfig({y: 1})
    removePluginUserConfigs('a')
    expect(createHost('a').getUserConfig()).toEqual({})
    expect(createHost('b').getUserConfig()).toEqual({y: 1})
    connectAs('tree2', 'user1')
    expect(createHost('a').getUserConfig()).toEqual({x: 2})
  })
})

describe('tree config of a plugin', () => {
  let server
  let failing
  let appState

  // a server that keeps the config, as /api/trees/-/config does
  beforeEach(() => {
    server = {}
    failing = null
    signIn('tree1', 'user1')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, {method, body}) => {
        if (method === failing) {
          return new Response('{"message": "Refused"}', {status: 403})
        }
        if (method === 'PUT') {
          server = JSON.parse(body)
        }
        return new Response(JSON.stringify(server), {status: 200})
      })
    )
    appState = getInitialAppState()
    connectPluginConfig(appState)
  })

  it('is saved under the key of the plugin', async () => {
    const host = createHost('a')
    expect(host.getTreeConfig()).toEqual({})
    expect(await host.setTreeConfig({x: 1})).toEqual({data: {x: 1}})
    expect(host.getTreeConfig()).toEqual({x: 1})
    expect(createHost('b').getTreeConfig()).toEqual({})
    expect(server).toEqual({'plugin.a': {x: 1}})
  })

  it('keeps changes made elsewhere since the config was cached', async () => {
    setTreeConfig({'frontend.appTitle': 'Old'})
    server = {'frontend.appTitle': 'New'}
    await createHost('a').setTreeConfig({x: 1})
    expect(server).toEqual({'frontend.appTitle': 'New', 'plugin.a': {x: 1}})
  })

  it('keeps both of two simultaneous changes', async () => {
    await Promise.all([
      createHost('a').setTreeConfig({x: 1}),
      createHost('b').setTreeConfig({y: 1}),
    ])
    expect(server).toEqual({'plugin.a': {x: 1}, 'plugin.b': {y: 1}})
  })

  it('does not undo a config imported during a save', async () => {
    server = {'frontend.appTitle': 'Old'}
    await Promise.all([
      createHost('a').setTreeConfig({x: 1}),
      appState.replaceTreeConfig({'frontend.appTitle': 'Imported'}),
    ])
    expect(server).toEqual({'frontend.appTitle': 'Imported'})
  })

  it.each(['GET', 'PUT'])('returns the error of a failed %s', async method => {
    failing = method
    const host = createHost('a')
    expect(await host.setTreeConfig({x: 1})).toEqual({error: 'Refused'})
    expect(host.getTreeConfig()).toEqual({})
    expect(server).toEqual({})
  })
})
