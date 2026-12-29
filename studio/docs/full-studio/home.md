# Starting and finding work

Home offers a hardware check and a manual model choice. Once configured, use **Start creating** to move to the composer. Selecting Video and entering a prompt keeps a draft in that tab. **New creation** clears the Home prompt and starts in Image, leaving the separate Image studio draft alone.

Open the account menu or **You** on a phone, then **Profile** for private projects and recent results. A project name also works in global search. Project titles and links come from the current viewer’s studio requests. Project prompts and briefs are excluded from that menu.

## Layout review on 29 December 2026

The public home (`/`) and the illustrated build were compared at 1440 × 900 and 390 × 844. Only the studio’s own artwork, text, prompts and type are used. Public geometry was read in an isolated browser. Local images remain in the ignored coverage directory.

| Area | Public reference and earlier difference | Current local measurement and check |
| --- | --- | --- |
| Top bar | The desktop bar was 101 px tall with two rows. Mobile was 56 px tall. | The header is 52 px at both sizes. At 1440 px, the single row holds the studio menu, direct links and search without clipping. Mobile keeps the bottom navigation and search. |
| Featured studios | The previous first card was 376 × 203 at (144, 209) on desktop and 175 × 154 at (16, 152) on mobile. | The first card now matches 512 × 320 at (20, 76) and 312 × 208 at (16, 76). The next starts at x552 and x348. Previous and Next moved the strip in both directions. |
| First-run choice | A full-width control strip was absent. | At desktop it matches 1400 × 104 at (20, 424). Mobile matches 358 × 216 at (16, 312). The studio uses that space to check hardware and offer a model choice. |
| Creation and tools | A long list pushed direct tools down the page. | Desktop creation matches 640 × 264 at (20, 576) with tools beginning at (676, 576), 237 × 124 each. Mobile matches 358 × 212 at (16, 576) followed by a two-column grid at (16, 804), 171 × 124 per tool. Each group has six distinct destinations. |
| Navigation | The public profile showed a shell without private project data. Visiting /library reached the public generator and /studios had no public equivalent. The public account guide provided the reference for finding and continuing work. | The owner can reopen a private board by name, reach the Library and open a clean composer. Phone controls leave the text field clear of the bottom tabs. The local profile is private. No public posting or account sign-in was tested. |

The previous **Start creating** link left Home hidden after a visit to Layers and Back. The composer now takes focus without an extra history entry. The illustrated production build passed that sequence at both widths. A separate check intercepted a temporary status error, used **Check connection again**, restored a Video draft after reload, opened a fresh creation and verified that the original Image studio draft was still present.

## Reproduction

Use a disposable production owner installation on loopback with no credentials, an empty workspace and no attached remote engine. Set CHROMIUM_PATH to a local Chrome executable if needed. The navigation check creates one empty board and removes only that board. All other browser writes are intercepted. No generation is submitted.

```sh
node scripts/check-home-layout.mjs PORT
node scripts/check-home-draft.mjs PORT
node scripts/check-profile-navigation.mjs --disposable PORT
node_modules/.bin/vitest run tests/profile-projects.test.ts tests/nav*.test.ts tests/search-palette.test.ts tests/phone-nav.test.ts tests/home-first-paint.test.ts tests/home-draft.test.ts --maxWorkers=1
```

Run each script without arguments to recheck the saved measurements, navigation facts, viewport dimensions and PNG digests in coverage/home-layout, coverage/home-draft and coverage/profile-navigation respectively. Generate fresh evidence for a new build or an empty checkout.
