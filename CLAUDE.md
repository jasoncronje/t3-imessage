@AGENTS.md

## This fork

- After every change to `apps/web`, rebuild so the running app picks it up:
  `cd apps/web && PATH="$PWD/../../node_modules/.bin:$PATH" vp build`. Then tell Jason to
  reload the window (Cmd+R). Jason asked for this, so it overrides the global rule that
  keeps development builds off JDC-MBA.
