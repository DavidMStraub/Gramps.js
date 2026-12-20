export const TREE_VIEWS = [
  'ancestor',
  'descendant',
  'hourglass',
  'relationship',
  'fan',
  'lifespan',
]

export const DEFAULT_TREE_VIEW = 'ancestor'

export function getTreeViewTabIndex(view) {
  const index = TREE_VIEWS.indexOf(view)
  if (index !== -1) {
    return index
  }
  return TREE_VIEWS.indexOf(DEFAULT_TREE_VIEW)
}

// The app path of the tree view showing `grampsId` in `chart`, without the
// person when there is none. A relationship chart that shows how `grampsId`
// is related to another person has that person's `connectedId` after it.
export function treeViewPath(chart, grampsId, connectedId = '') {
  return ['tree', chart, grampsId, grampsId ? connectedId : '']
    .filter(Boolean)
    .join('/')
}
