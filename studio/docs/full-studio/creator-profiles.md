# Studio collections and cast design

`/creators` opens an index of fifteen original collections. Each byline names a body of work. There are no invented people, follower counts or public user profiles. Follow a collection, save a drawing or save a guide to find it in the corresponding filter. Saved IDs and exercise progress live in viewer-scoped browser storage. Clearing the browser data removes these marks.

Each project shows a studio illustration, a starting prompt and related reading. Open the editable prompt in Image or Video to review it. Motion studies can play or pause the moving elements. **Save drawing** exports a still vector image. The character pages share a hand-drawn portrait editor with hair, jacket, skin, glasses and backdrop choices. A separate action opens the description for review in Character Sheet. If a sheet draft exists, the person must choose whether to replace its description. Existing references, cast and details stay in that draft.

## Route map

Positions follow the destination list. The first 25 public links are mapped to local collections by page type. Public handles and article text stay out of the site. The final five routes are the studio entry pages.

| Position | Local page | Purpose |
| --- | --- | --- |
| 1 | `/creators/breakwater/guides/light` | Reading and exercise |
| 2 | `/creators/breakwater/guides/timing` | Reading and exercise |
| 3 | `/creators/breakwater/guides/pan` | Reading and exercise |
| 4 | `/creators/breakwater` | Collection and project shelf |
| 5 | `/creators/paper-wing` | Collection and project shelf |
| 6 | `/creators/red-earth` | Collection and project shelf |
| 7 | `/creators/sunroom` | Collection and project shelf |
| 8 | `/creators/field-lines` | Collection and project shelf |
| 9 | `/creators/wayfinder/projects/study-wayfinder` | Motion study |
| 10 | `/creators/paper-wing/guides/scale` | Reading and exercise |
| 11 | `/creators/paper-wing/guides/depth` | Reading and exercise |
| 12 | `/creators/paper-wing/guides/boards` | Reading and exercise |
| 13 | `/creators/parallax` | Collection and project shelf |
| 14 | `/creators/wayfinder` | Collection and project shelf |
| 15 | `/creators/cirrus` | Collection and project shelf |
| 16 | `/creators/saffron` | Collection and project shelf |
| 17 | `/creators/stillwater` | Collection and project shelf |
| 18 | `/creators/red-earth/guides/path` | Reading and exercise |
| 19 | `/creators/red-earth/guides/warmth` | Reading and exercise |
| 20 | `/creators/red-earth/guides/ink` | Reading and exercise |
| 21 | `/creators/resonance` | Collection and project shelf |
| 22 | `/creators/umbra` | Collection and project shelf |
| 23 | `/creators/low-tide` | Collection and project shelf |
| 24 | `/creators/northwind` | Collection and project shelf |
| 25 | `/creators/solstice` | Collection and project shelf |
| 26 | `/ai-avatar-generator` | Avatar builder |
| 27 | `/ai-influencer-studio` | Studio cast builder |
| 28 | `/character` | Character drawing |
| 29 | `/soul-intro` | Portrait gallery |
| 30 | `/talents-intro` | Cast guide |

## Comparison at 390 and 1440 pixels

- The public collection has a 52 px header and a 340 px sidebar. On desktop, the first project heading is 1000 × 16 at (404,332). On a phone the sidebar becomes a 426 px identity panel, the heading is 346 × 18 at (16,603) and 280 × 158 cards scroll horizontally. The local counts describe the visible work. The sections have their own filters and links.
- The reading view has an inset article and a right-hand tool panel on desktop. The phone stacks the panel under the illustration. The public title begins at (73,113) with 918 px of space desktop, or at (25,86) with 340 px on a phone. The nine original titles span two to three lines on desktop and three to six on the phone. A checklist replaces account-only interactions.
- The project page places a wide picture above the title. The 16:9 visual is 1012 × 569 on desktop and 390 × 219 on the phone. The public title began at (32,685) and (16,343). Related projects and guide links appear in the right column and stack on phones.
- The avatar entry has a centered headline, description, action and portrait rail. The public desktop heading measured 784 × 112 at (328,112), and the mobile version 358 × 108 at (16,164). Portraits has vertical illustrated cards and a central action. The cast guide opens with a full-window drawing. These artwork and naming choices are original to the studio.
- The signed-out influencer and character entries displayed a 32 px loading indicator and no usable controls. The local entries instead open the working influencer and illustrated portrait editors. The existing influencer check exercises the private editable draft and uploaded references.

## Checks

`node scripts/check-creator-profiles.mjs --source PORT` uses a disposable illustrated studio. It reads all thirty routes in [Playwright](https://github.com/microsoft/playwright) (Apache-2.0) at both sizes and checks navigation, saved work, guide progress, two SVG exports and the editable studio descriptions. The check disconnects price previews, blocks any generation and sends no artwork outside the browser. The collection viewer reuses the studio's own Community drawings, viewer storage and [Fuobe](https://github.com/workingprototype/Fuobe) (MIT) studio prompt links.

`node scripts/check-creator-profiles.mjs` verifies the screenshots, source digests and drawing exports under `coverage/creator-profiles/`. The checks in `tests/creator-profiles.test.ts` verify links, profile boundaries, reconnecting the same cast and preserving existing sheet data.
