@AGENTS.md

## This fork

- After every change to `apps/web`, rebuild and install it into the folder the desktop app
  loads (`customFrontend.directory` in `~/.t3/userdata/desktop-settings.json`):
  `cd apps/web && PATH="$PWD/../../node_modules/.bin:$PATH" vp build && rsync -a --delete dist/ ~/T3CodeFrontends/imessage/`.
  Then tell Jason to reload the window (Cmd+R). Jason asked for this, so it overrides the global rule that
  keeps development builds off JDC-MBA.
