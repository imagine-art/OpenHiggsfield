/**
 * Featured order for Home and the galleries (most featured first). Each kind lists its presets in bands, each band in
 * order: a gallery's category shows them band by band, and its All view lets the categories take turns within each
 * band, starting with the category of the band's first preset. The studio pickers use the same order. A preset not
 * listed here (a new one) comes after the listed ones, in catalog order.
 */
import { interleaveByCategory } from "@/lib/preset-cards";
import { isStudioCover } from "@/lib/studio-covers";

const ORDER: Record<"app" | "motion" | "effect", string[]> = {
  app: [
    `
      app-behind-the-scenes app-relight app-detail-lens app-color-grading app-age-shift app-makeup-studio
      app-body-double app-fix-faces app-angles app-shots app-match-lighting app-match-colors app-product-shot app-orbit-ad
      app-water-orbit app-color-shift app-outfit-swap app-tap-to-recolor app-steal-the-look app-lookbook-pose app-sketch-to-real
      app-video-face-swap app-video-background-remover app-watermark-remover app-clean-up-voice app-breakdown
    `,
    `
      app-hairstyle-try-on app-fuobe-angles app-any-angle app-product-placement app-link-to-video-ad app-wardrobe-match app-steam-it app-city-montage
      app-signboard app-tokyo-playbill app-giallo-horror app-face-swap app-head-swap app-character-swap app-headshot-generator
      app-skin-enhancer app-zooms app-what-s-next app-packshot app-billboard-ad app-tabletop-closeup app-close-sound
      app-ai-stylist app-colorize app-bring-to-life app-dance app-beat-montage app-decal-cut app-latex app-desert-serpent
      app-thunder-beast app-renaissance app-3d-rotation app-midnight-mask app-object-remover
    `,
    `
      app-character-builder app-zoom-out app-product-360 app-poster app-switch-reveal app-virtual-try-on app-transitions
      app-squad-briefing app-ember-horizon app-upscale app-expression-edit app-casting-call app-expand-image
      app-ad-creative app-white-orbit app-oversize-display app-restore-photo app-talking-photo app-city-sandbox
      app-street-mission app-ink-drip app-remove-background app-change-background app-text-edit app-sound-details
      app-unruffled app-yes-kiss app-click-to-ad app-unboxing-video app-image-to-3d app-photo-to-3d app-truck-ad app-cold-shelf
      app-quiet-handling app-whisper-demo app-closet-dispenser app-style-transfer app-figurine app-recast app-hug app-3d-render
      app-tokyo-cover app-mascot app-verse-stage app-mugshot app-vectorize app-similarity-score
    `,
    `
      app-3d-figure app-idol app-chrome-diner app-hook-frame app-kick-ad app-graffiti-ad app-crater-launch app-virtual-neighbor
      app-pixel-game app-block-builder app-pocket-wildlife app-pixel-easel app-social-media-icon app-champion-print app-comic-book
      app-sparkle-decal app-mukbang app-roller-coaster app-banana-eating app-sticker-pack app-plushies
      app-meme-generator app-cloud-carver app-arcade-album app-variety-tv app-skibidi
    `,
  ],
  motion: [
    `
      motion-dolly-in motion-crane-up motion-catwalk motion-tripod-hold motion-beauty-orbit motion-slow-motion motion-zoom-in
      motion-fast-track-in motion-fast-track-out motion-crash-zoom-in motion-arc-left motion-lazy-susan
      motion-crane-down motion-crane-over-the-head motion-tracking
      motion-double-dolly motion-snorricam motion-fpv-drone motion-aerial-pullback motion-helicopter-shot
      motion-chassis-mount motion-car-chasing motion-static motion-field-camera motion-floating-glide motion-grand-vista
      motion-quiet-closeup motion-one-take motion-measured-track
    `,
    `
      motion-rapid-zoom-out motion-iris-dive motion-smile-dive motion-arc-right motion-3d-rotation motion-pan
      motion-action-run motion-drone-reveal motion-precision-swing motion-kiss motion-loose-pursuit motion-zoom-out
      motion-dolly-zoom-in motion-through-object-out motion-jib-up motion-overhead motion-belt-cam motion-truck-left
      motion-bts motion-robot-arm motion-beauty-lapse motion-low-shutter motion-focus-change motion-roll-transition
      motion-flight-bridge motion-boxing motion-ski-carving motion-snowboard-carving motion-crash-zoom-out
      motion-360-orbit motion-dolly-left
    `,
    `
      motion-zoom motion-dolly-out motion-rapid-zoom-in motion-through-object-in motion-earth-zoom-out motion-pan-left
      motion-pan-right motion-dolly-right motion-whip-pan motion-incline motion-handheld motion-low-hero-angle
      motion-timelapse-human motion-basketball-dunks motion-moonwalk-left motion-moonwalk-right motion-skateboard-ollie
      motion-ski-powder motion-free-flight motion-bullet-time motion-lazy-orbit motion-jib-down
      motion-pedestal-down motion-tilt-up motion-truck-right motion-dutch-angle motion-pov motion-head-tracking
      motion-object-pov motion-highway-sprint motion-flying motion-general motion-timelapse-landscape motion-skate-cruise
      motion-skateboard-glide motion-snowboard-powder motion-dolly-zoom-out motion-downhill-pov motion-hyperlapse
      motion-diamond-kick motion-first-taste motion-wiggle motion-timelapse motion-face-punch
    `,
    `
      motion-tilt-down motion-zoom-rebound motion-verse-pose motion-fisheye
    `,
  ],
  effect: [
    `
      effect-sand-storm effect-outfit-switch effect-headwind effect-levitation effect-vine-growth effect-lens-flare
      effect-dirty-lens effect-express-pass effect-exploded-view effect-display-transition
      effect-pearl-earring effect-blue-depth effect-magazine effect-film-colors effect-obsidian-shine effect-red-watch
      effect-dry-heat effect-blue-alloy
    `,
    `
      effect-invisible effect-ink-vapor effect-car-drive effect-pigment-storm effect-seamless-transition
      effect-window-heist effect-building-ripple effect-split-reflection effect-marble effect-modern effect-silhouette
      effect-contre-jour effect-disintegration effect-set-on-fire effect-water-splash effect-flood
      effect-turn-into-statue effect-diamond effect-black-tears effect-datamosh effect-paparazzi effect-northern-lights
      effect-pool-jump effect-blackbird-wipe effect-ballet effect-hair-style effect-column-wipe effect-backdrop-glide
      effect-cutout effect-jet-departure effect-slow-descent effect-pause-reality effect-bronze-warrior effect-neon-melt
      effect-bubbles effect-canvas effect-comic effect-fragments effect-parallel-frames effect-ocean effect-origami
      effect-particles effect-bleach-bypass effect-copper-and-teal effect-splash-transition
    `,
    `
      effect-frozen-petals effect-serpent-hair effect-petal-breath effect-petal-lids effect-cherry-shower
      effect-tiny-planet effect-coast-cruise effect-romantic-encounter effect-flashback effect-red-carpet effect-truck-wipe
      effect-lace-steps effect-lidar-transition effect-pigeons effect-impressionist-light effect-ice-sensor effect-kaleido
      effect-lava effect-paper-stack effect-noir effect-overexposed effect-light-scatter effect-vintage
      effect-faded-denim effect-silver-tones effect-freezing effect-air-bending effect-undercover effect-point-cloud
      effect-paint-splash effect-light-trails effect-deflate effect-earth-zoom-out effect-air-rescue
      effect-live-concert effect-mystic-fog effect-morning-routine effect-static-posing effect-yacht
      effect-hole-transition effect-held-instant effect-superstar effect-moonwalk effect-acrylic effect-smoke-haze
      effect-paper effect-neon-slime effect-tracking effect-ultraviolet effect-practicals effect-window effect-crown-light
      effect-cream-haze effect-electric-signs effect-streetlamp-fade effect-light-change effect-orbiting-props
      effect-chrome-body effect-cyborg effect-glitch effect-crush effect-giant effect-wild-arrival
      effect-motor-ride effect-sunglasses effect-jump-transition effect-melt-transition effect-rough-transit
      effect-fairytale-castle effect-bristle-marks effect-sketch effect-feathered-pair effect-daylight-balance effect-polygon
      effect-garden-rush effect-jellyfish-tide effect-surface-pulse effect-speed-streak effect-giant-people
      effect-boil-over effect-firework effect-tattoo-animation effect-fix-and-pose effect-handheld-run
      effect-style-turn effect-freeze-highlight effect-dish-reveal effect-dune-wipe effect-selfie effect-mirror-check
      effect-hand-transition effect-smoke-transition effect-skyline-stride effect-changing-worlds effect-arena-champion
      effect-board-pup effect-dolphin-ride effect-palette effect-ink-pair effect-windows effect-rose-sorbet
      effect-citrus-punch
    `,
    `
      effect-building-explosion effect-car-explosion effect-floating-head effect-water-element effect-shifting-surface
      effect-melting effect-lantern-shoal effect-x-ray effect-blast-radius effect-copy-crowd effect-wardrobe-shower
      effect-screen-recursion effect-candid-take effect-vanish effect-strobe-panels effect-night-shift effect-powder-explosion
      effect-ground-ripple effect-water-bending effect-duplicate effect-radiant-core effect-eye-beams effect-cape-flight
      effect-wild-form effect-gas-transformation effect-airborne-shoal effect-pixelated-face effect-cakeify
      effect-pressed-flat effect-soft-cloud effect-tipsy-fighter effect-explosion effect-group-photo
      effect-plasma-explosion effect-golden-halo effect-balloon effect-summit-flip effect-clones effect-infinite-clones
      effect-lens-crack effect-portal effect-wireframe effect-future-visor effect-squish effect-aquarium effect-crying
      effect-fairy-swarm effect-monster-shift effect-spirit-animal effect-eating effect-happy effect-scrapbook-collage
      effect-head-explosion effect-fire-breath effect-storm-charge effect-fire-element effect-magma-flow
      effect-earth-element effect-spirit-leap effect-lift-off effect-horror-face effect-censorship
      effect-space-patrol effect-fantasy-gate effect-buddy effect-huge-hand effect-money-rain effect-oni-mask
      effect-big-grin effect-furious-look effect-selfie-posing effect-flame-transition effect-fire-walker
      effect-dark-wings effect-single-eye effect-flame-coat effect-burst-copies effect-angel-wings effect-super-saiyan
      effect-werewolf effect-ape-form effect-tentacles effect-spider-breath effect-inflate effect-muscle-up
      effect-blast-behind effect-slice-shower effect-shocked effect-primate-shift effect-creature-pose
    `,
  ],
};

/** Each kind's bands, first to last, as lists of ids. */
export const FEATURED = Object.fromEntries(
  Object.entries(ORDER).map(([kind, bands]) => [kind, bands.map((b) => b.split(/\s+/).filter(Boolean))]),
) as Record<keyof typeof ORDER, string[][]>;

/** How many bands there are; an id not listed takes the one after them. */
export const FEATURED_BANDS = Math.max(...Object.values(FEATURED).map((b) => b.length));

const RANK = new Map(Object.values(FEATURED).flatMap((bands) => bands.flatMap((ids, band) => ids.map((id, at) => [id, { band, at }] as const))));

/**
 * The id's band (0 is the first), or FEATURED_BANDS when it isn't listed. A studio's own cover (studio-covers.ts) is
 * the example its studio picked to lead with, so it takes the first band.
 */
export const featuredBand = (id: string) => RANK.get(id)?.band ?? (isStudioCover(id) ? 0 : FEATURED_BANDS);

/** Featured first: by band, then place in it; ids not listed keep their order after the listed ones. */
function featuredFirst<T extends { id: string }>(items: readonly T[]): T[] {
  const key = (id: string) => RANK.get(id) ?? { band: FEATURED_BANDS, at: 0 };
  return items
    .map((it, i) => ({ it, i, k: key(it.id) }))
    .sort((a, b) => a.k.band - b.k.band || a.k.at - b.k.at || a.i - b.i)
    .map((x) => x.it);
}

/**
 * A gallery's All view: band by band, the categories take turns (interleaveByCategory), each in featured order. In
 * each band the categories go in the order of their first preset there, so the gallery opens on the band's first
 * preset. Filtered to one category, it is that category's featured order.
 */
export function featuredAll<T extends { id: string; category: string }>(items: readonly T[]): T[] {
  const ranked = featuredFirst(items);
  return Array.from({ length: FEATURED_BANDS + 1 }, (_, band) => interleaveByCategory(ranked.filter((it) => featuredBand(it.id) === band))).flat();
}

/** A gallery's cards in featured order (featuredAll), with its category tabs in catalog order. */
export function featuredGallery<T extends { id: string; category: string }>(items: readonly T[]) {
  return { presets: featuredAll(items), categories: [...new Set(items.map((it) => it.category))] };
}
