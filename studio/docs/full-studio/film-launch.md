# Film portrait

At `/soul-cinema`, choose **Set up a shot** to describe a still, or select a color study below the main artwork. A study loads an editable description. The illustrations show framing ideas and come from our own SVG drawing of an evening railway.

- Start from text to open Image with the Film portrait recipe. Choose one of eight frame shapes. The extra-wide 21:9 option crops a 16:9 render after generation.
- Add a starting picture from the Library or the device picker to open Edit with Qwen Edit 2511. The Film portrait recipe only accepts text. Edit handles the picture and instructions together.
- The links below lead to Cinema, Storyboard and Video. Review the selected model, setup and any applicable cost in the studio before generating. Opening the brief or a draft never starts a generation.

The existing [Fuobe](https://github.com/workingprototype/Fuobe) catalog, draft reader and media picker handle the handoff. We reuse the app’s [Radix](https://github.com/radix-ui/primitives) dialog for focus, dismissal and keyboard controls. Both projects use MIT. A separate image editor would duplicate the studio’s upload, privacy and model controls.

## Review

The signed-out reference has a 52 px navigation bar and a full-width hero at 390 px. At 1440 px it insets the hero with round corners and places the wordmark above the title. The phone stacks a short action above a swipeable row. Our version keeps the studio’s own navigation and original illustrations. The action leads into a private shot brief. It does not need an external account.

| Path | 1440 × 960 | 390 × 844 |
| --- | --- | --- |
| `/soul-cinema` | 52 px header, inset 1320 × 848 hero, 64 px title, three lighting studies | 52 px header, full-width 390 × 532 hero, 28 px title, horizontal lighting studies |
| Image handoff | 21:9 crop and evening train prompt | 9:16 frame and the selected prompt |
| Edit handoff | Uploaded illustration and relighting instructions | Same flow in the compact composer |

## Replay

Run these commands against a disposable, illustrated owner build with demo mode off. Point `CHROMIUM_PATH` to local Chrome if necessary. The script draws a new landscape, uploads it through the picture tile and removes only its own upload on exit. It checks for overflow, invalid input, sample changes, shape selection, the exact text and model in both destination composers and the reference in Edit. It blocks other mutations and external requests. No image generation is part of the check.

```sh
node scripts/check-film-launch.mjs --run 3435
node scripts/check-film-launch.mjs
node_modules/.bin/vitest run tests/soul-cinema-launch.test.ts tests/launch-draft.test.ts tests/soul-fixes.test.ts tests/home-first-paint.test.ts tests/shell-logic.test.ts --maxWorkers=1
```

The production replay verified both handoffs at each width and saved 16 captures in `coverage/film-launch`. We initially saw a phone tap land before the dialog was interactive. The action and study buttons now stay disabled until the client is ready. A repeated run passed on both screens. The 95 focused tests passed. A side-by-side review confirmed the inset hero, phone card layout and navigation treatment. Our CTA and title widths follow the original studio wording instead of the reference wordmark.
