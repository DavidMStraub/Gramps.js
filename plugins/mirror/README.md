# Gramps Web plugins

> **Experimental.** No released version of Gramps Web loads plugins yet,
> and how plugins are built and published can still change.

The official mirror of Gramps Web plugins, served at
`https://plugins.grampsweb.org`, and the workflows that build it, which
anyone can use for a mirror of their own or for their plugin's CI.

## Publishing a plugin

1. Start from the
   [plugin template](https://github.com/gramps-project/gramps-web-plugin-template).
   Its CI runs the same checks as the mirror.
2. Publish a GitHub release whose tag is the manifest's `version`, such as
   `1.0.0` or `v1.0.0`.
3. Open a pull request adding your repository to `plugins.yaml`:

   ```yaml
   plugins:
     - repo: owner/repo
   ```

   A check builds your releases and runs the mirror's checks on them. A
   maintainer reviews the plugin once and merges the pull request.

From then on, each new release is published within an hour, with its
release notes. Gramps Web offers it as an update, which owners install
themselves; nothing changes in a tree until they do. Releases marked as
pre-releases are not published here.

## What gets published

The workflow builds each release with `npm ci && npm run build` and
publishes its `dist/plugin.js` and `manifest.json`:

```
/<owner>/<repo>/<sha>/plugin.js
/<owner>/<repo>/<sha>/manifest.json
/index.json
```

`index.json` lists every plugin with its versions, newest first, each with
its commit, the hash of its code, the plugin API it needs and its release
notes. Gramps Web installs the newest version that its plugin API supports.

The checks:

- `plugin.js` must not contain `import` statements or `import()`, since
  Gramps Web checks the file against a hash and nothing it loaded would be
  checked.
- The release tag must name the manifest's `version`.
- A plugin's `key` is set by its first release and cannot change; each key
  is used by one plugin per mirror.
- A published version is never changed or removed, since trees that
  installed it keep loading it from there. A tag that is moved afterwards
  is ignored.
- A repository that is renamed or transferred, or replaced by another one
  under the same name, is not published until the listing is updated.

A release that fails to build or does not pass the checks is left out and
not tried again; the workflow run fails once so the maintainers notice. To
fix it, the author publishes a new release.

Plugin code only runs in the build job, inside a throwaway container,
without token permissions or secrets. The job that publishes only reads
what was built.

## Running your own mirror

A mirror is a repository with a `plugins.yaml` like the one above and this
workflow:

```yaml
name: Mirror
on:
  push:
    branches: [main]
    paths: [plugins.yaml]
  schedule:
    - cron: '17 * * * *'
  workflow_dispatch:
concurrency:
  group: mirror
jobs:
  mirror:
    uses: gramps-project/gramps-web-plugins/.github/workflows/build-mirror.yml@v1
    permissions:
      contents: write
    with:
      allow-prereleases: false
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

Gramps Web loads plugins only from the mirrors in its config. The build
job can only read public plugin repositories.

## Testing locally

```sh
npm ci
node check.mjs ../my-plugin                         # after building it
node publish.mjs out ../my-plugin owner/my-plugin
node serve.mjs out 8003
```

With `pluginMirrors: [{name: 'Local', url: 'http://localhost:8003'}]`, a
local Gramps Web installs from there.
