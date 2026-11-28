# Gramps Web plugins

The official mirror of Gramps Web plugins, served at
`https://plugins.grampsweb.org`, and the workflow that builds it, which
anyone can use for a mirror of their own.

## Publishing a plugin

Start from the
[plugin template](https://github.com/gramps-project/gramps-web-plugin-template).
When a version is ready, open a pull request adding your repository and the
commit to `plugins.yaml`:

```yaml
plugins:
  - repo: owner/repo
    sha: 0123456789abcdef0123456789abcdef01234567
```

Merging the pull request publishes that version. For a new version, open a
pull request that changes the commit.

## What gets published

The workflow builds each listed plugin with `npm ci && npm run build` and
publishes its `dist/plugin.js` and `manifest.json`:

```
/<owner>/<repo>/<sha>/plugin.js
/<owner>/<repo>/<sha>/manifest.json
/index.json
```

- `plugin.js` must not contain `import` statements or `import()`, since
  Gramps Web checks the file against a hash and nothing it loaded would be
  checked.
- Each `key` in the manifests is listed once per mirror.
- A published version is never changed or removed, since trees that
  installed it keep loading it from there. `index.json` lists the version
  of each plugin `plugins.yaml` names.
- A plugin that fails to build or does not pass the checks keeps its
  earlier version, and the workflow run fails.

Plugin code only runs in the build job, inside a container, without token
permissions or secrets. The job that publishes only reads what was built.

## Running your own mirror

A mirror is a repository with a `plugins.yaml` like the one above and this
workflow:

```yaml
name: Mirror
on:
  push:
    branches: [main]
    paths: [plugins.yaml]
  workflow_dispatch:
  repository_dispatch:
    types: [rebuild]
jobs:
  mirror:
    uses: gramps-project/gramps-web-plugins/.github/workflows/build-mirror.yml@v1
    permissions:
      contents: write
    with:
      allow-refs: false
      # cname: plugins.example.org
```

After the first run, choose the `gh-pages` branch under Settings → Pages.
Then add the mirror to the frontend config of your Gramps Web:

```js
window.grampsjsConfig = {
  pluginsEnabled: true,
  pluginMirrors: [{name: 'My mirror', url: 'https://<owner>.github.io/<repo>'}],
}
```

Gramps Web loads plugins only from the mirrors in its config.

For testing, set `allow-refs: true` and list `ref: main` instead of a
`sha`; the plugin is then built anew on every run. To rebuild when it
changes, the plugin's repository can send a `rebuild` repository dispatch
event to the mirror.

## Testing locally

```sh
npm ci
node publish.mjs out ../my-plugin owner/my-plugin   # after building it
node serve.mjs out 8003
```

With `pluginMirrors: [{name: 'Local', url: 'http://localhost:8003'}]`, a
local Gramps Web installs from there.
