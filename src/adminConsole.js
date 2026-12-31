/*
The server administration console: the pages at /admin/..., where site admins
manage the trees of a multi-tree server. It is shown in the shell of the app,
but belongs to no tree, so that admins without a tree can use it as well.
*/

import {getTreeId} from './api.js'
import {isAccountPath, isAdminPath} from './routing.js'
import {apiVersionAtLeast} from './util.js'

// Whether the user may use the console. Until the server's metadata has
// loaded, only an admin without a tree is known to be on a multi-tree server.
export function canUseConsole(appState) {
  return (
    !!appState?.permissions?.canViewOtherTree &&
    (appState.dbInfo?.server?.multi_tree ?? !getTreeId())
  )
}

// Whether the current page belongs to the console and not to a tree. Admins
// without a tree have their own settings there as well.
export function isConsolePage(appState) {
  return (
    isAdminPath(appState?.path) ||
    (isAccountPath(appState?.path) && !getTreeId() && canUseConsole(appState))
  )
}

// Whether limits can be removed, and AI limits set, which is new in API 3.28.0
export function supportsLimitRemoval(dbInfo) {
  return apiVersionAtLeast(dbInfo, 3, 28)
}

// The URL of the users matching the query. The console does not need the people
// they are linked to; since API 3.28.0, the server can skip checking them, for
// which it opens the database of each tree. Earlier ones refuse the parameter.
export function adminUsersUrl(dbInfo, query = {}) {
  const params = new URLSearchParams({
    ...query,
    ...(apiVersionAtLeast(dbInfo, 3, 28) ? {check_person_links: false} : {}),
  }).toString()
  return `/api/users/${params ? `?${params}` : ''}`
}

export const ROLE_OWNER = 4
const ROLE_ADMIN = 5

// Admins who belong to a tree can manage it like an owner, so they count as
// one
export const isOwner = user =>
  user.role === ROLE_OWNER || user.role === ROLE_ADMIN

// The trees with the names of their owners, sorted as the server sent them
export function treesWithOwners(trees, users) {
  const ownersByTree = new Map(trees.map(tree => [tree.id, []]))
  users
    .filter(isOwner)
    .forEach(user =>
      ownersByTree.get(user.tree)?.push(user.full_name || user.name)
    )
  return trees.map(tree => ({...tree, owners: ownersByTree.get(tree.id)}))
}

export const isDisabled = tree => tree.enabled === false

// What the admin can do with a tree, as methods of <grampsjs-tree-actions>.
// They cannot disable their own tree, which would lock them out, nor join a
// disabled one, as they could not sign in again.
export function treeActions(tree) {
  if (isDisabled(tree)) {
    return ['edit', 'enable']
  }
  const ownTree = getTreeId()
  return [
    'edit',
    ...(ownTree ? [] : ['own']),
    ...(tree.id === ownTree ? [] : ['disable']),
  ]
}
