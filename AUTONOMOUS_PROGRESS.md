# Autonomous progress

This branch holds only tracking files. Do not open a pull request from it.

## How to resume
1. Read this file, `CONTRIBUTION_REGISTRY.md` and `NEXT_TASKS.md` on this branch.
2. Fetch upstream `main` and the fork's branches. Check open upstream PRs again before building anything.
3. One branch per new contribution, from upstream `main`. Commit as `zakaryaahm3d` with the GitHub account's verified email, no AI names or co-author lines. Confirm `gh api user -q .login` is `zakaryaahm3d` before pushing.
4. Push only to the fork. Never open a PR. Do not push to `feat/backup-interchange-doctor` except to fix its five changes: it is the head of upstream PR #49, so pushes there are public at once.
5. Run the checks in `browser-studio/` (typecheck, test, test:runner, check:boundaries, notices, stubs, build, `STUDIO_SCREEN=desktop` then `phone` for `scripts/check-screens.mjs`; they share port 4747, so run one at a time) and `node --test` for `runtime/`.

The working environment is a temporary cloud session and may not survive. Only what is pushed to the fork is safe.

## Current status (2026-12-30)
- Last completed: drafts across tabs, `fix/drafts-across-tabs` at `0f2f925`.
- Also completed: C-07 media types, `fix/unsupported-media-types` at `d182b32`.
- Also completed: C-09 subtitle import, `fix/subtitle-import` at `d10c2b4`.
- On 2026-12-30 12:50 (Karachi) the owner asked for pull requests to be opened for the finished branches and new fixes. This replaces the earlier "never open pull requests" rule for those. Not yet opened: the built-in browser is waiting for the owner's GitHub passkey. Branches: fix/drafts-across-tabs, fix/unsupported-media-types, fix/subtitle-import, fix/mention-keyboard.
- Current task: none in progress. A follow-up is scheduled in the session for 2026-12-30 14:30 Asia/Karachi.
- Blockers: none. One screen check always fails on an outside link (`https://higgsfield.ai/`, HTTP 503).

## History
| Date | Work | Branch | Commit |
| --- | --- | --- | --- |
| 2026-12-30 | Studio backup and restore | feat/backup-interchange-doctor | e96de1e |
| 2026-12-30 | Timeline export for other editors | feat/backup-interchange-doctor | e7982aa |
| 2026-12-30 | Local setup check | feat/backup-interchange-doctor | 98dbd7d |
| 2026-12-30 | Voice line lost on split | feat/backup-interchange-doctor | aae7a6c |
| 2026-12-30 | Resume checkpoint download | feat/backup-interchange-doctor | 212a7f9 |
| 2026-12-30 | Drafts across tabs | fix/drafts-across-tabs | 0f2f925 |
| 2026-12-30 | Shared files with BMP, MKV, M4V, MOV | fix/unsupported-media-types | d182b32 |
| 2026-12-30 | Subtitle import | fix/subtitle-import | d10c2b4 |
| 2026-12-30 | Keyboard choice of @ elements | fix/mention-keyboard | 5db2058 |
