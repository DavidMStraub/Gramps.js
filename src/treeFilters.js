/*
The filters of the tree list in the server administration. The list holds all
trees, so the sections are local: <grampsjs-filters> reports their rules, and
filterTrees applies them.
*/

import {isDisabled} from './adminConsole.js'

export const STATUS_RULE = 'TreeStatus'
const ATTENTION_RULE = 'TreeAttention'

// The share of a limit from which on a tree counts as close to it
const CLOSE_TO_LIMIT = 0.9

export const statusRule = status => ({name: STATUS_RULE, values: [status]})
const attentionRule = value => ({name: ATTENTION_RULE, values: [value]})

// The sections of <grampsjs-filters> for the trees, which all are local
export function treeFilterDefinitions(_) {
  return [
    {
      id: STATUS_RULE,
      label: _('Status'),
      pillLabel: _('Status'),
      editor: 'checkboxes',
      local: true,
      entries: [
        {label: _('Enabled'), rule: statusRule('enabled')},
        {label: _('Disabled'), rule: statusRule('disabled')},
      ],
    },
    {
      id: ATTENTION_RULE,
      label: _('Needs attention'),
      pillLabel: _('Needs attention'),
      editor: 'checkboxes',
      local: true,
      entries: [
        {label: _('No owner'), rule: attentionRule('owner')},
        {label: _('Close to a limit'), rule: attentionRule('limit')},
      ],
    },
  ]
}

const isCloseToLimit = (usage, quota) =>
  quota > 0 && (usage ?? 0) >= CLOSE_TO_LIMIT * quota

const ATTENTION = {
  // without a list, the owners are not known
  owner: tree => tree.owners?.length === 0,
  limit: tree =>
    isCloseToLimit(tree.usage_people, tree.quota_people) ||
    isCloseToLimit(tree.usage_media, tree.quota_media) ||
    isCloseToLimit(tree.usage_ai, tree.quota_ai),
}

// The trees to show: those whose name, ID or owner contains the text and that
// match any of the checked entries of each section. Disabled trees are left
// out unless a status is checked; `hidden` is the number of them that match
// otherwise, so that the list can tell.
export function filterTrees(trees, text = '', rules = []) {
  const query = text.trim().toLocaleLowerCase()
  const valuesOf = name =>
    rules.filter(rule => rule.name === name).map(rule => rule.values[0])
  const statuses = valuesOf(STATUS_RULE)
  const attention = valuesOf(ATTENTION_RULE)
  const matches = trees.filter(
    tree =>
      [tree.name, tree.id, ...(tree.owners ?? [])].some(value =>
        (value ?? '').toLocaleLowerCase().includes(query)
      ) &&
      (attention.length === 0 || attention.some(key => ATTENTION[key](tree)))
  )
  const wanted = statuses.length > 0 ? statuses : ['enabled']
  const shown = matches.filter(tree =>
    wanted.includes(isDisabled(tree) ? 'disabled' : 'enabled')
  )
  return {
    shown,
    hidden: statuses.length > 0 ? 0 : matches.length - shown.length,
  }
}
