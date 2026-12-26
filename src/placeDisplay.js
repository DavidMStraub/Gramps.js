// The API's `place` is the full hierarchy; older profiles may only have a name.
export function placeDisplayText(placeProfile) {
  return placeProfile?.place || placeProfile?.place_name || ''
}
