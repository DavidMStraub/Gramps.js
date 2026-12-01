// The version of the app. rollup-plugin-version-injector fills in the
// placeholder in builds; the dev server and tests leave it, giving 'dev'.
const injected = '[VI]{version}[/VI]'

export const APP_VERSION = /^\d/.test(injected) ? injected : 'dev'
