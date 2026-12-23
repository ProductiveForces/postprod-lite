# Post Prod Lite -- versions

## Contents

- `postprod-lite_development-local/` -- active development scratch pad. Edit here.
- `*.bundle` -- git bundles (full history) for stable versions.

## Workflow

1. EDIT
     in `postprod-lite_development-local/`.

2. TEST 
     With Python: `cd postprod-lite_development-local && python3 -m http.server 8000` OR in VS Code Live.

3. RSYNC - When ready -- rsync to repo:
    DRY RUN of rync. 
     If you ever do edit the repo directly (habit slip, one-line fix, "I'll just quickly change this") -- the rsync with --delete from a stale development-local will silently revert it. The dry-run catches this:
    
        `rsync -avn --exclude='.git' --exclude='.DS_Store' --delete ~/postprod-lite_versions/postprod-lite_development-local/ ~/postprod-lite/`

    WHAT TO EXPECT:
     The -n (dry-run) prints every change without executing. Read the output:
     - sending incremental file list -- normal -- proceed
     - deleting ... lines -- files that exist in the repo but not in dev
        - Expected: if you deleted them in dev -- proceed
        - Not expected: --> the dev folder is stale -- go to "Recovery" below
     - Only in ~/postprod-lite/: ... -- the repo has files the dev folder doesn't
        - If unintended -- the dev folder is stale -- Recovery below
        - If intended (dev folder was re-copied and those files are gone) -- check carefully
        - Never run the real sync without reading the dry-run output. This is the single guard against silently reverting repo work.

   UNDESIRED RESULTS
    If the dry-run shows deleting lines for files you didn't intend to remove -- the dev folder is stale, restore the file from repo first, then rsync the other direction:
        `rsync -av --exclude='.git' --exclude='.DS_Store' ~/postprod-lite/ ~/postprod-lite_versions/postprod-lite_development-local/`
    That's the "reset dev folder to match repo" command -- the reverse sync. Having both directions handy makes the structure safe.

    RUN RSYNC
        `rsync -av --exclude='.git' --exclude='.DS_Store' --delete ~/postprod-lite_versions/postprod-lite_development-local/ ~/postprod-lite/`

4. COMMIT
     In `~/postprod-lite/`: `git status`, `git add -A`, commit, push.
        `cd ~/postprod-lite`
        `git status`    # review what changed -- confirm it matches the intended diff
        `git diff --stat`               # file + line counts
        `git add -A`
        `git commit -m "vX.Y.Z: <summary>"`

5. VERIFY
     Hard reload the Pages URL -- Cmd+Shift+R (Mac) / Ctrl+Shift+R (Win/Linux) -- confirm the change is live, console clean.

6. RELEASE - TAG + BUNDLE
    TAG
       `cd ~/postprod-lite`
        `git tag -a vX.Y.Z -m "Post Prod Lite vX.Y.Z -- <one-line summary>"`
        `git push origin vX.Y.Z`
    BUNDLE - FULL_HISTORY SNAPSHOT
        `cd ~/postprod-lite`
        `git bundle create ~/postprod-lite_versions/postprod-lite-vX.Y.Z.bundle --all`
    VERIFY BUNDLE - DO ONCE
        `git clone ~/postprod-lite_versions/postprod-lite-vX.Y.Z.bundle /tmp/bundle-check`
        `cd /tmp/bundle-check`
        `git tag -l`      # expect all tags up to and including vX.Y.Z
        `git log --oneline -1`       # expect the release commit
        `cd ~ && rm -rf /tmp/bundle-check`
    RESTORE - IF NEEDED
        `git clone ~/postprod-lite_versions/postprod-lite-vX.Y.Z.bundle ~/postprod-lite-restored`

    The clone is a fully functional git repo -- all branches, all tags, all history at the point of that bundle. Any file from any tagged release is recoverable with `git checkout vX.Y.Z -- path/to/file`

    BUNDLE POLICY
     One bundle per release -- not per version tag. A bundle contains the full history up to and including that release. Later commits are included in later bundles. The v2.4.1 bundle already contains v1.5.0, v2.0.0, v2.1.0, and v2.1.1 in its history -- the individual tags are inside, not separate bundles.
     
     Take a new bundle when:
        - A new tag is created (v2.5.0, v2.6.0, ...)
        - After a significant change in main that you want archived
        - Periodically as a belt-and-suspenders backup (monthly is plenty)

     Old bundles can be kept indefinitely -- they're small (a few hundred KB -- the full history of this app fits comfortably). Or prune -- once a newer bundle exists, older ones still have unique value only if you need to restore to a state before the newest bundle's history (rare -- the newest bundle contains all tags anyway).

## Rule

Do not edit `~/postprod-lite/` directly. It receives changes only via rsync.