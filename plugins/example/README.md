# Gramps Web plugin template

A starting point for a [Gramps Web](https://www.grampsweb.org/) plugin. It
adds a view at `/plugin/example/overview` and a card on the dashboard. See
the [plugin SDK](https://www.npmjs.com/package/@gramps-web/plugin-sdk) for
everything a plugin can use.

## Starting a plugin

1. Create a repository from this template.
2. In `manifest.json`, choose a `key`: lowercase words joined by hyphens,
   such as `dna-stats`. It names the plugin in the app, so it must not be
   taken on the mirror you publish to. Set `name`, `description` and
   `version`.
3. Rename the elements in `src/plugin.js` so that their names start with
   your key, e.g. `dna-stats-overview`.
4. Choose a license for your plugin and add it.

## Developing

```sh
npm install
npm run dev
```

This rebuilds `dist/plugin.js` on every change and serves it with
`manifest.json` at `http://localhost:8002`. In the frontend config of a
local Gramps Web, set

```js
window.grampsjsConfig = {pluginDevUrl: 'http://localhost:8002/plugin.js'}
```

and reload: Gramps Web loads the plugin from there, and lists it under
Settings → Plugins.

Translations go in `translations/<lang>.json`, one object of strings per
language. They are bundled into the plugin when it is built.

## Publishing

`npm run build` must produce `dist/plugin.js` as a single file without
`import` statements or `import()`, which the Rollup config here does.

To publish on the official mirror, open a pull request adding your
repository and the commit to `plugins.yaml` in
[gramps-web-plugins](https://github.com/gramps-project/gramps-web-plugins).
The mirror builds the plugin itself from that commit with
`npm ci && npm run build`, so commit `package-lock.json`.
