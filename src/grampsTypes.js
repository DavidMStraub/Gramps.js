/*
The Gramps types from /api/types/, shared by everything that needs them.

They are loaded on first use, not at startup. A change to the data can add a
custom type, so it marks them stale, and the next caller loads them again.
*/

let cache = null
let stale = false

window.addEventListener('db:changed', () => {
  stale = true
})

// Resolves to the API response, {data} or {error}
export function getGrampsTypes(appState) {
  const tree = appState?.auth?.tabTreeId ?? null
  if (cache && !stale && cache.tree === tree) {
    return cache.promise
  }
  stale = false
  const promise = appState.apiGet('/api/types/').then(res => {
    // a failed request is tried again by the next caller
    if (!('data' in res) && cache?.promise === promise) {
      cache = null
    }
    return res
  })
  cache = {tree, promise}
  return promise
}

// For tests
export function clearGrampsTypes() {
  cache = null
  stale = false
}
