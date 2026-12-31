/*
Lets plugins ask the user to pick an object, in the picker of the app
*/

let picker = null

// Called by the app's picker element, with null when it goes away
export function setObjectPicker(element) {
  picker = element
}

// Resolves to {type, handle, object}, or to null if the user picks nothing
export async function pickObject(options = {}) {
  return (await picker?.pick(options)) ?? null
}
