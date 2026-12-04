export function personEventsUrl(person, mode) {
  const query = 'keys=handle,event_ref_list,extended&extend=family_list'
  if (mode === 'self') {
    return person?.handle ? `/api/people/${person.handle}?${query}` : null
  }
  if (!person?.gramps_id) return null
  const name =
    mode === 'ancestors'
      ? 'IsLessThanNthGenerationAncestorOf'
      : 'IsLessThanNthGenerationDescendantOf'
  // The selected person's generation is included in the native rule.
  const rules = {rules: [{name, values: [person.gramps_id, 100]}]}
  return `/api/people/?rules=${encodeURIComponent(
    JSON.stringify(rules)
  )}&${query}`
}
