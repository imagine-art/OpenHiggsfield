# Community in a private studio

## Using the gallery

Open **Community** to browse the illustrations included with the studio. Select a project or its creator. Search by title, creator, category or description. **Follow** remembers a creator on this device. Select **Creators → Following** to find their projects again.

A project marked **View only** has no remix action. On a project with a prompt, **Remix prompt** opens the Image or Video editor with just those words. Review the settings and choose a model there. Opening an editor starts no generation.

The studio owner can use **Add work** to choose one image or clip from Library. Check the credit, audience and sharing rights before submitting. Viewing is the default. To let members reuse words, turn on the prompt option and write the text you want to offer. Members can save copies of the media they can see. Always check the visible picture, audio, captions and any personal information before sharing.

**Remove listing → Stop sharing** withdraws that listing and blocks new media requests. Library keeps the original. The studio cannot recall copies that someone already saved. Signed-out visitors see only the original examples. The app does not turn existing private links into gallery entries.

## Access checks

- A separate local SQLite table stores approved projects. There is no automatic import from Library, public links, folders or generation history.
- The gallery checks owner status, file ownership, media type, moderation, generation status, trash and the saved file version. Member responses omit internal filenames, asset IDs, generation data and original prompts. Stored file responses use the studio’s existing metadata filter and support byte ranges.
- Account holders can read the selected work through the local feed and media routes. Only the owner can list or withdraw a work. This is a gallery within one installation. It has no external network of profiles, global follower totals, awards or remote publishing.
- The private database tests use real temporary images, including embedded text that must disappear from the response. They cover a new install, existing private shares, rejection of account files, malformed permissions, missing files, replacement, transfers, hidden work, trash, withdrawal, metadata and byte ranges. No live sign-in was used.

## Public screen comparison

The original local route returned a missing-page screen. The review compares the public layouts with the local implementation at 1440 × 960 and 390 × 844. The studio uses original text, illustrations, silent motion studies and colours. Only the local screenshots are saved.

| Public route | Desktop and phone comparison |
| --- | --- |
| Community (`/community`) | The dedicated navigation occupies 52 px on desktop and 100 px on phones. The spotlight starts at y68 and y100 respectively. Its local height is 652 and 529 px, against public 653 and 532 px. The selected item, creator link and controls sit below the artwork. Playback starts on demand. |
| Projects (`/community/projects`) | Four columns on desktop and two on phones. The first tile starts at x32 y124, width 332, and x16 y172, width 171. Filter chips distinguish locally shared work and permission to remix. The reference includes play counts and publisher dates. Original drawings have neither. |
| Creators (`/community/creators`) | Desktop uses a 416 px profile column and a horizontal project strip. Phones stack a 56 px avatar and credit above projects. Local credits and collections replace remote account biographies. Following is local to the browser. |
| Gallery (`/community/generations`) | A mixed-aspect gallery uses five desktop columns and two phone columns. The first items start at y124 or y172. The viewer can save a project on this device. Selecting an item opens the original aspect ratio. |
| Originals (`/community/originals`) | A large lead selection is followed by a horizontal thumbnail strip. On desktop the lead fills 720 px vertically. On phones its artwork begins below the navigation and fills 456 px. The local work is silent, with explicit playback controls. |
| Guides (`/community/blogs`) | The same three-column desktop and one-column phone structure holds first-party lessons with project links. Local filtering and title order are available. No external articles are republished. |
| Challenges (`/community/contests`) | Portrait cards are 384 × 512 on desktop and 269 × 358 on phones. Local exercises track completion on this device. There is no sponsored competition, ranking, submission service or payment. |
| Project A (`/community/projects/1138fb0a-b029-4a8c-b843-505edb8422c6`), Project B (`/community/projects/31f53876-d3af-4b73-ad9e-07e1e392fbcf`), Project C (`/community/projects/fc7c41f7-c2f3-47a2-8948-a3ba00b22e61`) | Compared against local motion studies with and without prompt access. The player starts at x32 y100, 1012 × 569 on desktop with a related-work column. On phones it starts at x16 y148, 358 × 201 above the title. External IDs deliberately open the unavailable state with local alternatives. No external project was imported. |

## Reproduce

Use a disposable owner install on localhost without any keys or listings. Set CHROMIUM_PATH to a local Chrome executable if needed.

```sh
node_modules/.bin/vitest run tests/community*.test.ts tests/viewer-storage.test.ts --maxWorkers=1
node scripts/check-community-views.mjs --run PORT
node scripts/check-community-views.mjs
```

The browser check uses only loopback requests. It checks the project, creator and guide paths, view-only restrictions, recovery from an interrupted gallery request and the exact prompt arriving in the Image editor. It does not submit models or share any file. Local captures and measurements are under coverage/community-views.

## Reuse

The implementation uses [Fuobe](https://github.com/workingprototype/Fuobe) for media metadata filtering, file streaming and viewer storage, [TanStack Query](https://github.com/TanStack/query) for request state, [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) for local records and [Radix](https://github.com/radix-ui/primitives) for dialogs. These existing MIT dependencies retain their notices. [Giscus](https://github.com/giscus/giscus) requires an external discussion service. [React Photo Album](https://github.com/igordanchenko/react-photo-album) targets still photographs. The mixed local feed uses CSS columns so video and procedural drawings work with the same permission checks.
