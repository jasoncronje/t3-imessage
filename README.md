<p align="center">
  <img src="./assets/prod/t3-black-web-icon-192x192.png" width="80" height="80" alt="" />
</p>

<h1 align="center">t3-imessage</h1>

<p align="center">An unofficial messaging-style frontend for the T3 Code desktop app.</p>

> [!IMPORTANT]
> **Unofficial project.** t3-imessage is an independent fork based on the [T3 Code](https://github.com/pingdotgg/t3code) source code. It is not affiliated with, endorsed by, or maintained by T3 Tools, Inc. or Apple Inc. T3 Code is a trademark of T3 Tools, Inc. iMessage is a trademark of Apple Inc.

<p align="center">
  <img src="./.github/readme/light.png" width="49%" alt="A thread shown as message bubbles beside a conversation list, in light mode" />
  <img src="./.github/readme/dark.png" width="49%" alt="The same thread in dark mode" />
</p>

## What changes

- Threads read as conversations: your prompts and the agent's replies are message bubbles, with quieter tool calls between them.
- The sidebar lists threads like conversations, with a preview of the latest message.
- Done, Working, Snoozed, and Settled filters sit above the list. On macOS, press `Ctrl+1` to `Ctrl+4` to switch.
- Each thread has its own stash for saved prompts, with optional auto-send when the agent finishes.
- Light and dark modes are both supported.

Only the web frontend is customized. The server, desktop, mobile, and marketing code comes from upstream and is not distributed by this project.

## Before you install

- **Only use code you trust.** A custom frontend runs with your desktop app's permissions. It can read conversations, access connected environments, and run commands. Review the code first and use it at your own risk.
- **Match versions.** This fork is based on T3 Code `v0.1.17-nightly.20261215.6253`. Other desktop versions may not work.

## Install

You need the T3 Code desktop app, Git, and [Vite+](https://viteplus.dev).

```sh
git clone https://github.com/jasoncronje/t3-imessage.git
cd t3-imessage
vp i
cd apps/web
vp build
```

In the T3 Code desktop app, open **View → Use Custom Frontend…**, choose the `apps/web/dist` folder, then select **Trust and Use**.

To update, run `git pull`, `vp i`, and `vp build` again. See [custom frontends](./docs/user/custom-frontends.md) for live development and for returning to the standard frontend.

## Where the changes live

Most of the theme is in [`apps/web/src/imessage`](./apps/web/src/imessage). The rest is spread through the upstream components it changes. The other documentation in this repository is upstream's and describes T3 Code itself.

Please report problems with this frontend here, not to the T3 Code maintainers.

## License

The source code is under the [MIT License](./LICENSE), copyright T3 Tools Inc. The license does not cover T3 Tools' trademarks. See [TRADEMARK.md](./TRADEMARK.md).
