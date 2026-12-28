# Contributing to the Gramps Web Frontend

Thank you for your interest in contributing! Gramps Web is maintained by very few people in their spare time, so a little structure goes a long way. Everything below exists to make your contribution easier to act on.

## Where does it go?

| Your situation                                          | Where                                                                                        |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Trouble installing, deploying or configuring Gramps Web | [Gramps forum](https://gramps.discourse.group/c/gramps-web/28)                               |
| A question, or you're not sure it's a bug               | [Gramps forum](https://gramps.discourse.group/c/gramps-web/28)                               |
| A bug or idea in the user interface                     | [issue here](https://github.com/gramps-project/gramps-web/issues)                            |
| A feature for a special use case or workflow            | Perhaps a [plugin](https://www.grampsweb.org/plugins/), see [below](#core-feature-or-plugin) |
| Something server-side (API, search, import/export)      | [gramps-web-api](https://github.com/gramps-project/gramps-web-api/issues)                    |

For setup problems the forum will usually get you an answer faster, since many more configurations are running out there than we could ever test.

## Issues

Describe the problem: what happened, what you expected, and how to reproduce it. That is the part only you can provide.

If you have an idea about the cause or the fix, put it in the optional section at the end and keep it brief. Leaving it empty is completely fine. A clearly described problem is already the most useful thing you can send us.

Please keep issues as short as they can be while still complete. We read every word, and a long issue takes longer to act on.

## Core feature or plugin?

Every feature in Gramps Web has to be maintained, translated and understood by all users, so we keep the core to things that are useful to most of them. If your idea serves a more specific need, a plugin may be a better home for it. Plugins can add their own pages and dashboard cards, and you can build and publish one without waiting for us.

See the [existing plugins](https://www.grampsweb.org/plugins/) and the [developer guide](https://www.grampsweb.org/development/plugins/). The plugin API is still experimental, so if it lacks something you need, please open an issue. Not sure which it is? Ask in the [forum](https://gramps.discourse.group/c/gramps-web/28).

## Pull requests

**Please open an issue first and wait for a reply**, for anything beyond a typo or an obvious one-line fix.

There is a good reason for this. Reviewing a pull request costs a maintainer many times what reading an issue costs. An issue lets us reply with "yes, go ahead", "let's solve it differently", or "someone is already on it" while your evening is still free. An issue and a pull request opened five minutes apart leave no room for that conversation.

So please send issues freely. Contributions are genuinely welcome, and this is mostly about the order they arrive in.

In the pull request itself, link the issue and describe the change and how you tested it. The problem description belongs in the issue, so there is no need to repeat it here.

## Using AI assistants

Using an AI assistant to help write code, issues or pull requests is fine. Two things we ask:

**Read it before you post it.** You are the author, and follow-up questions come to you. Posting text that nobody has read shifts the work onto us.

**Post as yourself.** An assistant should never write as though it were a human contributor.

And please keep the human parts human. A greeting, a thank you, a sentence about what you were actually trying to do when you hit the bug: that is very often the part that tells us what the real problem was.

If you point an agent at this repository, [AGENTS.md](AGENTS.md) holds the project conventions and a short version of the rules above.

## Development

Setup, coding standards and API details are in the [developer documentation](https://www.grampsweb.org/development/dev/). Please include tests and documentation updates where applicable.

## Code of conduct

Please read and follow our [Code of Conduct](CODE_OF_CONDUCT.md).
