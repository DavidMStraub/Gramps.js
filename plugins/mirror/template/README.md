# Gramps Web plugin mirror

A mirror serves Gramps Web plugins from GitHub Pages. List the plugins in
`plugins.yaml`; on every change, a workflow builds them and publishes the
mirror to the `gh-pages` branch.

## Setting up

1. Create a repository from this template.
2. Under Settings → Pages, choose "Deploy from a branch" and the `gh-pages`
   branch, once the workflow has run for the first time.
3. Add plugins to `plugins.yaml`.
4. In the frontend config of a Gramps Web instance, add the mirror:

   ```js
   window.grampsjsConfig = {
     pluginsEnabled: true,
     pluginMirrors: [{name: 'My mirror', url: 'https://<owner>.github.io/<repo>'}],
   }
   ```

Gramps Web loads plugins only from the mirrors in its config.

## What gets published

Each plugin version is published at `/<owner>/<repo>/<sha>/` and is never
changed or removed, since trees that installed it keep loading it from
there. `/index.json` lists the version of each plugin that `plugins.yaml`
names; a plugin removed from the list stays loadable for trees that have it.

A plugin that fails to build or does not pass the checks keeps its earlier
version, and the workflow run fails so you notice.

## Following a branch

For testing, set `allow-refs: true` in `.github/workflows/mirror.yml` and
list `ref: main` instead of a `sha`. To rebuild when the plugin changes, its
repository can send a `rebuild` repository dispatch event to this one.
