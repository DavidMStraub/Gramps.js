// The names of the providers a user has linked to sign in with, as the
// linked-account settings name them: the provider's display name from the
// server's OIDC config, else its id. Whether the user also knows their
// password the API does not say: users created through a provider get a
// random one.
export function linkedProviderNames(user, providers = []) {
  const ids = [...new Set((user?.oidc_accounts ?? []).map(a => a.provider_id))]
  return ids.map(id => providers.find(p => p.id === id)?.name ?? id)
}
