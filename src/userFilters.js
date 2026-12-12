/*
The filters of the user list. The list holds all users, so both sections are
local: <grampsjs-filters> reports their rules, and filterUsers applies them.
*/

import {textFilter} from './filterDefinitions.js'
import {userRoles} from './components/GrampsjsFormUser.js'

const TEXT_RULE = 'UserText'
const ROLE_RULE = 'UserRole'

function roleRule(role) {
  return {name: ROLE_RULE, values: [String(role)]}
}

// Users without a role: disabled ones wait for an owner to give them one,
// and unconfirmed ones have not confirmed their e-mail address yet
export function isPending(user) {
  return user.role < 0
}

export function userFilterDefinitions(_) {
  return [
    {...textFilter(_, {label: 'Search', rule: TEXT_RULE}), local: true},
    {
      id: ROLE_RULE,
      label: _('Role'),
      pillLabel: _('Role'),
      editor: 'checkboxes',
      local: true,
      // the pending users are not in the filtered list
      entries: Object.keys(userRoles)
        .map(Number)
        .filter(role => role >= 0)
        .sort((a, b) => a - b)
        .map(role => ({
          label: _(userRoles[role]),
          rule: roleRule(role),
        })),
    },
  ]
}

// The users matching the text, in their username, full name, e-mail address
// or the name of their linked person, and any of the checked roles.
// `personNameOf` returns the name of a user's linked person, or ''.
export function filterUsers(users, rules, personNameOf = () => '') {
  const texts = rules
    .filter(rule => rule.name === TEXT_RULE)
    .map(rule => (rule.values[0] ?? '').toLocaleLowerCase())
    .filter(Boolean)
  const roles = rules
    .filter(rule => rule.name === ROLE_RULE)
    .map(rule => rule.values[0])
  return users.filter(user => {
    const haystack = [
      user.name,
      user.full_name,
      user.email,
      personNameOf(user),
    ].map(value => (value || '').toLocaleLowerCase())
    return (
      texts.every(text => haystack.some(value => value.includes(text))) &&
      (roles.length === 0 || roles.includes(String(user.role)))
    )
  })
}
