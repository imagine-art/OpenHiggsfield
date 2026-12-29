/**
 * Home's rows beyond their lead items: the presets each row picks from day by day (home-rotation.ts), with the short line
 * each card shows (HOME_CAPTION_MAX.card). Premium covers only: each has a finished cover and ranks in the upper bands of
 * the featured order (tests/home-rotation.test.ts). A row's own list in home-showcase.ts gives its lead items, and its
 * other items join this pool. Covers added later have their own list (home-cover-variants.ts).
 */

/** How many of each row's own items (home-showcase.ts) show first every day. */
export const HOME_LEAD = { effects: 4, motions: 4, reveals: 3, beforeAfter: 1 } as const;
/**
 * How many of the day's picks after them come from the pool's first band (preset-featured.ts), so each row's first cards
 * where it's widest are first-band covers: Effects' first six, Camera motions' first twelve, the six beside the
 * before/after and the before/after's first two.
 */
export const HOME_TOP = { effects: 2, motions: 8, reveals: 3, beforeAfter: 1 } as const;

export const HOME_EFFECTS_MORE = [
  { id: "effect-freezing", caption: "Frost spreads over her by the river" },
  { id: "effect-chrome-body", caption: "His skin turns to liquid chrome" },
  { id: "effect-cyborg", caption: "Her cheek opens onto glowing circuits" },
  { id: "effect-petal-lids", caption: "Flowers bloom across her eyes" },
  { id: "effect-tiny-planet", caption: "The fields curl into a tiny planet" },
  { id: "effect-blackbird-wipe", caption: "A flock of ravens bursts around her" },
  { id: "effect-ballet", caption: "An arabesque in a sunlit studio" },
  { id: "effect-mystic-fog", caption: "Golden runes circle her by the stones" },
  { id: "effect-superstar", caption: "Stage lights reveal a superstar" },
  { id: "effect-acrylic", caption: "Sunflowers in thick acrylic strokes" },
  { id: "effect-bubbles", caption: "Soap bubbles drift over the terrace" },
  { id: "effect-canvas", caption: "A sail at sea, painted on canvas" },
  { id: "effect-fragments", caption: "The walls break into shards around him" },
  { id: "effect-lava", caption: "His outline glows like flowing magma" },
  { id: "effect-modern", caption: "Bold color fields around a white suit" },
  { id: "effect-parallel-frames", caption: "Three of her, each in another style" },
  { id: "effect-noir", caption: "Blind-slat shadows in black and white" },
  { id: "effect-overexposed", caption: "Sun-bleached pastels on a salt lake" },
  { id: "effect-light-scatter", caption: "Colored glow pulses around the sax" },
  { id: "effect-sketch", caption: "Redrawn in pencil lines by the river" },
  { id: "effect-vintage", caption: "Faded 8mm film on a boat at sea" },
  { id: "effect-practicals", caption: "Lit only by the lamps in the room" },
  { id: "effect-film-colors", caption: "Graded like 35mm motion-picture film" },
  { id: "effect-rose-sorbet", caption: "Pastel pink washes over the beach" },
  { id: "effect-faded-denim", caption: "Faded film blues along the seafront" },
  { id: "effect-cream-haze", caption: "Soft pastels under the bougainvillea" },
  { id: "effect-red-watch", caption: "Deep reds fill the candlelit cloister" },
  { id: "effect-bleach-bypass", caption: "Silvery, hard contrast by the plane" },
  { id: "effect-dry-heat", caption: "Sun-washed gold on a desert road" },
  { id: "effect-silver-tones", caption: "Classic black and white on old streets" },
  { id: "effect-blue-alloy", caption: "Steel-blue light on a fencer" },
  { id: "effect-electric-signs", caption: "Magenta and cyan glow on the rooftop" },
  { id: "effect-copper-and-teal", caption: "Teal and orange over the sea cliffs" },
  { id: "effect-citrus-punch", caption: "Acid-green tint on an art deco street" },
  { id: "effect-streetlamp-fade", caption: "Orange streetlight on wet cobbles" },
];

export const HOME_MOTIONS_MORE = [
  { id: "motion-beauty-orbit", caption: "A slow arc around a gold gown" },
  { id: "motion-fpv-drone", caption: "Dives off the cliff over the cove" },
  { id: "motion-tracking", caption: "Tracks her as she rows at dawn" },
  { id: "motion-chassis-mount", caption: "Rides along the side of the car" },
  { id: "motion-field-camera", caption: "Snap zooms on the sushi chef" },
  { id: "motion-zoom-out", caption: "Zooms out to the ice and penguins" },
  { id: "motion-crash-zoom-out", caption: "Snaps out to the flamingo lagoon" },
  { id: "motion-rapid-zoom-out", caption: "Out from the kayak to the ice floes" },
  { id: "motion-dolly-zoom-in", caption: "A vertigo push down the long hall" },
  { id: "motion-iris-dive", caption: "Rushes in to his eyes in the snow" },
  { id: "motion-smile-dive", caption: "In to her lips at the microphone" },
  { id: "motion-through-object-out", caption: "Back out through the doorway" },
  { id: "motion-jib-up", caption: "Rises to the sea behind him" },
  { id: "motion-pan", caption: "Pans across the icebergs to her" },
  { id: "motion-dolly-left", caption: "Slides past him through the gallery" },
  { id: "motion-truck-left", caption: "Trucks past the temple pillars" },
  { id: "motion-bts", caption: "Behind the scenes of the shoot" },
  { id: "motion-action-run", caption: "He sprints at the lens in a tuxedo" },
  { id: "motion-precision-swing", caption: "A robotic sweep onto the dessert" },
  { id: "motion-beauty-lapse", caption: "Hair and makeup change in a timelapse" },
  { id: "motion-roll-transition", caption: "Rolls through the frame to a new place" },
  { id: "motion-flight-bridge", caption: "Lifts off the pier and flies away" },
  { id: "motion-zoom", caption: "A long zoom on the rider at the butte" },
  { id: "motion-dolly-out", caption: "Back from him to the vineyard terraces" },
  { id: "motion-rapid-zoom-in", caption: "Zooms fast to the cheetah" },
  { id: "motion-through-object-in", caption: "Through the moon gate to the garden" },
  { id: "motion-bullet-time", caption: "Frozen mid-leap as the camera sweeps" },
  { id: "motion-lazy-orbit", caption: "A slow orbit by the alpine lake" },
  { id: "motion-jib-down", caption: "Down through the lanterns to her" },
  { id: "motion-pedestal-down", caption: "Lowers through the pink courtyard" },
  { id: "motion-pan-left", caption: "Pans with the elephants at sunset" },
  { id: "motion-pan-right", caption: "Pans along the river and karst peaks" },
  { id: "motion-dolly-right", caption: "Glides along the lunch table" },
  { id: "motion-truck-right", caption: "Trucks past the snow leopard" },
  { id: "motion-whip-pan", caption: "Whips across the frontier street" },
  { id: "motion-dutch-angle", caption: "Tilts into the engine room" },
  { id: "motion-low-hero-angle", caption: "Rises into a hero shot at sunset" },
  { id: "motion-head-tracking", caption: "Leads her through the lamp bazaar" },
  { id: "motion-free-flight", caption: "Weaves through glass to her at the bar" },
  { id: "motion-kiss", caption: "Circles a kiss on the lake terrace" },
  { id: "motion-ski-carving", caption: "Follows her carving down the slope" },
  { id: "motion-snowboard-carving", caption: "Rides a deep carve in the sun" },
  { id: "motion-boxing", caption: "Up close with the boxer in the ring" },
];

export const HOME_REVEALS_MORE = [
  { id: "app-face-swap", caption: "A new face, same pose and light" },
  { id: "app-skin-enhancer", caption: "Skin retouched, still natural" },
  { id: "app-expression-edit", caption: "The same face, now smiling" },
  { id: "app-what-s-next", caption: "What happens next: a whale breaches" },
  { id: "app-zoom-out", caption: "The frame opens onto the fjord" },
  { id: "app-product-360", caption: "The heel turns on a turntable" },
  { id: "app-photo-to-3d", caption: "A photo becomes a 3D figure" },
  { id: "app-oversize-display", caption: "A lipstick towers over the city" },
  { id: "app-video-face-swap", caption: "A new face in a moving clip" },
  { id: "app-beat-montage", caption: "One selfie, a run of outfit changes" },
  { id: "app-city-montage", caption: "Outfit changes on a neon street" },
  { id: "app-decal-cut", caption: "A sparkling sticker match-cut" },
  { id: "app-remove-background", caption: "A clean cutout in one click" },
  { id: "app-upscale", caption: "Sharper and larger, every detail" },
  { id: "app-breakdown", caption: "An outfit split into labeled pieces" },
];

/** The before/after's other pairs: each app's HD stills, the words on each side, and how much both are enlarged. */
export const HOME_BEFORE_AFTER_MORE = [
  { id: "app-tap-to-recolor", tags: ["Ivory", "Emerald"], zoom: 1.02 },
  { id: "app-match-lighting", tags: ["Soft light", "Sunlit"], zoom: 1.02 },
  { id: "app-ai-stylist", tags: ["Plain", "Styled"], zoom: 1.02 },
  { id: "app-casting-call", tags: ["Selfie", "Studio"], zoom: 1.02 },
  { id: "app-restore-photo", tags: ["Faded", "Restored"], zoom: 1.02 },
  { id: "app-object-remover", tags: ["Passer-by", "Clear"], zoom: 1.02 },
  { id: "app-virtual-try-on", tags: ["T-shirt", "Gown"], zoom: 1.02 },
  { id: "app-packshot", tags: ["In the room", "Packshot"], zoom: 1.02 },
];
