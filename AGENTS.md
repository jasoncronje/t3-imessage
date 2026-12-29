# t3-imessage

An unofficial messaging-style web frontend for the T3 Code desktop app, forked from [pingdotgg/t3code](https://github.com/pingdotgg/t3code). This repository keeps only what the web build and its checks need. The desktop app supplies the server.

## Layout

- `apps/web`: the frontend. Most of the theme is in `apps/web/src/imessage`; the rest is edits to upstream components.
- `packages`: the upstream packages the frontend imports, plus their test helpers.
- `oxlint-plugin-t3code`, `scripts`, `patches`, `third-party-licenses`: linting, build helpers, dependency patches, and license notices.
- `native/libghostty-vt`: the source of the prebuilt terminal WebAssembly, its license, and headers that tests read.

## Working here

- Keep edits to upstream files small. Every changed line can conflict in the next update.
- Never start a server against `~/.t3/userdata`. It is the live T3 Code database.
- Leave `VITE_HTTP_URL` and `VITE_WS_URL` unset. The desktop app supplies the backend address.
- Translate new text in `apps/web/src/i18n/translations`. Run `vp run i18n:generate` in `apps/web`, then `vp fmt` on that folder.
- Use this project's own name and logo, not T3's. See [TRADEMARK.md](./TRADEMARK.md).

## Checks

- `vp run check`: format, lint, and types.
- `vp run i18n:check`: translation catalogs.
- `vp test run <files>`: the tests for what you changed.
- `vp build` in `apps/web`: the production build.

## Updating from T3 Code

The frontend must match the installed desktop app, so update to the tag for the version in **About T3 Code**, not to upstream's `main`.

1. Commit any open work and start a branch. Run `git fetch upstream tag v<version> --no-tags`.
2. Run `git merge v<version>`. Upstream still changes folders this fork removed, so expect conflicts there. Keep them deleted, and also delete anything new outside the layout above.
3. Resolve conflicts in the remaining files. Keep this fork's design and adopt upstream's new APIs. For `pnpm-lock.yaml`, take upstream's version and let `vp i` trim it.
4. If the frontend now imports a removed package, restore that package from the tag. If `vp i` reports unused patches, remove them from `pnpm-workspace.yaml` and `patches`.
5. Run the checks, build, and view the result in the desktop app. Then change the version in `README.md`.
