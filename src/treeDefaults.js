export const DEFAULT_TREE_VIEW = 'ancestor'

// The app path of the tree view showing `grampsId` in `chart`, without the
// person when there is none. A relationship chart that shows how `grampsId`
// is related to another person has that person's `connectedId` after it.
export function treeViewPath(chart, grampsId, connectedId = '') {
  return ['tree', chart, grampsId, grampsId ? connectedId : '']
    .filter(Boolean)
    .join('/')
}
