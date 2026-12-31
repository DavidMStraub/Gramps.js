# Gramps Web plugin SDK

> **Experimental.** The plugin API can still change before version 1.0 of
> this package. Plugin API 1.0 needs Gramps Web 26.12.0 or later, and API 1.1
> a version later than 26.12.1.

A Gramps Web plugin adds views, charts, sections of object pages and dashboard cards to Gramps Web. It runs in
the user's browser with the user's permissions, so it can read and change
whatever they can.

This page describes what a plugin can rely on. Anything not listed here is
internal to Gramps Web and can change in any release.

To start a plugin, create a repository from the
[plugin template](https://github.com/DavidMStraub/gramps-web-plugin-template),
which builds, checks and serves a plugin as described here. The
[data entry plugin](https://github.com/DavidMStraub/gramps-web-plugin-data-entry)
is a complete example.

## The plugin

A plugin is one ES module, `dist/plugin.js`, built with all of its code
included, Lit too. It must not contain `import` statements or `import()`:
Gramps Web checks the file against a hash, and nothing it loaded would be
checked. Bundlers such as Rollup produce such a file.

The module exports `register(host)`, which Gramps Web calls once:

```js
export async function register(host) {
  window.customElements.define('dna-stats-overview', DnaStatsOverview)
  await host.ready()
  host.registerTranslations(translations)
  host.registerView({
    name: 'overview',
    tag: 'dna-stats-overview',
    title: 'DNA statistics',
    icon: mdiDna,
  })
}
```

Next to it, `manifest.json` describes the plugin:

```json
{
  "key": "dna-stats",
  "name": "DNA statistics",
  "description": "Statistics about the tree's DNA matches.",
  "version": "1.0.0",
  "pluginApi": "1.0"
}
```

- `key` names the plugin in the app: lowercase words joined by hyphens, at
  most 32 characters. `grampsjs`, `md`, `mwc` and `wa` are taken. A mirror
  lists each key once.
- `pluginApi` is the version of this API the plugin was written for, as
  `"<major>.<minor>"`. A new minor version only adds to the API, so a
  plugin for `"1.2"` loads in every Gramps Web with API 1.2 or a later 1.x.
  A new major version removes or changes something, and plugins written for
  an earlier one no longer load until they are updated.
- `translations`, optional, has the plugin's `name` and `description` in
  other languages, for the Plugins tab in the settings:

  ```json
  "translations": {
    "de": {
      "name": "DNA-Statistik",
      "description": "Statistiken zu den DNA-Treffern des Stammbaums."
    }
  }
  ```

  Languages are named as in Gramps Web, such as `de` or `pt_BR`. Both fields
  are optional. A text missing for `de_AT` is taken from `de`, then from the
  untranslated `name` or `description`, which should be in English. Earlier
  versions of Gramps Web ignore `translations`. The rest of the plugin is
  translated with `registerTranslations()` and the mixin below.

## `host`

| Member                                     | Description                                                                                                          |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `apiVersion`                               | The plugin API version of this Gramps Web                                                                            |
| `ready()`                                  | Resolves once the host elements below are defined                                                                    |
| `registerView({name, tag, title, icon})`   | Adds a view at `/plugin/<key>/<name>`. `title` labels it in menus, `icon` is an SVG path, e.g. from `@mdi/js`        |
| `registerCard({name, tag})`                | Adds a card at the end of the dashboard                                                                              |
| `registerChart(chart)`                     | Adds a chart to the family tree page, see [Charts](#charts). Since plugin API 1.1                                    |
| `registerObjectSection(section)`           | Adds a section to the pages of people, places etc., see [Object sections](#object-sections). Since plugin API 1.1    |
| `registerTranslations(translations)`       | `{<lang>: {<string>: <translation>}}`, used to translate the titles of views, charts and sections and chart settings |
| `getTreeConfig()`, `setTreeConfig(config)` | The plugin's configuration for the tree, see [Configuration](#configuration). Since plugin API 1.1                   |
| `getUserConfig()`, `setUserConfig(config)` | The plugin's configuration for the user, see [Configuration](#configuration). Since plugin API 1.1                   |
| `getThumbnailUrl(options)`                 | The URL of a thumbnail, for charts, see [Thumbnails](#thumbnails). Since plugin API 1.1                              |
| `pickObject(options)`                      | Lets the user pick a person, place etc., see [Picking objects](#picking-objects). Since plugin API 1.1               |

Element names must start with `<key>-`. Names are lowercase; view, chart,
section and card names may contain digits and hyphens. If `register()` throws, everything the
plugin registered is removed again.

## Elements

The host sets two properties on a view element: `appState` and `active`,
which is true while the view is shown. A card element gets `appState`.

Use `GrampsjsPluginMixin` from this SDK on your Lit elements. It declares
`appState` and adds the translation helpers:

```js
import {LitElement, html} from 'lit'
import {GrampsjsPluginMixin} from '@gramps-web/plugin-sdk'
import translations from './translations.js'

class DnaStatsOverview extends GrampsjsPluginMixin(LitElement) {
  static get properties() {
    return {active: {type: Boolean}}
  }

  static get translations() {
    return translations
  }

  render() {
    return html`<h2>${this._('DNA statistics')}</h2>`
  }
}
```

- `_(s, ...args)` translates `s`, replacing each `%s` with the next
  argument. It uses the plugin's own translations first, then the strings of
  Gramps Web, which include those of Gramps.
- `_p(context, s, ...args)` translates a string that has a message context.

Keep translations in `translations/<lang>.json`, one object of strings per
language, and bundle them into the plugin.

## Charts

A chart is a tab of the family tree page, next to the built-in charts, and
users can make it their default. Gramps Web loads the people, and provides the
toolbar, the browser history and the settings dialog; the plugin draws the
chart. Charts need `"pluginApi": "1.1"` in the manifest.

```js
host.registerChart({
  name: 'tree',
  tag: 'explorer-tree',
  title: 'Explorer',
  icon: mdiCompassOutline,
  settings: [
    {
      name: 'separation',
      label: 'Max Degree of Separation',
      type: 'number',
      min: 1,
      default: 4,
    },
  ],
  connection: true,
  request: ({grampsId, values}) => ({
    rules: {
      function: 'or',
      rules: [
        {name: 'DegreesOfSeparation', values: [grampsId, values.separation]},
      ],
    },
    extend: 'event_ref_list,primary_parent_family,family_list',
  }),
})
```

This chart is at `/tree/explorer.tree/<Gramps ID>`.

- `request({grampsId, values, connectedId, bloodOnly})` returns the people the
  chart needs: `rules`, a filter of the Web API's `/api/people/`, and
  optionally `extend`, a comma-separated list for its parameter of that name.
  The people come with `profile=self`. It is called on every update, and the
  people are fetched again when its result changes, so it must be fast and
  depend on its arguments only.
- `settings`, optional, are shown in the settings dialog and stored in the
  user's browser. Each has a `name` of letters and digits, a `label`, a `type`
  and a `default`:
  - `number`, a whole number, optionally with `min` and `max`
  - `slider`, with `min` and `max` and optionally a `step`
  - `select`, with `options`, a list of `{value, label}` with text values
- `connection: true`, optional, lets the user pick a second person, to show how
  the two are related. This needs Web API 3.27; with an older one, the user
  cannot pick a person. `request` decides whether that changes the people to
  load.

The host sets these properties on the chart's element:

| Property      | Description                                                       |
| ------------- | ----------------------------------------------------------------- |
| `appState`    | See below                                                         |
| `active`      | Whether the chart is shown                                        |
| `grampsId`    | The Gramps ID of the selected person                              |
| `connectedId` | The Gramps ID of the second person, or `''`                       |
| `bloodOnly`   | Whether the user restricted the connection to blood relatives     |
| `values`      | The settings by name                                              |
| `data`        | The people from `request`, `[]` before the first ones have loaded |

When the user selects another person, `grampsId` changes at once, and `data`
keeps the previous people, who may not include that person, until the new ones
have loaded.

The element fills the area of the chart. The toolbar and the selected person
lie over its top left corner, about 110 pixels high.

The element can fire two events:

| Event                   | Detail                    | Effect                                                                                             |
| ----------------------- | ------------------------- | -------------------------------------------------------------------------------------------------- |
| `chart:select-person`   | `{grampsId, connectedId}` | Selects a person. `connectedId` is optional: without it the second person stays, `''` removes them |
| `chart:change-settings` | `{values}`                | Saves some of the chart's own settings, e.g. `{values: {separation: 5}}`                           |

## Object sections

A section is part of the page of a person, place or other object. It has a
heading and an entry in the table of contents, and comes after the built-in
sections, before the references and revisions. Sections need
`"pluginApi": "1.1"` in the manifest.

```js
host.registerObjectSection({
  name: 'history',
  tag: 'gazetteer-history',
  title: 'Historical names',
  objectTypes: ['place'],
  condition: data => !!data.gramps_id,
  initiallyHidden: true,
})
```

- `objectTypes`, optional, are the pages that have the section: `person`,
  `family`, `event`, `place`, `source`, `citation`, `repository`, `media` and
  `note`. Without it, all of them do.
- `condition(data)`, optional, says whether an object has the section. It is
  called on every update, so it must be fast.
- `initiallyHidden`, optional, hides the section until its element shows it.

The host sets these properties on the section's element:

| Property     | Description                                                                           |
| ------------ | ------------------------------------------------------------------------------------- |
| `appState`   | See below                                                                             |
| `objectType` | The type of the object, e.g. `place`                                                  |
| `data`       | The object as the Web API returns it, with `profile` and `extended`. Do not change it |

Each object gets a new element. When the object was edited, the element gets
new `data`. There are no plugin sections in edit mode and in previews.

The element can fire two events:

| Event            | Detail      | Effect                                                                                            |
| ---------------- | ----------- | ------------------------------------------------------------------------------------------------- |
| `section:toggle` | `{visible}` | Shows or hides the section with its heading, e.g. when it turns out that there is nothing to show |
| `section:reload` |             | Loads the object again. Fire it after the section has changed the object                          |

## Configuration

A plugin can keep two objects of settings, one for the tree and one for the
user. Both need `"pluginApi": "1.1"` in the manifest.

```js
const {region = 'all'} = host.getTreeConfig()
const {error} = await host.setTreeConfig({region: 'north'})

const {sort = 'name'} = host.getUserConfig()
await host.setUserConfig({sort: 'date'})
```

|               | Tree                                                 | User                                                                     |
| ------------- | ---------------------------------------------------- | ------------------------------------------------------------------------ |
| Kept in       | The tree's configuration on the server               | The browser, for this user and tree                                      |
| Who can read  | Everyone with access to the tree, including guests   | Anyone using the same browser profile                                    |
| Who can write | Owners, i.e. with `appState.permissions.canEditTree` | The user                                                                 |
| Limits        | 64 KB, shared with Gramps Web and all plugins        | Not on the user's other devices; lost when the browser's data is cleared |

- The getters return a copy, `{}` if nothing was saved. The setters replace
  the whole object, which must be serializable as JSON, and resolve to
  `{data}` or `{error}`.
- After a change, elements get a new `appState`, so they re-render.
- Do not keep passwords or API keys in either.
- Genealogical data belongs in the Gramps database, not here.
- Removing the plugin deletes its configuration for the tree, and that for
  users in the browser it is removed in.

Do not write to `/api/trees/-/config` directly: that replaces the whole
configuration, including the list of installed plugins.

## `appState`

Treat `appState` as read-only. These fields are stable:

| Field                                      | Description                                                                                                                      |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `i18n`                                     | `{lang, strings}`: the user's language and the app's translated strings                                                          |
| `permissions`                              | What the user may do: `canAdd`, `canEdit`, `canViewPrivate`, `canEditTree`, `canManageUsers`, `canImport`, `canUseChat`          |
| `settings`                                 | The user's settings                                                                                                              |
| `treeConfig`                               | The tree's configuration                                                                                                         |
| `dbInfo`                                   | The response of the Web API's `/api/metadata/`, passed through unchanged; its fields are documented and versioned by the Web API |
| `path`                                     | The current route: `{page, pageId, pageId2}`; on a plugin view `{page: 'plugin', pageId: <key>, pageId2: <name>}`                |
| `apiGet`, `apiPost`, `apiPut`, `apiDelete` | Call the Gramps Web API as the user, e.g. `await this.appState.apiGet('/api/people/')`, which resolves to `{data}` or `{error}`  |

A new `appState` object is set whenever something changes, so a Lit element
re-renders by itself, for example when the user switches language.

## Host elements

After `host.ready()`, these elements can be used by tag:

- `md-filled-button`, `md-outlined-button`, `md-text-button`,
  `md-icon-button`
- `md-list`, `md-list-item`
- `md-dialog`
- `md-circular-progress`
- `grampsjs-icon`, with `path` (an SVG path), `color`, `height` and `width`
- `grampsjs-img`, a thumbnail, see [Thumbnails](#thumbnails). Since plugin API
  1.1
- since plugin API 1.1, for forms: `md-filled-text-field`, `md-filled-select`
  with `md-select-option`, and `md-checkbox`

Do not define elements of your own with these names. For colours, use the
Material theme's custom properties, such as `--md-sys-color-primary` and
`--md-sys-color-on-surface`; they follow the tree's colours and the user's
light or dark theme.

## Thumbnails

Show images from the tree with the `grampsjs-img` element. It loads them as the
user, in the resolution of the screen, and shows an icon for a file that has no
thumbnail. It needs `"pluginApi": "1.1"` in the manifest.

```js
const [mediaRef] = person.media_list
return mediaRef
  ? html`<grampsjs-img
      handle="${mediaRef.ref}"
      .rect="${mediaRef.rect}"
      size="100"
      square
      circle
    ></grampsjs-img>`
  : ''
```

| Property   | Description                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------ |
| `handle`   | The handle of the media object                                                                   |
| `size`     | The length of the longer side in pixels. Always set it                                           |
| `rect`     | The region to show, as in a media reference: `[x1, y1, x2, y2]` in percent. Optional             |
| `square`   | Crops the thumbnail to a square                                                                  |
| `circle`   | Rounds the thumbnail, a circle together with `square`                                            |
| `mime`     | The media object's `mime`, if known, so that files without a thumbnail get their icon right away |
| `checksum` | The media object's `checksum`, if known, so that a replaced file gets a new thumbnail            |

A chart that draws in SVG or on a canvas can use a URL instead:

```js
const url = host.getThumbnailUrl({
  handle: mediaRef.ref,
  rect: mediaRef.rect,
  size: 100,
  square: true,
})
```

It takes `handle`, `size`, `rect`, `square` and `checksum`. The URL contains the
user's access token, which expires. Get a new one each time you draw, and never
store it, show it, or send it to another server.

## Picking objects

`host.pickObject()` opens the dialog in which Gramps Web lets users pick an
object, by searching or from the ones they changed, visited or bookmarked. It
needs `"pluginApi": "1.1"` in the manifest.

```js
const picked = await host.pickObject({types: ['person'], exclude: [handle]})
if (picked) {
  const {type, handle, object} = picked
}
```

All options are optional:

- `types` are the types to offer: `person`, `family`, `event`, `place`,
  `source`, `citation`, `repository`, `media` and `note`. Without it, all of
  them are.
- `exclude` is a list of handles not to offer.
- `query` is a text to search for at first.

It resolves once the dialog is closed, to `null` if the user picked nothing, or
if a dialog of `pickObject()` was open already. `object` is the object as the
Web API returns it, with its `profile`. For more, such as `extended`, get the
object by its `handle`.

## Events

Fire events with `fireEvent(target, name, detail)` from this SDK, so they
cross shadow roots.

| Event                   | Detail      | Effect                                             |
| ----------------------- | ----------- | -------------------------------------------------- |
| `nav`                   | `{path}`    | Goes to a page of the app, e.g. `{path: 'people'}` |
| `grampsjs:error`        | `{message}` | Shows an error message                             |
| `grampsjs:notification` | `{message}` | Shows a message, e.g. that something was saved     |

Gramps Web fires `db:changed` on `window` after any change to the tree, so a
plugin can reload what it shows.

## Developing

Serve `dist/plugin.js` and `manifest.json` from your machine with CORS, and
set the URL in the frontend config of a local Gramps Web:

```js
window.grampsjsConfig = {pluginDevUrl: 'http://localhost:8002/plugin.js'}
```

Gramps Web then loads the plugin from there on every page load, without a
hash check. Only local addresses (`localhost`, `127.0.0.1`, `[::1]`) are
accepted.

## Publishing

Plugins reach Gramps Web through a mirror. The official one,
`https://plugins.grampsweb.org`, is built from
[gramps-web-plugins](https://github.com/DavidMStraub/gramps-web-plugins):
once your repository is listed in its `plugins.yaml`, each GitHub release
of your plugin becomes an update in Gramps Web. Its README describes the
checks a release must pass and how to run a mirror of your own.

## Deploying Gramps Web with plugins

Plugins are on by default (up to Gramps Web 26.12.1, only with
`pluginsEnabled: true`). None is installed until a tree owner installs it, and
each user is asked before a plugin runs in their browser. The frontend config
can turn plugins off or change the mirrors:

```js
window.grampsjsConfig = {
  // no plugin can be installed or loaded
  pluginsEnabled: false,
}
```

```js
window.grampsjsConfig = {
  // replaces the official mirror
  pluginMirrors: [{name: 'Gramps Web', url: 'https://plugins.grampsweb.org'}],
}
```

Plugins are loaded from blob URLs, so a Content Security Policy must allow
`script-src blob:`.
