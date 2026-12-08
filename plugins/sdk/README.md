# Gramps Web plugin SDK

> **Experimental.** No released version of Gramps Web loads plugins yet,
> and the plugin API can still change before version 1.0 of this package.

A Gramps Web plugin adds views and dashboard cards to Gramps Web. It runs in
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

## `host`

| Member                                   | Description                                                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `apiVersion`                             | The plugin API version of this Gramps Web                                                                     |
| `ready()`                                | Resolves once the host elements below are defined                                                             |
| `registerView({name, tag, title, icon})` | Adds a view at `/plugin/<key>/<name>`. `title` labels it in menus, `icon` is an SVG path, e.g. from `@mdi/js` |
| `registerCard({name, tag})`              | Adds a card at the end of the dashboard                                                                       |
| `registerTranslations(translations)`     | `{<lang>: {<string>: <translation>}}`, used to translate view titles                                          |

Element names must start with `<key>-`. Names are lowercase; view and card
names may contain digits and hyphens. If `register()` throws, everything the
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

Do not define elements of your own with these names. For colours, use the
Material theme's custom properties, such as `--md-sys-color-primary` and
`--md-sys-color-on-surface`; they follow the tree's colours and the user's
light or dark theme.

## Events

Fire events with `fireEvent(target, name, detail)` from this SDK, so they
cross shadow roots.

| Event            | Detail      | Effect                                             |
| ---------------- | ----------- | -------------------------------------------------- |
| `nav`            | `{path}`    | Goes to a page of the app, e.g. `{path: 'people'}` |
| `grampsjs:error` | `{message}` | Shows an error message                             |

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

Plugins are off unless the frontend config turns them on:

```js
window.grampsjsConfig = {
  pluginsEnabled: true,
  // optional; the official mirror is the default
  pluginMirrors: [{name: 'Gramps Web', url: 'https://plugins.grampsweb.org'}],
}
```

Plugins are loaded from blob URLs, so a Content Security Policy must allow
`script-src blob:`.
