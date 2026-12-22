# Gramps Web

**Free, open-source online genealogy for building family trees together, with your data under your control.**

Gramps Web is a web app for researching and building family trees, on your own or together with relatives and other researchers. Record people, events, sources, photos and family stories in your browser, and decide who can view or contribute. Start a new tree or import your existing research, for example from a GEDCOM file. You can run it on your own server or use a hosting provider.

Gramps Web is built on [Gramps](https://gramps-project.org), the open-source genealogy program, and uses the same data model. You don't need to install Gramps Desktop to use Gramps Web.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://www.grampsweb.org/screenshot-dark.png">
  <img alt="Screenshot of Gramps Web showing an ancestor tree" src="https://www.grampsweb.org/screenshot.png">
</picture>

[**Try the demo**](https://demo.grampsweb.org/) · [**Get started**](https://www.grampsweb.org/install_setup/setup/) · [**All features**](https://www.grampsweb.org/features/)


## What you can do

### Build and research

- **Grow your tree in the chart:** add parents, partners and children directly from the tree view.
- **Record your evidence:** sources, citations, repositories, notes and media for every person, family, event and place.
- **Plan your research:** keep track of open questions with research tasks, shown as a list or a board.
- **Find anything:** full-text search across all records, an advanced query language, and links that open searches on external genealogy sites.
- **Use the AI assistant (optional):** ask questions about your tree in your own language.

### Work together

- **Invite relatives and fellow researchers:** user roles decide who can view, contribute or edit.
- **Keep private things private:** mark records as private, down to a single name or event, and choose who can see them.
- **Review every change:** a full revision history shows who changed what and lets you undo changes.
- **Tag people in photos:** faces are detected automatically, so relatives can help identify ancestors.

### Explore and share

- **Charts:** ancestor, descendant, hourglass, relationship and fan charts, plus lifespans on a common time axis.
- **Maps and timelines:** see where and when your family lived, including on historical maps.
- **Stories:** write blog posts about your research and share them with your family.
- **DNA:** a chromosome browser for DNA matches, and Y-DNA haplogroup analysis.
- **Reports:** generate almost all the printable reports Gramps Desktop offers.

### Keep control of your data

- **No lock-in:** import from and export to GEDCOM and Gramps XML, and download all your data, media and user accounts at any time.
- **Use it anywhere:** works on phones, tablets and computers, can be installed as an app, and is available in more than 50 languages.


## Do I need Gramps Desktop?

No. You can create, import and edit your whole family tree in Gramps Web.

If you already use [Gramps Desktop](https://gramps-project.org) or want to use both, the [Gramps Web Sync add-on](https://www.grampsweb.org/administration/sync/) synchronizes your data in both directions.


## Try it out

The [live demo](https://demo.grampsweb.org/) lets you explore Gramps Web without installing anything.

Log in with one of the users `owner`, `editor`, `contributor` or `member`. The password is the same as the user name. Each user has a different role.

The demo is reset regularly, so your changes are temporary. Some features, such as the AI assistant, are not available in the demo.


## Get started

Gramps Web runs on a server and you use it in your web browser. You can:

- **Self-host** with Docker on your own hardware (a Raspberry Pi is enough) or on a cloud server.
- **Use a hosted instance**, with no installation or maintenance.

See [Install/Setup](https://www.grampsweb.org/install_setup/setup/) for both options.


## Documentation

The documentation is at [www.grampsweb.org](https://www.grampsweb.org/):

- **[Features](https://www.grampsweb.org/features/):** what Gramps Web can do
- **[Install/Setup](https://www.grampsweb.org/install_setup/setup/):** self-hosting and hosted options
- **[Administration](https://www.grampsweb.org/administration/admin/):** managing users, imports, backups and synchronization
- **[User Guide](https://www.grampsweb.org/user-guide/):** using Gramps Web day to day
- **[Developers](https://www.grampsweb.org/development/dev/):** architecture and development setup
- **[Contribute](https://www.grampsweb.org/contribute/contribute/):** ways to help the project
- **[Get Help](https://www.grampsweb.org/help/help/):** support resources and FAQs


## About this repository

This repository contains the Gramps Web user interface (frontend). The server side is in the [Gramps Web API](https://github.com/gramps-project/gramps-web-api) repository.


## Contribute

We'd love your feedback and contributions! See the [contribution guidelines](CONTRIBUTING.md) to get started. You can also help [translate Gramps Web](https://www.grampsweb.org/development/frontend/translation/) into your language.


## Reporting issues

Report problems with the user interface here. Report server-side issues in the [Gramps Web API](https://github.com/gramps-project/gramps-web-api) repository. If you're not sure which one applies, see [Get Help](https://www.grampsweb.org/help/help/).
