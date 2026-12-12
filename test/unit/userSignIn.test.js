import {describe, it, expect} from 'vitest'
import {linkedProviderNames} from '../../src/userSignIn.js'

const providers = [
  {id: 'google', name: 'Google'},
  {id: 'microsoft', name: 'Microsoft'},
]

describe('linkedProviderNames', () => {
  it('names the linked providers once each', () => {
    const user = {
      oidc_accounts: [
        {provider_id: 'google'},
        {provider_id: 'microsoft'},
        {provider_id: 'google'},
      ],
    }
    expect(linkedProviderNames(user, providers)).toEqual([
      'Google',
      'Microsoft',
    ])
  })

  it('falls back to the id of an unknown provider', () => {
    const user = {oidc_accounts: [{provider_id: 'custom'}]}
    expect(linkedProviderNames(user, providers)).toEqual(['custom'])
  })

  it('is empty without linked accounts', () => {
    expect(linkedProviderNames({}, providers)).toEqual([])
    expect(linkedProviderNames({oidc_accounts: []}, providers)).toEqual([])
  })
})
