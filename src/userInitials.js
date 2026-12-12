// Up to two letters standing for a user who has no picture, e.g. "JD" for
// "Jane Doe": the first letters of the first and last word of the full name,
// or of the username if there is none.
export function userInitials(user) {
  const words = (user?.full_name || user?.name || '')
    .split(/[\s._@-]+/)
    .filter(Boolean)
    .map(word => [...word])
  if (words.length === 0) {
    return '?'
  }
  const first = words[0][0]
  const last = words.length > 1 ? words[words.length - 1][0] : ''
  return `${first}${last}`.toLocaleUpperCase()
}
