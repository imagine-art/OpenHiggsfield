# Media review

All paths below are relative to `public/`. This inventory covers the working tree before any new renders. The brand icons were replaced and four old lockups and wordmarks were removed. A run record or a file hash identifies an output. It does not establish rights to its inputs, the likenesses shown, or redistribution. Review the original inputs and releases before publishing. Some previews show an earlier version of a recipe.

| Group | Files | Evidence in this checkout |
| --- | ---: | --- |
| previews/presets | 7,721 | The 500 entries in `src/lib/preset-previews.generated.ts` record run, engine, model and variant. `scripts/eval/lib/covers.mjs` publishes posters and clips. The same directory includes thumbnails, menus, peak frames, HD copies and before/after images. Masters are outside this tree. |
| previews/templates | 1,045 | `scripts/eval/lib/template-covers.mjs` and `src/lib/template-covers.generated.ts` connect tiles to rendered masters, frame sequences or existing preset covers. Some tiles share a source. |
| examples | 1,063 | `scripts/examples/publish-examples.mjs` publishes sample inputs and outputs. `src/lib/examples/plan.json` and `media.generated.ts` give the associations and file metadata. Source ownership is undocumented here. |
| previews/fx | 276 | `scripts/gen-fx-pairs.mjs` makes aligned before and after crops from an example's files. Its source list is external. |
| previews/live-edit | 159 | `demo.json` maps editing steps to several resolutions, including stills and live previews. No original source record found. |
| previews/film-looks | 120 | `scripts/gen-film-look-thumbs.mjs` resizes selected MOSS-Image test renders. |
| previews/release | 48 | H3 Image examples with prompts and dimensions in `src/lib/home-release.ts`. |
| previews/home | 39 | `scripts/gen-home-bento.mjs` reuses published photos and source renders for reels and posters. |
| previews/kinetic | 26 | Motion graphics photos, logos and product cutouts used by `src/lib/motion`. Verify each brand and image separately. |
| previews/chat | 17 | Portraits and workshop assets used in `src/lib/chat/catalog.ts`. Original sources unknown. |
| samples/previews | 20 | Depth layers drawn by `scripts/gen-preview-scenes.mjs` for procedural card animation. |
| samples/body-double, samples/fix-faces | 17 | Input, output and comparison demonstrations. No original source or subject releases found here. |
| samples/clean-voice | 4 | The two stills and audio pair use local masters supplied to `scripts/gen-clean-voice-demo.mjs`. |
| samples/demo-* and two sample JPGs | 9 | `scripts/gen-demo-3d.mjs` makes the mesh and its turntable. Also includes splats, three aspect-ratio clips, a grading sample and a recoloring sample. Original sources for those are uncertain. |
| brand | 3 | Original OpenHiggsfield icons retained under legacy filenames for installed shortcuts. |
| starters | 2 | Narration for the couture starters. No picture or video. |

The remaining 46 files include 23 fonts, 17 font notices and six vendor files. The vendor directory contains the [meshoptimizer decoder](../licenses/meshoptimizer-MIT.txt), the [Glint encoder](../licenses/glint-MIT.txt) and four notices.

## Repeating the inventory

Run `python3 scripts/audit-public.py > public-inventory.csv` from the checkout. The CSV contains tracked paths, sizes, SHA-256 digests and exact duplicates. Add `--base REVISION` before the redirect to compare the index with a local Git tree. Locally installed tracking runtimes and model weights are excluded.

Compared with the imported Fuobe base, 10,607 tracked files in `public` remain unchanged, including all the inherited previews. The project replaced three icons, removed four wordmarks and lockups, and added Glint and four notices. The 10,615 current paths contain 10,600 distinct Git blobs. Before redistribution, check original inputs, permissions and model terms for each group, and replace or omit anything without sufficient evidence. Review earlier Git objects separately before sharing history.

## File checks

Run `node scripts/check-public-media.mjs` after installing dependencies. It reads the tracked galleries, brand, starters and samples. It downscales each still in memory, checks the container, track type and duration of video and audio files, and lists embedded URL hosts. It never rewrites the originals. It does not play every frame or establish ownership.

The local pass decoded 9,029 images and checked 1,532 MP4 and four M4A headers. All passed. The four remaining files are a JSON description and three 3D assets. The scanner found no EXIF, XMP or IPTC records in the stills. The only URL hosts it found were the SVG namespace and a video encoder reference. Neither identifies the original subjects or inputs. Keep the review open until each retained file has a documented source and redistribution basis.

## Renamed items

Each row gives the current key and the existing file stem. Use the stem inside the group above, including its size, thumbnail, peak and before/after folders, frame suffixes and versions. For example, an effect can have both a clip and several stills. A group prefix on a tile identifies its template folder. The runtime lookup is in `src/lib/preview-files.ts`. A tile without a dedicated file can reuse another cover through `src/lib/template-covers.generated.ts`.

| Current key | Published stem | Locations |
| --- | --- | --- |
| `app-arcade-album` | `app-game-dump` | examples, presets |
| `app-beat-montage` | `app-clipcut` | examples, presets |
| `app-block-builder` | `app-brick-cube` | presets |
| `app-casting-call` | `app-commercial-faces` | examples, presets |
| `app-champion-print` | `app-victory-card` | examples, presets |
| `app-character-builder` | `app-ai-influencer` | presets |
| `app-chrome-diner` | `app-60s-cafe` | examples, presets |
| `app-city-montage` | `app-urban-cuts` | examples, presets |
| `app-city-sandbox` | `app-nano-theft` | presets |
| `app-close-sound` | `app-asmr-promo` | presets |
| `app-closet-dispenser` | `app-outfit-vending` | examples, presets |
| `app-cloud-carver` | `app-cloud-surf` | presets |
| `app-cold-shelf` | `app-fridge-ad` | presets |
| `app-color-shift` | `app-chameleon` | examples, presets |
| `app-crater-launch` | `app-volcano-ad` | presets |
| `app-decal-cut` | `app-sticker-match-cut` | examples, presets |
| `app-desert-serpent` | `app-sand-worm` | examples, presets |
| `app-detail-lens` | `app-macroshot-product` | examples, presets |
| `app-ember-horizon` | `app-burning-sunset` | examples, presets |
| `app-ink-drip` | `app-melting-doodle` | examples, presets |
| `app-lookbook-pose` | `app-outfit-shot` | examples, presets |
| `app-midnight-mask` | `app-ghoulgao` | examples, presets |
| `app-orbit-ad` | `app-bullet-time-scene` | examples, presets |
| `app-oversize-display` | `app-giant-product` | examples, presets |
| `app-pixel-easel` | `app-paint-app` | examples, presets |
| `app-pocket-wildlife` | `app-micro-beasts` | examples, presets |
| `app-quiet-handling` | `app-asmr-classic` | examples, presets |
| `app-sound-details` | `app-asmr-add-on` | examples, presets |
| `app-sparkle-decal` | `app-glitter-sticker` | examples, presets |
| `app-squad-briefing` | `app-nano-strike` | presets |
| `app-street-mission` | `app-gtai` | presets |
| `app-switch-reveal` | `app-magic-button` | examples, presets |
| `app-tabletop-closeup` | `app-macro-scene` | examples, presets |
| `app-thunder-beast` | `app-storm-creature` | examples, presets |
| `app-tokyo-cover` | `app-j-magazine` | presets |
| `app-tokyo-playbill` | `app-j-poster` | examples, presets |
| `app-unruffled` | `app-this-is-fine` | presets |
| `app-variety-tv` | `app-japanese-show` | examples, presets |
| `app-verse-stage` | `app-rap-god` | examples, presets |
| `app-virtual-neighbor` | `app-simlife` | examples, presets |
| `app-wardrobe-match` | `app-style-snap` | examples, presets |
| `app-water-orbit` | `app-bullet-time-splash` | examples, presets |
| `app-whisper-demo` | `app-asmr-host` | presets |
| `app-white-orbit` | `app-bullet-time-white` | presets |
| `canvas/effect-chain-board-pup` | `canvas/effect-chain-skatedog` | Shared cover, check manifest |
| `canvas/effect-chain-bronze-warrior` | `canvas/effect-chain-agamemnon` | Shared cover, check manifest |
| `canvas/effect-chain-dark-wings` | `canvas/effect-chain-fallen-angel` | templates |
| `canvas/effect-chain-impressionist-light` | `canvas/effect-chain-monet-muse` | templates |
| `canvas/effect-chain-skyline-stride` | `canvas/effect-chain-street-colossus` | templates |
| `effect-acrylic` | `effect-akrill` | examples, presets |
| `effect-air-rescue` | `effect-helicopter-escape` | presets |
| `effect-airborne-shoal` | `effect-floating-fish` | examples, presets |
| `effect-ape-form` | `effect-gorilla-transfer` | presets |
| `effect-arena-champion` | `effect-mighty-fighter` | examples, presets |
| `effect-backdrop-glide` | `effect-studio-slide` | examples, presets |
| `effect-big-grin` | `effect-happy-mode` | examples, presets |
| `effect-blackbird-wipe` | `effect-raven-transition` | examples, presets |
| `effect-blast-behind` | `effect-look-boom` | examples, presets |
| `effect-blast-radius` | `effect-atomic` | examples, presets |
| `effect-blue-alloy` | `effect-cold-steel` | examples, presets |
| `effect-board-pup` | `effect-skatedog` | examples, presets |
| `effect-boil-over` | `effect-boiling-point` | examples, presets |
| `effect-bristle-marks` | `effect-hand-paint` | presets |
| `effect-bronze-warrior` | `effect-agamemnon` | examples, presets |
| `effect-building-ripple` | `effect-architecture-wave` | presets |
| `effect-burst-copies` | `effect-clone-explosion` | examples, presets |
| `effect-candid-take` | `effect-act-natural` | examples, presets |
| `effect-cape-flight` | `effect-hero-flight` | presets |
| `effect-changing-worlds` | `effect-world-morphing` | examples, presets |
| `effect-cherry-shower` | `effect-sakura-petals` | examples, presets |
| `effect-chrome-body` | `effect-turning-metal` | examples, presets |
| `effect-citrus-punch` | `effect-lime-jam` | examples, presets |
| `effect-coast-cruise` | `effect-beach-ride` | examples, presets |
| `effect-copper-and-teal` | `effect-teal-orange-epic` | examples, presets |
| `effect-copy-crowd` | `effect-attack-of-clones` | examples, presets |
| `effect-cream-haze` | `effect-soft-palette` | examples, presets |
| `effect-creature-pose` | `effect-monster-dab` | examples, presets |
| `effect-crown-light` | `effect-overhead-fall` | presets |
| `effect-dark-wings` | `effect-fallen-angel` | presets |
| `effect-daylight-balance` | `effect-naturalistic-clean` | examples, presets |
| `effect-dish-reveal` | `effect-plate-check` | examples, presets |
| `effect-dry-heat` | `effect-bleached-warm` | examples, presets |
| `effect-dune-wipe` | `effect-sand-cut` | presets |
| `effect-electric-signs` | `effect-hyper-neon` | examples, presets |
| `effect-express-pass` | `effect-train-rush` | examples, presets |
| `effect-eye-beams` | `effect-luminous-gaze` | examples, presets |
| `effect-faded-denim` | `effect-nostalgic-blue` | examples, presets |
| `effect-fairy-swarm` | `effect-fairies-around` | examples, presets |
| `effect-fantasy-gate` | `effect-wonderland` | examples, presets |
| `effect-feathered-pair` | `effect-soft-cross` | examples, presets |
| `effect-fire-walker` | `effect-burning-man` | presets |
| `effect-flame-coat` | `effect-flame-on` | examples, presets |
| `effect-floating-head` | `effect-head-off` | examples, presets |
| `effect-freeze-highlight` | `effect-peak-moment` | examples, presets |
| `effect-frozen-petals` | `effect-ice-rose` | examples, presets |
| `effect-furious-look` | `effect-angry-mode` | examples, presets |
| `effect-future-visor` | `effect-visor-x` | examples, presets |
| `effect-garden-rush` | `effect-garden-bloom` | examples, presets |
| `effect-golden-halo` | `effect-saint-glow` | examples, presets |
| `effect-ground-ripple` | `effect-earth-wave` | presets |
| `effect-headwind` | `effect-wind-to-face` | examples, presets |
| `effect-held-instant` | `effect-frozen-in-motion` | presets |
| `effect-huge-hand` | `effect-giant-grab` | examples, presets |
| `effect-ice-sensor` | `effect-cold-vision` | examples, presets |
| `effect-impressionist-light` | `effect-monet-muse` | examples, presets |
| `effect-ink-pair` | `effect-two-color` | presets |
| `effect-ink-vapor` | `effect-shadow-smoke` | examples, presets |
| `effect-jellyfish-tide` | `effect-jelly-drift` | presets |
| `effect-jet-departure` | `effect-boarding-pass` | presets |
| `effect-kaleido` | `effect-lsd` | presets |
| `effect-lace-steps` | `effect-lacewalker` | examples, presets |
| `effect-lantern-shoal` | `effect-glowing-fish` | presets |
| `effect-lift-off` | `effect-i-can-fly` | presets |
| `effect-light-change` | `effect-glowshift` | examples, presets |
| `effect-light-scatter` | `effect-random-glow` | examples, presets |
| `effect-light-trails` | `effect-glow-trace` | examples, presets |
| `effect-magma-flow` | `effect-firelava` | examples, presets |
| `effect-mirror-check` | `effect-selfie-outfit` | examples, presets |
| `effect-monster-shift` | `effect-monstrosity` | presets |
| `effect-mystic-fog` | `effect-mystification` | examples, presets |
| `effect-neon-melt` | `effect-acid` | examples, presets |
| `effect-neon-slime` | `effect-toxic` | examples, presets |
| `effect-night-shift` | `effect-overtime` | presets |
| `effect-obsidian-shine` | `effect-black-gloss` | examples, presets |
| `effect-orbiting-props` | `effect-objects-around` | examples, presets |
| `effect-paper-stack` | `effect-layer-mixed-media` | presets |
| `effect-parallel-frames` | `effect-multiverse` | examples, presets |
| `effect-pause-reality` | `effect-stop-world` | examples, presets |
| `effect-petal-breath` | `effect-bloom-mouth` | presets |
| `effect-petal-lids` | `effect-floral-eyes` | examples, presets |
| `effect-pigment-storm` | `effect-color-rain` | examples, presets |
| `effect-pressed-flat` | `effect-push-to-glass` | examples, presets |
| `effect-primate-shift` | `effect-turning-monkey` | examples, presets |
| `effect-radiant-core` | `effect-innerlight` | examples, presets |
| `effect-red-watch` | `effect-crimson-vigil` | examples, presets |
| `effect-romantic-encounter` | `effect-dream-date` | examples, presets |
| `effect-rose-sorbet` | `effect-candy-pink` | examples, presets |
| `effect-rough-transit` | `effect-wild-ride` | presets |
| `effect-screen-recursion` | `effect-selfception` | examples, presets |
| `effect-serpent-hair` | `effect-medusa-gorgona` | examples, presets |
| `effect-shifting-surface` | `effect-morphskin` | examples, presets |
| `effect-silver-tones` | `effect-classic-bw` | examples, presets |
| `effect-single-eye` | `effect-cyclope` | examples, presets |
| `effect-skyline-stride` | `effect-street-colossus` | presets |
| `effect-slice-shower` | `effect-pizza-fall` | examples, presets |
| `effect-slow-descent` | `effect-floating-fall` | presets |
| `effect-smoke-haze` | `effect-cannabis` | examples, presets |
| `effect-soft-cloud` | `effect-cotton-cloud` | examples, presets |
| `effect-space-patrol` | `effect-starship-troopers` | examples, presets |
| `effect-speed-streak` | `effect-super-fast-run` | presets |
| `effect-spider-breath` | `effect-spiders-from-mouth` | examples, presets |
| `effect-spirit-leap` | `effect-soul-jump` | examples, presets |
| `effect-split-reflection` | `effect-broken-mirror` | presets |
| `effect-storm-charge` | `effect-thunder-god` | examples, presets |
| `effect-streetlamp-fade` | `effect-sodium-decay` | examples, presets |
| `effect-strobe-panels` | `effect-flash-comic` | presets |
| `effect-style-turn` | `effect-outfit-check` | presets |
| `effect-summit-flip` | `effect-high-flip` | presets |
| `effect-surface-pulse` | `effect-skin-surge` | presets |
| `effect-tipsy-fighter` | `effect-drunk-master` | examples, presets |
| `effect-truck-wipe` | `effect-trucksition` | presets |
| `effect-undercover` | `effect-agent-reveal` | examples, presets |
| `effect-vine-growth` | `effect-nature-bloom` | examples, presets |
| `effect-wardrobe-shower` | `effect-clothes-rain` | examples, presets |
| `effect-wild-arrival` | `effect-beast-appearance` | examples, presets |
| `effect-wild-form` | `effect-animalization` | presets |
| `effect-window-heist` | `effect-smash-and-grab` | presets |
| `fashion/bird-view` | `fashion/view-from-the-top` | templates |
| `fashion/block-party` | `fashion/ultra-bold` | templates |
| `fashion/flash-crowd` | `fashion/street-style-paparazzi` | templates |
| `fashion/lagoon-sweep` | `fashion/blue-green-gradient` | templates |
| `fashion/rouge-stage` | `fashion/red-room` | templates |
| `fashion/sky-sweep` | `fashion/light-blue-studio` | templates |
| `marketing/ad-feature-steps` | `marketing/ad-benefit-ladder` | templates |
| `marketing/ad-ingredient-orbit` | `marketing/ad-ingredient-halo` | templates |
| `marketing/ad-velvet-night` | `marketing/ad-dark-premium` | templates |
| `marketing/cta-breakfast-light` | `marketing/cta-cozy-morning` | templates |
| `marketing/cta-clear-space` | `marketing/cta-clean-minimal` | templates |
| `marketing/cta-neutral-flow` | `marketing/cta-elegant-minimal` | templates |
| `marketing/cta-origins` | `marketing/cta-product-story` | templates |
| `marketing/cta-phone-demo` | `marketing/cta-simple-ugc` | templates |
| `marketing/cta-quickfire` | `marketing/cta-viral-chaos` | templates |
| `marketing/m2-sunray-poster` | `marketing/m2-retro-starburst` | templates |
| `marketing/mh-suspended-spray` | `marketing/mh-slow-splash` | templates |
| `marketing/mm-print-scraps` | `marketing/mm-halftone-collage` | templates |
| `marketing/mm-retro-windows` | `marketing/mm-y2k-desktop` | templates |
| `marketing/po-copy-shop` | `marketing/po-zine-riot` | templates |
| `marketing/ps-ripple-crest` | `marketing/ps-splash-crown` | templates |
| `marketing/tt-tidy-reveal` | `marketing/tt-mess-to-fresh` | templates |
| `marketing/tt-unexpected-use` | `marketing/tt-secret-hack` | templates |
| `mixed-media/mixed-acrylic` | `mixed-media/mixed-akrill` | Shared cover, check manifest |
| `mixed-media/mixed-light-scatter` | `mixed-media/mixed-random-glow` | Shared cover, check manifest |
| `mixed-media/mixed-neon-melt` | `mixed-media/mixed-acid` | Shared cover, check manifest |
| `mixed-media/mixed-neon-slime` | `mixed-media/mixed-toxic` | Shared cover, check manifest |
| `mixed-media/mixed-parallel-frames` | `mixed-media/mixed-multiverse` | Shared cover, check manifest |
| `motion-beauty-lapse` | `motion-timelapse-glam` | examples, presets |
| `motion-beauty-orbit` | `motion-glam` | examples, presets |
| `motion-belt-cam` | `motion-buckle-up` | examples, presets |
| `motion-chassis-mount` | `motion-car-grip` | examples, presets |
| `motion-diamond-kick` | `motion-baseball-kick` | examples, presets |
| `motion-fast-track-in` | `motion-super-dolly-in` | examples, presets |
| `motion-fast-track-out` | `motion-super-dolly-out` | examples, presets |
| `motion-field-camera` | `motion-documentary-snap` | examples, presets |
| `motion-first-taste` | `motion-eating-zoom` | examples, presets |
| `motion-flight-bridge` | `motion-flying-cam-transition` | examples, presets |
| `motion-floating-glide` | `motion-dreamy-flow` | examples, presets |
| `motion-free-flight` | `motion-impossible-camera` | examples, presets |
| `motion-grand-vista` | `motion-epic-scale` | examples, presets |
| `motion-highway-sprint` | `motion-road-rush` | presets |
| `motion-iris-dive` | `motion-eyes-in` | examples, presets |
| `motion-loose-pursuit` | `motion-raw-chaos` | presets |
| `motion-low-hero-angle` | `motion-hero-cam` | presets |
| `motion-measured-track` | `motion-silent-machine` | examples, presets |
| `motion-precision-swing` | `motion-robo-arm` | examples, presets |
| `motion-quiet-closeup` | `motion-intimate-observer` | examples, presets |
| `motion-smile-dive` | `motion-mouth-in` | examples, presets |
| `motion-tripod-hold` | `motion-classic-static` | examples, presets |
| `motion-verse-pose` | `motion-rap-flex` | examples, presets |
| `motion-zoom-rebound` | `motion-yoyo-zoom` | examples, presets |
| `photodump/cover-test` | `photodump/editorial-shots` | templates |
| `photodump/face-study` | `photodump/looksmaxing` | templates |
| `photodump/first-alarm` | `photodump/sleepy-head` | templates |
| `photodump/flip-phone` | `photodump/2000s-nostalgia` | templates |
| `photodump/frost-walk` | `photodump/winter-special` | templates |
| `photodump/mirror-worlds` | `photodump/surreal-self-ii` | templates |
| `photodump/nine-to-five` | `photodump/office-dresscode` | templates |
| `photodump/off-duty` | `photodump/cool-girl-dump` | templates |
| `photodump/still-poise` | `photodump/aura-farming` | templates |
| `photodump/sun-patches` | `photodump/candid-glow` | templates |
| `photodump/tailored-day` | `photodump/male-archive` | templates |
| `photodump/tea-break` | `photodump/zen` | templates |
| `photodump/trick-of-scale` | `photodump/surreal-self` | templates |
| `photodump/two-lives` | `photodump/alter-ego` | templates |
| `shorts/shorts-air-letters` | `shorts/shorts-balloon-type` | templates |
| `shorts/shorts-bubblegum-dots` | `shorts/shorts-pink-pop` | templates |
| `shorts/shorts-citrus-tint` | `shorts/shorts-acid-green` | templates |
| `shorts/shorts-cobalt-panels` | `shorts/shorts-blue-comic` | templates |
| `shorts/shorts-crosswalk-ink` | `shorts/shorts-bold-urban` | templates |
| `shorts/shorts-dot-parade` | `shorts/shorts-polka-pop` | templates |
| `shorts/shorts-electric-flicker` | `shorts/shorts-neon-pop` | templates |
| `shorts/shorts-emerald-print` | `shorts/shorts-green-contrast` | templates |
| `shorts/shorts-felt-tip` | `shorts/shorts-marker-scribble` | templates |
| `shorts/shorts-green-halos` | `shorts/shorts-green-pop` | templates |
| `shorts/shorts-heart-confetti` | `shorts/shorts-heart-pop` | templates |
| `shorts/shorts-heavy-titles` | `shorts/shorts-bold-caption` | templates |
| `shorts/shorts-high-rise-type` | `shorts/shorts-stacked-type` | templates |
| `shorts/shorts-honey-light` | `shorts/shorts-warm-glow` | templates |
| `shorts/shorts-impact-ink` | `shorts/shorts-comic-burst` | templates |
| `shorts/shorts-lemon-pen` | `shorts/shorts-yellow-doodle` | templates |
| `shorts/shorts-mercury-coat` | `shorts/shorts-liquid-chrome` | templates |
| `shorts/shorts-mint-margins` | `shorts/shorts-green-doodle` | templates |
| `shorts/shorts-nova-panels` | `shorts/shorts-star-comic` | templates |
| `shorts/shorts-old-newsprint` | `shorts/shorts-vintage-paper` | templates |
| `shorts/shorts-panel-party` | `shorts/shorts-comic-pop` | templates |
| `shorts/shorts-peel-letters` | `shorts/shorts-sticker-type` | templates |
| `shorts/shorts-quiet-blocks` | `shorts/shorts-urban-serenity` | templates |
| `shorts/shorts-rose-bath` | `shorts/shorts-pink-wash` | templates |
| `shorts/shorts-rose-pen` | `shorts/shorts-pink-scribble` | templates |
| `shorts/shorts-scarlet-spray` | `shorts/shorts-red-graffiti` | templates |
| `shorts/shorts-scrap-album` | `shorts/shorts-retro-collage` | templates |
| `shorts/shorts-silver-city` | `shorts/shorts-monochrome-vibes` | templates |
| `shorts/shorts-starlight-stamps` | `shorts/shorts-gold-stars` | templates |
| `shorts/shorts-sun-border` | `shorts/shorts-yellow-frame` | templates |
| `shorts/shorts-sun-flare` | `shorts/shorts-yellow-burst` | templates |
| `shorts/shorts-trace-boxes` | `shorts/shorts-bounding-box` | templates |
| `shorts/shorts-tube-letters` | `shorts/shorts-neon-type` | templates |
| `soul/v2-amber-print` | `soul/v2-warm-vivid-film` | templates |
| `soul/v2-cap-tilt` | `soul/v2-swag-era` | templates |
| `soul/v2-carbon-print` | `soul/v2-bw-film` | templates |
| `soul/v2-chalk-tones` | `soul/v2-neutral-pastel-film` | templates |
| `soul/v2-chrome-booth` | `soul/v2-y2k-studio` | templates |
| `soul/v2-city-veil` | `soul/v2-mystique-city` | templates |
| `soul/v2-dark-honey` | `soul/v2-warm-contrast-film` | templates |
| `soul/v2-early-handset` | `soul/v2-old-smartphone` | templates |
| `soul/v2-flash-spread` | `soul/v2-flash-editorial` | templates |
| `soul/v2-glass-garden` | `soul/v2-frutiger-aero` | templates |
| `soul/v2-ice-chain` | `soul/v2-drain` | templates |
| `soul/v2-lab-surprise` | `soul/v2-disposable-camera` | templates |
| `soul/v2-lamp-pool` | `soul/v2-warm-ambient` | templates |
| `soul/v2-low-fill` | `soul/v2-subtle-flash` | templates |
| `soul/v2-mall-steps` | `soul/v2-y2k-street` | templates |
| `soul/v2-open-sky` | `soul/v2-nature-light` | templates |
| `soul/v2-otherworld` | `soul/v2-extraterrestrial` | templates |
| `soul/v2-pavement-press` | `soul/v2-editorial-street-style` | templates |
| `soul/v2-point-and-shoot` | `soul/v2-digital-camera` | templates |
| `soul/v2-reef-song` | `soul/v2-siren` | templates |
| `soul/v2-sherbet` | `soul/v2-candy-pop` | templates |
| `soul/v2-sidewalk-diary` | `soul/v2-street-photography` | templates |
| `soul/v2-silver-paper` | `soul/v2-retro-bw` | templates |
| `soul/v2-slate-print` | `soul/v2-muted-cool-film` | templates |
| `soul/v2-stage-left` | `soul/v2-theatrical-light` | templates |
| `soul/v2-summer-postcard` | `soul/v2-asian-nostalgia` | templates |
| `soul/v2-sun-negative` | `soul/v2-surreal-solarization` | templates |
| `soul/v2-tape-sleeve` | `soul/v2-new-indie` | templates |
| `soul/v2-tour-poster` | `soul/v2-2000s-band` | templates |
| `soul/v2-video-fright` | `soul/v2-80s-horror` | templates |
