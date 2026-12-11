/*
The Gramps types from /api/types/, shared by everything that needs them.

They are loaded on first use, not at startup. A change to the data can add a
custom type, so it marks them stale, and the next caller loads them again.
*/

let cache = null
// counts the changes to the data
let generation = 0

window.addEventListener('db:changed', () => {
  generation += 1
})

function treeOf(appState) {
  return appState?.auth?.tabTreeId ?? null
}

// Changes when the types may have changed, i.e. after a change to the data or
// for another tree. A caller holding types loaded under another key should
// load them again.
export function grampsTypesKey(appState) {
  return `${generation}:${treeOf(appState)}`
}

// Resolves to the API response, {data} or {error}
export function getGrampsTypes(appState) {
  const key = grampsTypesKey(appState)
  if (cache?.key === key) {
    return cache.promise
  }
  const promise = appState.apiGet('/api/types/').then(res => {
    // a failed request is tried again by the next caller
    if (!('data' in res) && cache?.promise === promise) {
      cache = null
    }
    return res
  })
  cache = {key, promise}
  return promise
}

// For tests
export function clearGrampsTypes() {
  cache = null
}
