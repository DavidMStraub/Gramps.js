/*
Checks of the sections plugins register for object pages
*/

export const SECTION_OBJECT_TYPES = [
  'person',
  'family',
  'event',
  'place',
  'source',
  'citation',
  'repository',
  'media',
  'note',
]

// Throws if a section lacks what the object pages need from it
export function checkObjectSection({name, title, objectTypes, condition}) {
  if (typeof title !== 'string' || !title) {
    throw new Error(`The section "${name}" has no title`)
  }
  if (
    objectTypes !== undefined &&
    (!Array.isArray(objectTypes) || objectTypes.length === 0)
  ) {
    throw new Error(`The object types of the section "${name}" are not a list`)
  }
  const unknown = objectTypes?.find(
    type => !SECTION_OBJECT_TYPES.includes(type)
  )
  if (unknown !== undefined) {
    throw new Error(`The section "${name}" has an unknown type: ${unknown}`)
  }
  if (condition !== undefined && typeof condition !== 'function') {
    throw new Error(`The condition of the section "${name}" is not a function`)
  }
}
