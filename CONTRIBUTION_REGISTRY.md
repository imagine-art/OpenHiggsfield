# Contribution registry

Originality means: not found in upstream `main`, its branches, fetched PR code and the searches made. It is not a claim that nobody has built it elsewhere. Some upstream issue and PR pages and GitHub search could not be read.

| ID | Found | Candidate | Originality check | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| C-01 | 2026-12-30 | Whole-studio backup and restore | Only per-project files exist | High | Implemented (in PR #49) |
| C-02 | 2026-12-30 | OTIO / FCP7 XML / SRT export of linked edits | XML export existed for layered artwork only | High | Implemented (in PR #49) |
| C-03 | 2026-12-30 | `--doctor` local setup check | No diagnostic command in runtime | Medium | Implemented (in PR #49) |
| C-04 | 2026-12-30 | Splitting a shot drops a waiting voice line | No fix in main or PRs | High | Implemented (in PR #49) |
| C-05 | 2026-12-30 | Single checkpoint downloads restart from zero | Packs resumed, single files did not | Medium | Implemented (in PR #49) |
| C-06 | 2026-12-30 | Two tabs erase each other's drafts (Episodes, guided studios, storyboard, Camera Moves, film stills) | Upstream #18/#19 covers Comic, Series, Motion Design only; no open PR seen for the rest | High | Implemented, `fix/drafts-across-tabs` |
| C-07 | 2026-12-30 | BMP, MKV, M4V, MOV stop edit export or give a film project that will not open | No fix in upstream main; one web search found none | High | Implemented, `fix/unsupported-media-types` |
| C-09 | 2026-12-30 | Subtitle files: UTF-16 and single-digit hours rejected, older encodings load garbled, empty cues refuse the file | No open PR ref seen changing the parser (#22 touches nearby editor files); one web search found nothing | Medium | Implemented, `fix/subtitle-import` |
| C-10 | 2026-12-30 | @ element list only offers its first item to the keyboard; Enter fires during input composition | No open PR changes `kit/composer.tsx` | Medium | Implemented, `fix/mention-keyboard` |
| C-08 | 2026-12-30 | Restore in "replace" mode may leave an old draft revision mark, letting an open tab overwrite restored work | Part of C-01's own code | Low | Deferred after reading the code: it needs a backup holding a draft that has no revision mark, restored over a marked one. Not reproduced |

## Rejected
| Candidate | Reason |
| --- | --- |
| List original files before sharing | Upstream PR #26 |
| Export codec compatibility | Upstream PR #22 |
| Animatic audio | Upstream PR #24 |
| Storyboard split and merge | Upstream PR #35 |
| Storyboard undo and redo | Overlaps open PRs |
| Reframe keyboard and translation | Upstream PR #27 |
| Provider retry and backoff | Already exists |
| Local server hardening | Already hardened |
| Keyboard editing in the linked editor | Already exists |
| Team server fixes | Reviewed, nothing worth changing |
| Contest and trash cleanup concern | Looked at, not a bug |
| Runner product-page fetch and local helper access checks | Read on 2026-12-30, already hardened |
