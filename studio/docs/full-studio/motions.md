# Camera motions and combined effects

Choose **Mix** in Motions & effects, select a camera motion and a visual effect, set the effect strength and choose **Open in Video**. Add the opening picture in Video. **Mix** in the video controls adjusts or removes the secondary preset. On a phone these controls are inside Settings. **Use a driving video** opens Motion Control for a character and a performance clip.

The picker offers 107 camera moves and 245 effects with an open route that take a single starting frame. Transitions needing a second frame remain in the galleries. The model decides whether it can use the selected LoRA. The existing generation planner describes the second effect in the prompt when the target model cannot load that effect's LoRA.

## Screen review

Both public addresses `/motions` and `/motions-and-effects` returned HTTP 404 at 390 × 844 and 1440 × 900 during the 29 December 2026 comparison. There was no public editor layout at either path. The local gallery uses the same filter and selection controls as the [Effects review](./effects.md). On a phone the Mix section spans the viewport with 16 px inner margins and vertically stacked fields. At 1440 the section is 1184 px wide, centred at x128 with the selectors, slider and actions in one row. The illustrated production build uses the original procedural artwork.

Both pages reuse [Fuobe](https://github.com/workingprototype/Fuobe) under MIT. The existing composer has a dedicated handoff parser that distinguishes a shared incoming link from changes made inside a live draft. [nuqs](https://github.com/47ng/nuqs) was reviewed for URL state. A second router adapter would duplicate that distinction. The small shared serializer keeps the prompt, files, settings and anchor in place while updating only the motion and mix parameters.

## Reproduce

Run `node scripts/check-studio-motions.mjs` to verify both reviews with the 30 recorded frames and digests in `coverage/studio-motions/`. To record a new pass, set CHROMIUM_PATH to Chrome and append `--disposable 3435` against a signed-out-of-providers, credential-free, local owner installation. Browser writes and requests to other hosts are blocked.

Each viewport exercises the section tabs, category links, favourites through reload, a no-result search and its recovery, and a legacy single-preset link. A gallery mix set to 45% survives reload and opens the editor. Changing the second preset to 50% keeps the typed prompt and reopens at 50% after reload. Removing it restores the original standalone motion. A retired second preset leaves a working primary and the original prompt. An unavailable gallery pair can be reset.

Run `node_modules/.bin/vitest run tests/motion-mix.test.ts tests/home-start.test.ts tests/motion-presets.test.ts --maxWorkers=1` for the handoff and generation-plan assertions. The tests check changes to the real local model plan. They never submit a generation.
