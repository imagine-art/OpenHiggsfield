# Effects library

The gallery groups 255 effects into selectable categories. Choose an effect to edit its start frame and model in Video. Use **Mix** to add another motion or effect. On phones, open the settings button first. Some models apply a primary effect at full strength. The editor explains this in place of an unavailable slider.

## Review

The signed-out comparison used public layout measurements on 29 December 2026. The desktop review used a 1440 × 900 viewport and the phone review used 390 × 844. The local run used the illustrated production build with owner access, no keys and demo mode off.

| Page | Public observation | Local observation and changes |
| --- | --- | --- |
| `/effects` at 1440 | A centred return control and 96 px title above two rows of category links. The heading starts at y166. Five staggered columns start at x19 y550 with 274 px tiles and 8 px gaps. First three heights were 487, 206 and 366 px. | Replaced the narrow uniform gallery with a centred title at y167 and five columns starting at x19 y551. The first three tiles measure 274 × 488, 274 × 209 and 274 × 363. Row height scales with available width. Our two-row studio header, wording, typeface, original artwork, local GPU readiness, search and engine filter remain distinct. |
| /effects at 390 | The public response showed an outer frame beginning at y36. The gallery itself was unavailable in this session. | The phone bar leads into the return control and a 40 px title. Categories scroll horizontally, with search and the engine choice below. Two 179 px columns start at x12 y336, with visible favourite controls. |
| `/effects/use` | Both signed-out responses returned a page shell without an inspectable editor. | A bare link opens the chooser. An unknown or repeated ID keeps the chooser usable and shows an explanation. Only an ID from the local effect collection opens the video editor. No arbitrary return URL is accepted. |

The implementation reuses the [Fuobe](https://github.com/workingprototype/Fuobe) gallery, preset catalogue and video editor under MIT. [React Photo Album](https://github.com/igordanchenko/react-photo-album) was considered for masonry. Its photo data model would duplicate our video playback queue, prefetch, favourite actions and keyboard navigation. A scoped CSS grid keeps the existing controls together. No reference-site files, artwork or copy are included.

## Verification

Run `node scripts/check-studio-effects.mjs` to verify the local measurements, captures and digests at both widths. To make a fresh recording, set CHROMIUM_PATH to the browser executable and pass `--disposable 3435` against a credential-free studio bound only to 127.0.0.1. The browser blocks external traffic and all writes. Captures and measurements are under `coverage/studio-effects/`.

Both runs restored a category with seven results, handled a long unmatched query, cleared the filters, focused the first result by keyboard, restored a favourite through reload and returned to All after its removal. They then recovered from a missing preset, opened the selected effect in the real video editor, added a second camera motion and changed its strength from 60% to 55%. The browser did not submit a generation. These checks cover the editing path. Model inference is tracked separately.
