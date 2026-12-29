import type { InputSlot, LoraRef, Preset } from "./types";

/*
 * Camera motions and VFX effects.
 *
 * Cloud: the user's image is animated by a frontier model (Kling 2.5 Turbo by default, any
 * video model works) with a camera-language prompt tuned per preset.
 * Open source: Wan 2.2 14B I2V on ComfyUI with the same prompt, plus a motion/effect LoRA
 * where a good public one exists (injected after the model loaders at run time).
 * Transition presets (endFrame) run as start + end frame → video.
 */

type MotionSpec = {
  name: string;
  /** Keep saved projects, model recipes and previews on the same ID after a rename. */
  slug?: string;
  category: string;
  prompt: string;
  icon?: string;
  hue?: number;
  loras?: LoraRef[];
  description?: string;
  /** Needs a start and an end frame (the parity studio "Start & End" presets). */
  endFrame?: boolean;
  parity?: string;
};

const CLOUD_MODEL = "kling-2-5-turbo";
const OPEN_MODEL = "oss-wan22-14b";

const START: InputSlot = { key: "image", label: "Start frame", accept: "image", required: true, hint: "The shot to animate" };
const END: InputSlot = { key: "endImage", label: "End frame", accept: "image", required: true, hint: "Where the transition lands" };

/** The reference applies these to an uploaded video; Fuobe animates a still in the look (Details says it plainly). */
const RESTYLE = "Animates your still in this look.";

function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** A card's caption from its prompt: the first sentence, without a "Comic book restyle:" or "Bleach bypass grade:" lead-in. */
function caption(prompt: string): string {
  const first = prompt.split(".")[0];
  const rest = /^[^:]{1,40}\b(?:restyle|grade|lighting)\b[^:]*:\s*(.+)$/i.exec(first)?.[1];
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : first;
}

function look(hue: number, icon: string) {
  return { icon, from: `oklch(0.72 0.16 ${hue})`, to: `oklch(0.55 0.2 ${(hue + 50) % 360})` };
}

function build(type: "motion" | "effect", specs: MotionSpec[], baseHue: number): Preset[] {
  return specs.map((m, i) => {
    const op = m.endFrame ? ("flf2v" as const) : ("i2v" as const);
    return {
      id: `${type}-${m.slug ?? slug(m.name)}`,
      type,
      name: m.name,
      category: m.category,
      description: m.description ?? caption(m.prompt),
      look: look(m.hue ?? (baseHue + i * 23) % 360, m.icon ?? (type === "motion" ? "Video" : "Sparkles")),
      inputs: m.endFrame ? [START, END] : [START],
      promptTemplate: `{prompt}. ${m.prompt}`,
      userPrompt: "optional",
      promptPlaceholder: "Describe the subject and action (optional)",
      cloud: { modelId: CLOUD_MODEL, op, params: { duration: 5 } },
      open: {
        modelId: OPEN_MODEL,
        op,
        params: { duration: 5, resolution: "480p" },
        loras: m.loras,
      },
      // Fuobe DoP writes each motion's and effect's own line (dopPreset); this one is kept only where it adds to it.
      parity: m.parity ?? (m.loras?.length ? "On your GPU, it adds a style trained for this look." : "On your GPU, it's made from a written direction."),
    };
  });
}

const MOTION_SPECS: MotionSpec[] = [
  // Push / pull
  { name: "Zoom In", category: "Push & Pull", icon: "ZoomIn", prompt: "The camera slowly and steadily zooms in on the subject, gradually building focus and tension" },
  { name: "Zoom Out", category: "Push & Pull", icon: "ZoomOut", prompt: "The camera slowly zooms out from the subject, gradually revealing more of the scene and a growing sense of distance" },
  { name: "Zoom", category: "Push & Pull", icon: "Search", prompt: "A smooth optical zoom toward the subject with the camera position fixed, perspective compressing as the framing tightens" },
  { name: "Dolly In", category: "Push & Pull", icon: "MoveDiagonal", prompt: "The camera performs a smooth, steady dolly in toward the subject, gradually tightening the framing" },
  { name: "Dolly Out", category: "Push & Pull", icon: "MoveDiagonal2", prompt: "Glide backward on a straight track, keeping the subject centered as more of the setting comes into view." },
  { name: "Fast Track In", category: "Push & Pull", icon: "ChevronsUp", prompt: "Rush along a straight track toward the face. Brake just before it fills the frame, keeping the eyes sharp." },
  { name: "Fast Track Out", category: "Push & Pull", icon: "ChevronsDown", prompt: "Start on a tight detail and race backward in a straight line to reveal the entire set." },
  { name: "Crash Zoom In", category: "Push & Pull", icon: "ZoomIn", prompt: "A sudden, violent crash zoom snaps into the subject's face in a fraction of a second, with slight motion blur" },
  { name: "Crash Zoom Out", category: "Push & Pull", icon: "ZoomOut", prompt: "A sudden crash zoom snaps out from the subject to a wide shot with motion blur" },
  { name: "Rapid Zoom In", category: "Push & Pull", icon: "ZoomIn", prompt: "A rapid optical zoom in toward the subject, fast but controlled" },
  { name: "Rapid Zoom Out", category: "Push & Pull", icon: "ZoomOut", prompt: "A rapid optical zoom out away from the subject, fast but controlled" },
  { name: "Dolly Zoom In", category: "Push & Pull", icon: "Focus", prompt: "Vertigo dolly zoom: the camera dollies forward while zooming out, the background stretches away while the subject stays the same size" },
  { name: "Dolly Zoom Out", category: "Push & Pull", icon: "Focus", prompt: "Reverse vertigo dolly zoom: the camera pulls back while zooming in, the background compresses toward the subject" },
  { name: "Zoom Rebound", category: "Push & Pull", icon: "Repeat", prompt: "Punch in with the lens, pause on the eyes and snap back to the starting frame without moving the camera." },
  { name: "Iris Dive", category: "Push & Pull", icon: "Eye", prompt: "Line up with one pupil and fly through its reflection until it fills the screen." },
  { name: "Smile Dive", category: "Push & Pull", icon: "Smile", prompt: "As the subject opens their mouth, race between the teeth into darkness." },
  { name: "First Taste", category: "Push & Pull", icon: "Utensils", prompt: "Follow the food from plate to lips, finishing with a plunge past the bite." },
  { name: "Push Through a Gap", slug: "through-object-in", category: "Push & Pull", icon: "ScanLine", prompt: "The camera flies forward through a foreground object or opening and continues toward the subject" },
  { name: "Retreat Through a Gap", slug: "through-object-out", category: "Push & Pull", icon: "ScanLine", prompt: "The camera pulls backward through a foreground object or opening, revealing the scene" },
  { name: "Street to Space", slug: "earth-zoom-out", category: "Push & Pull", icon: "Earth", prompt: "The camera pulls back rapidly and continuously from the subject, rising above the street, then the city, the continent and finally the whole Earth seen from space" },
  // Orbit
  { name: "360 Orbit", category: "Orbit", icon: "RefreshCw", prompt: "The camera orbits a full 360 degrees around the subject at a constant height, keeping them centered", hue: 200 },
  { name: "Arc Left", category: "Orbit", icon: "Undo2", prompt: "The camera arcs smoothly to the left around the subject, keeping them centered in frame" },
  { name: "Arc Right", category: "Orbit", icon: "Redo2", prompt: "The camera arcs smoothly to the right around the subject, keeping them centered in frame" },
  { name: "Turntable Spin", slug: "lazy-susan", category: "Orbit", icon: "Disc3", prompt: "The subject slowly rotates in place as if on a turntable while the camera stays still" },
  { name: "3D Rotation", category: "Orbit", icon: "Rotate3d", prompt: "The subject spins smoothly 360 degrees in place, centered on a clean background, revealing every side like a product on a turntable" },
  { name: "Bullet Time", category: "Orbit", icon: "Timer", prompt: "Bullet time: the action freezes in mid-air while the camera sweeps around the subject in a fast arc" },
  { name: "Lazy Orbit", category: "Orbit", icon: "Orbit", prompt: "A slow, graceful partial orbit around the subject with gentle parallax" },
  { name: "Beauty Orbit", category: "Orbit", icon: "Sparkles", prompt: "Sweep around the face in a single arc. Keep the eyes level as hair drifts past in slow motion." },
  // Vertical
  { name: "Crane Up", category: "Vertical", icon: "ArrowUpFromLine", prompt: "The camera cranes up smoothly, rising above the subject to reveal the scene from above" },
  { name: "Crane Down", category: "Vertical", icon: "ArrowDownToLine", prompt: "The camera cranes down smoothly from a high angle to the subject's eye level" },
  { name: "Crane Past the Subject", slug: "crane-over-the-head", category: "Vertical", icon: "ArrowUpRight", prompt: "The camera rises and travels over the subject's head, ending looking down from behind" },
  { name: "Jib Up", category: "Vertical", icon: "ArrowUp", prompt: "A short jib move upward that reveals the background behind the subject" },
  { name: "Jib Down", category: "Vertical", icon: "ArrowDown", prompt: "A short jib move downward settling on the subject" },
  { name: "Pedestal Down", category: "Vertical", icon: "ArrowDownToDot", prompt: "The camera lowers straight down on a pedestal, its angle held perfectly level, sliding from above the subject's head to their eye level" },
  { name: "Tilt Up", category: "Vertical", icon: "ChevronUp", prompt: "The camera tilts up slowly from the subject's feet to their face" },
  { name: "Tilt Down", category: "Vertical", icon: "ChevronDown", prompt: "The camera tilts down slowly from the sky to the subject" },
  { name: "Overhead", category: "Vertical", icon: "LayoutGrid", prompt: "A top-down overhead shot that slowly rotates and descends toward the subject" },
  { name: "Belt Cam", category: "Vertical", icon: "ArrowUpWideNarrow", prompt: "Aim straight up through a clear floor. Let the figure step over the lens and briefly cover the light." },
  // Lateral
  { name: "Pan", category: "Lateral", icon: "MoveHorizontal", prompt: "The camera pans slowly and smoothly across the scene from a fixed position, settling on the subject" },
  { name: "Pan Left", category: "Lateral", icon: "ArrowLeft", prompt: "The camera pans smoothly to the left across the scene" },
  { name: "Pan Right", category: "Lateral", icon: "ArrowRight", prompt: "The camera pans smoothly to the right across the scene" },
  { name: "Dolly Left", category: "Lateral", icon: "ArrowLeftToLine", prompt: "The camera dollies smoothly to the left on a track, parallel to the subject, revealing the scene with gentle parallax" },
  { name: "Dolly Right", category: "Lateral", icon: "ArrowRightToLine", prompt: "The camera dollies smoothly to the right on a track, parallel to the subject, revealing the scene with gentle parallax" },
  { name: "Truck Left", category: "Lateral", icon: "ChevronsLeft", prompt: "The camera trucks sideways to the left, parallel to the subject, with strong parallax" },
  { name: "Truck Right", category: "Lateral", icon: "ChevronsRight", prompt: "The camera trucks sideways to the right, parallel to the subject, with strong parallax" },
  { name: "Tracking", category: "Lateral", icon: "Footprints", prompt: "A smooth tracking shot travels alongside the moving subject at their pace, keeping them framed while the background slides past" },
  { name: "Double Dolly", category: "Lateral", icon: "Rows2", prompt: "The subject and the camera glide forward together, the subject stays perfectly still in frame as if floating while the background drifts past, dreamlike music-video look" },
  { name: "Whip Pan", category: "Lateral", icon: "Wind", prompt: "A fast whip pan with heavy motion blur that snaps to the subject" },
  { name: "Dutch Angle", category: "Lateral", icon: "RotateCw", prompt: "The camera rolls into a tilted Dutch angle, creating tension" },
  { name: "Sloping Horizon", slug: "incline", category: "Lateral", icon: "TrendingUp", prompt: "The whole frame is steeply tilted as if the world itself is on a slope; the subject stands and moves at an impossible angle, gravity-defying and surreal" },
  // Handheld & POV
  { name: "Handheld", category: "Handheld & POV", icon: "Hand", prompt: "Handheld documentary camera with natural shake and small reframing movements" },
  { name: "BTS", category: "Handheld & POV", icon: "Clapperboard", prompt: "Casual behind-the-scenes handheld footage: the camera wanders around the subject between takes, catching candid moments, quick reframes and slight shake" },
  { name: "POV", category: "Handheld & POV", icon: "Eye", prompt: "First-person point-of-view shot through the eyes of a character, hands occasionally entering the frame, natural head movement" },
  { name: "Snorricam", category: "Handheld & POV", icon: "Camera", prompt: "Snorricam: the camera is rigged to the subject's body, their face stays locked in frame while the world moves around them" },
  { name: "Head Tracking", category: "Handheld & POV", icon: "ScanFace", prompt: "The camera tracks the subject's head closely from the front as they move" },
  { name: "Object Mount", slug: "object-pov", category: "Handheld & POV", icon: "Box", prompt: "First-person point of view from an object moving through the scene" },
  { name: "Low Hero Angle", category: "Handheld & POV", icon: "Shield", prompt: "Frame the figure against open sky from knee height, tilting up as the shoulders turn." },
  { name: "Sprint Toward Lens", slug: "action-run", category: "Handheld & POV", icon: "Zap", prompt: "The subject sprints at full speed toward the camera as a shaky handheld camera runs backward in front of them, dynamic angles and motion blur" },
  { name: "Runway Follow", slug: "catwalk", category: "Handheld & POV", icon: "Footprints", prompt: "The subject struts down a runway with a confident model walk while the camera tracks backward in front of them, smooth and fashion-forward" },
  { name: "Verse Pose", category: "Handheld & POV", icon: "Mic", prompt: "Use a wide lens below the chin. Slide from side to side between quick pushes toward the performer." },
  { name: "First Person Descent", slug: "downhill-pov", category: "Handheld & POV", icon: "MountainSnow", prompt: "Fast first-person ride down a steep slope, the camera bouncing over bumps and swerving through tight turns, adrenaline rush" },
  { name: "Quick Shakes", slug: "wiggle", category: "Handheld & POV", icon: "Activity", prompt: "Playful wiggle camera with quick small shakes" },
  { name: "Fisheye", category: "Handheld & POV", icon: "Circle", prompt: "Ultra-wide fisheye lens close to the subject with exaggerated distortion and fast movement" },
  // Vehicles & drones
  { name: "FPV Drone", category: "Drone & Vehicle", icon: "Plane", prompt: "Fast FPV drone flight diving and banking through the scene, then racing past the subject", hue: 160 },
  { name: "Drone Reveal", category: "Drone & Vehicle", icon: "Mountain", prompt: "An aerial drone rises and pulls back to reveal a vast landscape around the subject" },
  { name: "Aerial Pullback", category: "Drone & Vehicle", icon: "Send", prompt: "The camera starts close on the subject and pulls back and up in one continuous aerial move, ending on a high wide shot of the whole location" },
  { name: "Helicopter Shot", category: "Drone & Vehicle", icon: "Plane", prompt: "Sweeping helicopter shot high above the landscape, slowly circling and descending toward the subject, epic scale" },
  { name: "Highway Sprint", category: "Drone & Vehicle", icon: "Gauge", prompt: "Skim the pavement behind a speeding vehicle, letting painted lane markings streak under the lens." },
  { name: "Chassis Mount", category: "Drone & Vehicle", icon: "Car", prompt: "Bolt the camera beside a wheel. Hold the body panel steady and let the road whip by." },
  { name: "Chase from Above", slug: "car-chasing", category: "Drone & Vehicle", icon: "Gauge", prompt: "A pursuit camera chasing the subject at speed from behind and slightly above" },
  { name: "Precision Swing", category: "Drone & Vehicle", icon: "Bot", prompt: "Trace a crisp motorized arc around the subject and stop sharply on a side view." },
  { name: "Robotic Push", slug: "robot-arm", category: "Drone & Vehicle", icon: "Bot", prompt: "High-speed robotic camera arm whips from a wide angle into a tight close-up and freezes precisely, then swings smoothly around the subject" },
  { name: "Fly Alongside", slug: "flying", category: "Drone & Vehicle", icon: "Bird", prompt: "The camera flies smoothly through the air alongside the subject" },
  // Time & focus
  { name: "General", category: "Time & Focus", icon: "Video", prompt: "Natural, balanced cinematic camera work with gentle movement and clean framing" },
  { name: "Static", category: "Time & Focus", icon: "Square", prompt: "Locked-off static tripod shot; only the subject moves" },
  { name: "Hyperlapse", category: "Time & Focus", icon: "FastForward", prompt: "Hyperlapse: the camera moves forward while time is sped up, people and clouds streak by" },
  { name: "Timelapse", category: "Time & Focus", icon: "Hourglass", prompt: "Static timelapse: clouds race, light changes quickly, the subject stays still" },
  { name: "Activity Timelapse", slug: "timelapse-human", category: "Time & Focus", icon: "PersonStanding", prompt: "Timelapse of the subject: their movements are sped up into quick bursts of activity while the surrounding environment and light change naturally" },
  { name: "Daylight Timelapse", slug: "timelapse-landscape", category: "Time & Focus", icon: "Sunrise", prompt: "Landscape timelapse: clouds stream across the sky, shadows sweep over the land and light shifts from day toward dusk while the camera stays fixed" },
  { name: "Beauty Lapse", category: "Time & Focus", icon: "Sparkles", prompt: "Compress a long styling session into seconds with the model centered and the light changing behind them." },
  { name: "Slow Motion", category: "Time & Focus", icon: "Snail", prompt: "Dramatic high-frame-rate slow motion of every detail" },
  { name: "Shutter Trails", slug: "low-shutter", category: "Time & Focus", icon: "Aperture", prompt: "Low shutter speed look with dreamy motion trails and light streaks" },
  { name: "Rack Focus", slug: "focus-change", category: "Time & Focus", icon: "ScanEye", prompt: "Rack focus from the foreground to the subject in the background" },
  // Transitions
  { name: "Spinning Cut", slug: "roll-transition", category: "Transitions", icon: "RotateCcw", endFrame: true, prompt: "The camera rolls forward like a spinning wheel, rotating through the frame to transition seamlessly from the start frame into the end frame" },
  { name: "Swoop Between Scenes", slug: "flight-bridge", category: "Transitions", icon: "Plane", prompt: "Swoop over the foreground and carry the same flight path into the next scene." },
  // Action & sports
  { name: "Diamond Kick", category: "Action & Sports", icon: "Footprints", prompt: "Follow the pivot of the planted foot into a high kick. Slow the frame as the heel crosses the lens." },
  { name: "Slam Dunk", slug: "basketball-dunks", category: "Action & Sports", icon: "Volleyball", prompt: "The subject sprints, leaps high and slams a basketball through the hoop, hanging on the rim as the camera follows from a low angle" },
  { name: "Boxing", category: "Action & Sports", icon: "Swords", prompt: "The subject throws quick jabs and hooks with fast head movement while the camera stays up close, rhythmic and intense" },
  { name: "Slow Motion Punch", slug: "face-punch", category: "Action & Sports", icon: "Hand", prompt: "A fist flies into frame and lands on the subject's face, their head snapping sideways in slow motion with sweat droplets and raw impact" },
  { name: "Lean In for a Kiss", slug: "kiss", category: "Action & Sports", icon: "Heart", prompt: "The two people lean in slowly and share a tender kiss in soft focus, the camera gently circling them" },
  { name: "Leftward Moonwalk", slug: "moonwalk-left", category: "Action & Sports", icon: "ArrowLeft", prompt: "The subject performs a smooth moonwalk, gliding backward to the left while facing forward, retro dance style" },
  { name: "Rightward Moonwalk", slug: "moonwalk-right", category: "Action & Sports", icon: "ArrowRight", prompt: "The subject performs a smooth moonwalk, gliding backward to the right while facing forward, retro dance style" },
  { name: "Street Skating", slug: "skate-cruise", category: "Action & Sports", icon: "Wind", prompt: "The subject cruises relaxed on a skateboard down a sunny street, simply pushing and gliding with all four wheels on the ground, the camera tracking alongside" },
  { name: "Skateboard Coast", slug: "skateboard-glide", category: "Action & Sports", icon: "Wind", prompt: "The subject glides smoothly on a skateboard, board rolling effortlessly, flowing and stylish" },
  { name: "Ollie and Land", slug: "skateboard-ollie", category: "Action & Sports", icon: "ArrowUp", prompt: "The subject pops a clean ollie, rider and board lifting off the ground together and landing smoothly" },
  { name: "Ski Edge Turns", slug: "ski-carving", category: "Action & Sports", icon: "MountainSnow", prompt: "A skier carves fast, clean turns down the slope, edges biting into the snow, the camera following" },
  { name: "Deep Snow Skiing", slug: "ski-powder", category: "Action & Sports", icon: "Snowflake", prompt: "A skier floats through deep fresh powder, soft explosive sprays of snow bursting with every turn" },
  { name: "Snowboard Edge Turns", slug: "snowboard-carving", category: "Action & Sports", icon: "MountainSnow", prompt: "A snowboarder lays deep controlled carves into the slope, a curtain of snow spraying from the board's edge" },
  { name: "Snowboard Spray", slug: "snowboard-powder", category: "Action & Sports", icon: "Snowflake", prompt: "A snowboarder surfs through fresh powder with wide flowing turns and big sprays of snow" },
  // Camera MoveSet styles (Cinema Studio)
  { name: "Tripod Hold", category: "Camera Styles", icon: "Square", prompt: "Fix the camera on a tripod for the full shot. Keep framing and focal length constant." },
  { name: "Field Camera", category: "Camera Styles", icon: "Camera", prompt: "React to small gestures with quick handheld corrections and brief changes of focus." },
  { name: "Floating Glide", category: "Camera Styles", icon: "Cloud", prompt: "Drift past the subject in a shallow curve as soft foreground shapes pass close to the lens." },
  { name: "Grand Vista", category: "Camera Styles", icon: "Mountain", prompt: "Lift above the figure until the surrounding landscape fills the wide frame." },
  { name: "Free Flight", category: "Camera Styles", icon: "Infinity", prompt: "Thread the camera through a narrow opening and swing around the far side in one continuous move." },
  { name: "Quiet Closeup", category: "Camera Styles", icon: "Eye", prompt: "Stay just behind one shoulder. Follow the rhythm of breathing and settle on the profile." },
  { name: "One Take", category: "Camera Styles", icon: "Film", prompt: "Single continuous oner: a fluid Steadicam move follows the subject through the space in one unbroken take" },
  { name: "Loose Pursuit", category: "Camera Styles", icon: "Shuffle", prompt: "Run behind the action with a handheld camera, briefly lose the subject and catch up again." },
  { name: "Measured Track", category: "Camera Styles", icon: "Cog", prompt: "Advance on rails at a slow even pace. Keep the horizon fixed and finish close to the subject." },
];

const EFFECT_SPECS: MotionSpec[] = [
  // Destruction
  { name: "Disintegration", category: "Destruction", icon: "Wind", prompt: "The subject disintegrates into thousands of particles of dust that blow away in the wind" },
  { name: "Building Blast", slug: "building-explosion", category: "Destruction", icon: "Bomb", prompt: "The building behind the subject explodes in a massive fireball with debris flying, the subject stays calm" },
  { name: "Confetti Head Burst", slug: "head-explosion", category: "Destruction", icon: "Flame", prompt: "The subject's head bursts into a colorful cloud of confetti and smoke, surreal and playful" },
  { name: "Car Fireball", slug: "car-explosion", category: "Destruction", icon: "Car", prompt: "A car near the subject bursts into a huge fireball, flames and debris flying outward as the shockwave ripples through the scene" },
  { name: "Burst of Pigment", slug: "powder-explosion", category: "Destruction", icon: "Cloudy", prompt: "A burst of vivid colored powder erupts around the subject and fills the frame in billowing slow-motion clouds" },
  { name: "Lens Crack", category: "Destruction", icon: "Unplug", prompt: "Something strikes the camera and the lens cracks, spidering fractures spreading across the frame and distorting the light" },
  { name: "Floating Head", category: "Destruction", icon: "UserX", prompt: "Lift the head gently above the collar. Let it hover and slowly turn while the shoulders stay still." },
  // Elements
  { name: "Engulfed in Flames", slug: "set-on-fire", category: "Elements", icon: "Flame", prompt: "Flames ignite and engulf the subject, realistic fire and embers" },
  { name: "Fire Breath", category: "Elements", icon: "Flame", prompt: "The subject breathes out a powerful stream of fire" },
  { name: "Freezing", category: "Elements", icon: "Snowflake", prompt: "Frost spreads across the subject until they are frozen solid in ice" },
  { name: "Storm Charge", category: "Elements", icon: "Zap", prompt: "Run blue lightning from shoulder to shoulder. With each strike, light the eyes and nearby surfaces for a split second." },
  { name: "Water Splash", category: "Elements", icon: "Droplets", prompt: "A huge wave of water crashes over the subject in slow motion" },
  { name: "Flood", category: "Elements", icon: "Waves", prompt: "Water pours in and rises rapidly around the subject, flooding the whole space as objects float and the light ripples" },
  { name: "Blowing Sand", slug: "sand-storm", category: "Elements", icon: "Tornado", prompt: "A powerful wall of sand sweeps through the scene, swirling dust engulfing the subject as visibility drops" },
  { name: "Headwind", category: "Elements", icon: "Wind", prompt: "Send a gust straight into the face. Blow loose hair and clothing backward as the figure leans forward." },
  { name: "Spiral of Fire", slug: "fire-element", category: "Elements", icon: "Flame", prompt: "The subject summons fire: flames swirl up from their hands and spiral around their body like a fire elemental" },
  { name: "Flame Coat", category: "Elements", icon: "Flame", prompt: "Trace the seams of the clothing with fire until a moving layer of flames covers the outfit." },
  { name: "Magma Flow", category: "Elements", icon: "Flame", prompt: "Draw thin orange fissures along the skin. Widen them to show glowing lava beneath a dark crust." },
  { name: "Stone Armor", slug: "earth-element", category: "Elements", icon: "Mountain", prompt: "Rocks and soil rise from the ground and orbit the subject before forming stone armor around their body" },
  { name: "Ground Ripple", category: "Elements", icon: "Activity", prompt: "Drive one heel into the ground and send a circular ridge through the pavement, lifting dust along its edge." },
  { name: "Liquid Silhouette", slug: "water-element", category: "Elements", icon: "Droplet", prompt: "The subject's body turns into flowing, transparent water that ripples and splashes while keeping their shape" },
  { name: "Ribbon of Water", slug: "water-bending", category: "Elements", icon: "Waves", prompt: "The subject raises their hands and bends a ribbon of water through the air, twisting it around them in graceful arcs" },
  { name: "Whirlwind Gesture", slug: "air-bending", category: "Elements", icon: "Wind", prompt: "The subject sweeps their arms and a visible whirlwind spirals around them, lifting leaves and dust in a swirling vortex" },
  { name: "Frozen Petals", category: "Elements", icon: "Snowflake", prompt: "Grow a stem of clear ice between the fingers. Open the tip into a flower of sharp translucent petals." },
  // Magic
  { name: "Levitation", category: "Magic", icon: "Feather", prompt: "The subject slowly levitates off the ground, floating weightlessly" },
  { name: "Burst Copies", category: "Magic", icon: "Copy", prompt: "Split a single silhouette into several matching figures that spring outward along separate paths." },
  { name: "Step Apart", slug: "duplicate", category: "Magic", icon: "Copy", prompt: "The subject splits into several identical copies that step out side by side in sequence" },
  { name: "Drawn Through a Portal", slug: "portal", category: "Magic", icon: "CircleDot", prompt: "A glowing portal opens behind the subject and pulls them in" },
  { name: "Wings Unfold", slug: "angel-wings", category: "Magic", icon: "Feather", prompt: "Huge feathered angel wings unfold from the subject's back" },
  { name: "Golden Surge", slug: "super-saiyan", category: "Magic", icon: "Zap", prompt: "The subject powers up with a golden glowing aura and spiky glowing hair" },
  { name: "Light Change", category: "Magic", icon: "Sparkle", prompt: "Wind a ribbon of light from the feet to the head, changing the silhouette as it passes." },
  { name: "Radiant Core", category: "Magic", icon: "Sun", prompt: "Begin with a point of warm light inside the chest and send pulses through the arms and fingertips." },
  { name: "Fade from Sight", slug: "invisible", category: "Magic", icon: "EyeOff", prompt: "The subject fades away completely, body and clothes vanishing, leaving only displaced air and their footsteps behind" },
  { name: "Spirit Leap", category: "Magic", icon: "Ghost", prompt: "Leave the standing figure in place as a pale transparent double jumps free and hangs over the scene." },
  { name: "Eye Beams", category: "Magic", icon: "Eye", prompt: "Build two bright points in the pupils, then project narrow beams along the direction of the gaze." },
  { name: "Cape Flight", category: "Magic", icon: "Rocket", prompt: "Unfurl a cape in the wind and carry the wearer forward over the rooftops, trailing the fabric behind." },
  { name: "Lift Off", category: "Magic", icon: "Bird", prompt: "Rise vertically from a relaxed stance. Kick up a ring of dust and accelerate out of view." },
  { name: "Orbiting Props", category: "Magic", icon: "Orbit", prompt: "Lift nearby objects off their surfaces one by one and circle the figure at different heights." },
  { name: "Ink Vapor", category: "Magic", icon: "CloudFog", prompt: "Break the outline into curling ribbons of dark ink that drift upward like smoke." },
  // Transform
  { name: "Chrome Body", category: "Transform", icon: "Shield", prompt: "Spread a silver finish from the hands across the body. Bend reflections of the room over the moving metal." },
  { name: "Shifting Surface", category: "Transform", icon: "Layers", prompt: "Let waves of changing material pass over the skin, following the shape of every joint." },
  { name: "Turn Into Statue", category: "Transform", icon: "Landmark", prompt: "The subject turns into a white marble statue" },
  { name: "Melting", category: "Transform", icon: "Droplet", prompt: "The subject melts like wax into a puddle" },
  { name: "Serpent Hair", category: "Transform", icon: "Mountain", prompt: "Separate locks of hair into small coiling snakes. Let each turn toward the camera in sequence." },
  { name: "Cut Diamond", slug: "diamond", category: "Transform", icon: "Diamond", prompt: "The subject's body crystallizes into sparkling faceted diamond, refracting rainbow light" },
  { name: "Undercover", category: "Transform", icon: "Glasses", prompt: "Use a sharp turn of the head to reveal a fitted suit and dark glasses through a brief digital glitch." },
  { name: "Werewolf", category: "Transform", icon: "Moon", prompt: "Under the moonlight the subject hunches as fur sprouts, their face stretches into a snout and they transform into a werewolf" },
  { name: "Wild Form", category: "Transform", icon: "PawPrint", prompt: "Blend the features into an animal face as fur grows outward along the cheeks and neck." },
  { name: "Ape Form", category: "Transform", icon: "PawPrint", prompt: "Broaden the brow and shoulders, grow dense fur and settle into the stance of a great ape." },
  { name: "Cyborg", category: "Transform", icon: "Cpu", prompt: "Panels of the subject's skin slide open to reveal glowing circuits and chrome mechanics as they become a cyborg" },
  { name: "Polygon", category: "Transform", icon: "Hexagon", prompt: "The subject breaks down into a low-poly 3D model of flat colored triangles that shift and reassemble" },
  { name: "Wireframe", category: "Transform", icon: "Grid3x3", prompt: "The subject and scene turn into a glowing green 3D wireframe mesh that rotates and pulses" },
  { name: "Point Cloud", category: "Transform", icon: "Grip", prompt: "The subject dissolves into a shimmering 3D point cloud of glowing dots, like a lidar scan" },
  { name: "Vapor Drift", slug: "gas-transformation", category: "Transform", icon: "Cloudy", prompt: "The subject's body dissolves into a cloud of colored gas that swirls and drifts while keeping their silhouette" },
  // Nature
  { name: "Petal Breath", category: "Nature", icon: "Flower", prompt: "Open the lips on a slow exhale. Send a stream of flower petals spinning toward the lens." },
  { name: "Petal Lids", category: "Nature", icon: "Flower2", prompt: "Close the eyes and unfold layers of petals along both lash lines." },
  { name: "Garden Rush", category: "Nature", icon: "Sprout", prompt: "Send shoots up the clothing. Open leaves and small flowers as the stems reach the shoulders." },
  { name: "Vine Growth", category: "Nature", icon: "Leaf", prompt: "Twist new vines around the ankles and climb toward the wrists, opening leaves at each turn." },
  { name: "Cherry Shower", category: "Nature", icon: "Flower", prompt: "Carry pink blossom petals across the scene on a diagonal breeze and let a few catch in the hair." },
  { name: "Airborne Shoal", category: "Nature", icon: "Fish", prompt: "Bring pale blue fish in from the edges to swim through the air, parting around the face." },
  { name: "Lantern Shoal", category: "Nature", icon: "Fish", prompt: "Pass glowing fish through the dark foreground, moving patches of colored light across the skin." },
  { name: "Jellyfish Tide", category: "Nature", icon: "Shell", prompt: "Float clear bell-shaped jellyfish through the shot, their long threads trailing each slow pulse." },
  // Horror
  { name: "Ink Tears", slug: "black-tears", category: "Horror", icon: "Droplet", prompt: "Thick black liquid streams slowly from the subject's eyes down their cheeks" },
  { name: "Tentacles", category: "Horror", icon: "Waypoints", prompt: "Slimy tentacles emerge from the subject's eyes, twisting and writhing as if alive" },
  { name: "Surface Pulse", category: "Horror", icon: "Hand", prompt: "Press the shapes of fingers against a flexible surface from underneath, then let the surface spring back." },
  { name: "Spider Breath", category: "Horror", icon: "Bug", prompt: "Open the lips as a stream of tiny spiders crawls out over the chin. Follow one along the collar." },
  { name: "Hollow Grimace", slug: "horror-face", category: "Horror", icon: "Skull", prompt: "The subject's face suddenly contorts into a terrifying demonic grimace with hollow eyes as the lights flicker" },
  // Stylize
  { name: "Flying Paint", slug: "paint-splash", category: "Stylize", icon: "Paintbrush", prompt: "Bright paint splashes onto the subject from all sides in slow motion" },
  { name: "Datamosh", category: "Stylize", icon: "Binary", prompt: "Glitchy datamosh effect: pixels smear and bleed between frames" },
  { name: "Lens Flare", category: "Stylize", icon: "Sun", prompt: "A cinematic anamorphic lens flare sweeps across the frame" },
  { name: "Glitch", category: "Stylize", icon: "Tv", prompt: "Digital glitch distortion with RGB split and scanlines" },
  { name: "Lens Smudges", slug: "dirty-lens", category: "Stylize", icon: "CircleDashed", prompt: "Smudges, dust and water drops on the lens catch the light as the camera drifts, raw and gritty" },
  { name: "Press Flash", slug: "paparazzi", category: "Stylize", icon: "Camera", prompt: "A barrage of camera flashes fires around the subject as unseen paparazzi crowd in, red-carpet chaos" },
  { name: "X-Ray", category: "Stylize", icon: "ScanLine", prompt: "An X-ray scan sweeps across the subject, revealing their glowing skeleton beneath translucent skin" },
  { name: "Face Mosaic", slug: "pixelated-face", category: "Stylize", icon: "Grid2x2", prompt: "The subject's face becomes a blocky pixel mosaic that shifts and reshuffles as they move" },
  { name: "Moving Censor Bars", slug: "censorship", category: "Stylize", icon: "EyeOff", prompt: "Black censor bars and blur boxes pop onto the subject comically as they move, tabloid TV style" },
  { name: "Light Trails", category: "Stylize", icon: "PenLine", prompt: "Leave a fine luminous line behind every moving edge and fade it gradually after each gesture." },
  { name: "Future Visor", category: "Stylize", icon: "Glasses", prompt: "Slide a curved glass visor over the eyes and reflect tiny moving instruments in its surface." },
  // Playful
  { name: "Squish", category: "Playful", icon: "Hand", prompt: "Hands squish the subject like a soft, squishy toy" },
  { name: "Inflate", category: "Playful", icon: "Circle", prompt: "The subject inflates like a balloon and floats up" },
  { name: "Deflate", category: "Playful", icon: "CircleDashed", prompt: "The subject deflates like a balloon and shrinks" },
  { name: "Cakeify", category: "Playful", icon: "Cake", prompt: "A knife cuts into the subject revealing it is a cake inside" },
  { name: "Crush", category: "Playful", icon: "Hammer", prompt: "A hydraulic press crushes the subject flat" },
  { name: "Muscle Up", category: "Playful", icon: "Dumbbell", prompt: "The subject flexes as their muscles grow huge" },
  { name: "Pressed Flat", category: "Playful", icon: "PanelTop", prompt: "Compress the figure into a thin print on the ground. Hold its outline as the camera looks down." },
  { name: "Speed Streak", category: "Playful", icon: "Zap", prompt: "Launch into a sprint that leaves a bright streak across the scene. Let it fade after the runner exits." },
  { name: "Space Patrol", category: "Playful", icon: "Rocket", prompt: "Snap plates of futuristic armor into place and have the fully suited figure charge past the camera." },
  { name: "Fantasy Gate", category: "Playful", icon: "Sparkles", prompt: "Fold the ordinary landscape outward to reveal a winding path among oversized plants and glowing doors." },
  // Scale
  { name: "Planet Reveal", slug: "earth-zoom-out", category: "Scale", icon: "Globe", prompt: "The camera zooms out from the subject all the way to space, revealing the planet" },
  { name: "Tiny Planet", category: "Scale", icon: "Globe2", prompt: "The scene curls into a tiny planet around the subject" },
  { name: "Giant", category: "Scale", icon: "Maximize", prompt: "The subject grows into a giant towering over the city" },
  { name: "Giants Downtown", slug: "giant-people", category: "Scale", icon: "Users", prompt: "Colossal people as tall as skyscrapers walk through the city behind the subject, who looks up in awe" },
  // Viral (the parity studio /viral)
  { name: "Room of Fish", slug: "aquarium", category: "Viral", icon: "Fish", prompt: "The room fills with water like a giant aquarium, colorful fish and bubbles swirling around the subject" },
  { name: "Blast Radius", category: "Viral", icon: "Atom", prompt: "Flash white behind the horizon, then raise a column of dust and push a shock front toward the camera." },
  { name: "Copy Crowd", category: "Viral", icon: "Users", prompt: "Fill the background row by row with doubles of the person in front. Give each a slightly different gesture." },
  { name: "Coast Cruise", category: "Viral", icon: "Palmtree", prompt: "Track a ride along the wet sand. Catch the reflection under the rider between small breaking waves." },
  { name: "Wild Arrival", category: "Viral", icon: "PawPrint", prompt: "Open two large eyes in the darkness behind the figure. Bring a towering creature forward into the light." },
  { name: "Boil Over", category: "Viral", icon: "Thermometer", prompt: "Flush the face red as the brow tightens, then release twin jets of cartoon steam." },
  { name: "Creature Cuddle", slug: "buddy", category: "Viral", icon: "Dog", prompt: "A friendly cute companion creature pops into the frame and snuggles up next to the subject, who laughs and hugs it" },
  { name: "Coastal Drive", slug: "car-drive", category: "Viral", icon: "Car", prompt: "The subject drives a convertible along a scenic coastal road, hand on the wheel, hair blowing, filmed from the passenger side" },
  { name: "Wardrobe Shower", category: "Viral", icon: "Shirt", prompt: "Drop a stream of colorful shirts and jackets from overhead, turning in the air as they land." },
  { name: "Pigment Storm", category: "Viral", icon: "CloudRain", prompt: "Pour several colors of paint down over the figure and let the streams merge as they run off the fabric." },
  { name: "Soft Cloud", category: "Viral", icon: "Cloud", prompt: "Gather puffs of pastel mist beneath the subject. Sink slowly into the soft mass as it fills the frame." },
  { name: "Tears Fall", slug: "crying", category: "Viral", icon: "Frown", prompt: "The subject's lip trembles and they burst into dramatic tears, sobbing as tears stream down their cheeks" },
  { name: "Romantic Encounter", category: "Viral", icon: "Heart", prompt: "Pull back to reveal a table for two at dusk, with candles on the table and strings of lights overhead." },
  { name: "Tipsy Fighter", category: "Viral", icon: "Wine", prompt: "Weave from one foot to the other, recover from a comic stumble and finish in a precise martial arts stance." },
  { name: "Walk Away from the Blast", slug: "explosion", category: "Viral", icon: "Bomb", prompt: "A huge explosion erupts behind the subject as they walk calmly away from it, eyes fixed straight ahead, action-movie style" },
  { name: "Fairy Swarm", category: "Viral", icon: "Sparkles", prompt: "Set a group of tiny winged lights circling the figure, darting in and out of focus." },
  { name: "Fireworks Overhead", slug: "firework", category: "Viral", icon: "PartyPopper", prompt: "Colorful fireworks burst in the night sky behind the subject, lighting their face in flashes of color" },
  { name: "Sepia Memories", slug: "flashback", category: "Viral", icon: "History", prompt: "The frame shifts into a hazy sepia flashback as younger memories of the subject flicker past, then returns to the present" },
  { name: "Huge Hand", category: "Viral", icon: "Hand", prompt: "Reach toward the camera with one hand growing rapidly until a fingertip covers the lens." },
  { name: "Friends Crowd In", slug: "group-photo", category: "Viral", icon: "Users", prompt: "Friends rush into the frame around the subject and squeeze together for a cheerful group photo as a flash goes off" },
  { name: "Air Rescue", category: "Viral", icon: "Plane", prompt: "Bring a helicopter overhead. Drop a rope ladder beside the figure and lift them away as they grab a rung." },
  { name: "Onstage Live", slug: "live-concert", category: "Viral", icon: "Music", prompt: "The subject performs on a huge concert stage with blazing lights, smoke and a massive crowd cheering" },
  { name: "Blast Behind", category: "Viral", icon: "Bomb", prompt: "Point off camera to distract the crowd, then set off a bright explosion behind everyone." },
  { name: "Swirl of Banknotes", slug: "money-rain", category: "Viral", icon: "Banknote", prompt: "Banknotes rain down from above and swirl around the subject, who catches them and throws them in the air" },
  { name: "Monster Shift", category: "Viral", icon: "Skull", prompt: "Distort the shadow first, then let the body take on the outline and textured skin of a large creature." },
  { name: "Mystic Fog", category: "Viral", icon: "Sparkles", prompt: "Roll low fog around the feet and raise it in a spiral threaded with faint points of light." },
  { name: "Aurora Sky", slug: "northern-lights", category: "Viral", icon: "Sparkles", prompt: "Shimmering green and purple aurora ripples across the night sky above the subject as the camera tilts up" },
  { name: "Oni in Smoke", slug: "oni-mask", category: "Viral", icon: "Drama", prompt: "A red Japanese oni demon mask materializes over the subject's face in a swirl of smoke as their eyes glow" },
  { name: "Spin to Change Outfits", slug: "outfit-switch", category: "Viral", icon: "Shirt", prompt: "The subject spins and their outfit instantly switches to a completely different look with a flash of light" },
  { name: "Slice Shower", category: "Viral", icon: "Pizza", prompt: "Rain triangular pizza slices into the shot. Follow the figure as they try to catch one in their mouth." },
  { name: "Plasma Shockwave", slug: "plasma-explosion", category: "Viral", icon: "Zap", prompt: "A sphere of glowing blue plasma charges in the subject's hands and explodes outward in a crackling shockwave" },
  { name: "Backwards into the Pool", slug: "pool-jump", category: "Viral", icon: "Waves", prompt: "The subject leaps backward into a sparkling swimming pool in slow motion, a big splash erupting" },
  { name: "Blackbird Wipe", category: "Viral", icon: "Bird", prompt: "Sweep a dense flock of black birds across the lens, uncovering the next scene behind the last wing." },
  { name: "Premiere Walk", slug: "red-carpet", category: "Viral", icon: "Star", prompt: "The subject walks the red carpet at a premiere, posing for the cameras as flashes pop and fans cheer" },
  { name: "Push Through a Detail", slug: "seamless-transition", category: "Viral", icon: "ArrowRightLeft", prompt: "The camera pushes through a detail of the scene and seamlessly emerges into a new location with the subject in the same pose" },
  { name: "Startled Closeup", slug: "shocked", category: "Viral", icon: "Frown", prompt: "The subject's jaw drops and their eyes go wide in exaggerated shock as the camera snap-zooms in" },
  { name: "Ghostly Guardian", slug: "spirit-animal", category: "Viral", icon: "PawPrint", prompt: "A glowing translucent spirit animal materializes beside the subject and walks around them protectively" },
  { name: "Living Tattoos", slug: "tattoo-animation", category: "Viral", icon: "PenTool", prompt: "Ink tattoos appear on the subject's skin and come alive, the drawings crawling and moving across their arms" },
  { name: "Express Pass", category: "Viral", icon: "TrainFront", prompt: "Send a fast train across the entire foreground. Reveal the second location as its final carriage clears." },
  { name: "Primate Shift", category: "Viral", icon: "PawPrint", prompt: "Shorten the muzzle and change the ears and hairline into those of a playful monkey." },
  // UGC (the parity studio /ugc)
  { name: "Ballet", category: "UGC", icon: "Music", prompt: "The subject performs graceful ballet turns and an arabesque in a bright studio, filmed on a phone" },
  { name: "Eating", category: "UGC", icon: "Utensils", prompt: "The subject takes a bite of their food and reacts with delight to the phone camera, casual creator vlog style" },
  { name: "Adjust and Strike a Pose", slug: "fix-and-pose", category: "UGC", icon: "Camera", prompt: "The subject fixes their hair and outfit in front of the phone camera, then snaps into a confident pose" },
  { name: "Hair Flip", slug: "hair-style", category: "UGC", icon: "Scissors", prompt: "The subject flips and runs their fingers through their hair, showing off a fresh hairstyle to the phone camera" },
  { name: "Jog Alongside", slug: "handheld-run", category: "UGC", icon: "Footprints", prompt: "Shaky phone footage running alongside the subject as they jog and laugh, authentic and energetic" },
  { name: "Burst of Joy", slug: "happy", category: "UGC", icon: "Smile", prompt: "The subject breaks into a big genuine smile and laughs toward the phone camera" },
  { name: "Big Grin", category: "UGC", icon: "Laugh", prompt: "Stretch the smile wider with each beat and finish on an exaggerated toothy grin." },
  { name: "Furious Look", category: "UGC", icon: "Angry", prompt: "Tighten the jaw, lower the brow and hold an intense stare as the camera moves a little closer." },
  { name: "Coffee by the Window", slug: "morning-routine", category: "UGC", icon: "Sunrise", prompt: "Morning routine vlog: the subject stretches by a sunny window, sips coffee and smiles at the phone camera" },
  { name: "Motorbike Passenger", slug: "motor-ride", category: "UGC", icon: "Bike", prompt: "The subject rides a motorbike down an open road, filmed on a phone from the back seat, wind rushing" },
  { name: "Style Turn", category: "UGC", icon: "Shirt", prompt: "Film a mirror outfit check on a phone, turning sideways to show the fit and then back to face the glass." },
  { name: "Freeze Highlight", category: "UGC", icon: "Mountain", prompt: "Stop on the strongest pose and separate the outline from a dimmed background for a brief highlight." },
  { name: "Dish Reveal", category: "UGC", icon: "UtensilsCrossed", prompt: "Tilt the phone from the diner's face to the plated food and hold on the texture of the first bite." },
  { name: "Golden Halo", category: "UGC", icon: "Sun", prompt: "Build a ring of amber light behind the head and fan delicate rays outward through the air." },
  { name: "Dune Wipe", category: "UGC", icon: "Hourglass", prompt: "Blow a sheet of fine sand over the lens. Let it fall away to uncover the next view." },
  { name: "Selfie", category: "UGC", icon: "Smartphone", prompt: "Front-facing selfie video: the subject holds the phone at arm's length, chatting and smiling naturally" },
  { name: "Mirror Check", category: "UGC", icon: "Smartphone", prompt: "Raise a phone to frame a full outfit, tilt down to the shoes and swing back to a smile." },
  { name: "Selfie Sequence", slug: "selfie-posing", category: "UGC", icon: "Smartphone", prompt: "The subject strikes a series of quick playful poses in a selfie video, changing angles each beat" },
  { name: "Tripod Portraits", slug: "static-posing", category: "UGC", icon: "PersonStanding", prompt: "The phone stays on a tripod as the subject cycles through several stylish poses, natural and confident" },
  { name: "Shades On", slug: "sunglasses", category: "UGC", icon: "Glasses", prompt: "The subject slides on a pair of sunglasses with a cool smirk at the phone camera" },
  { name: "On the Yacht Deck", slug: "yacht", category: "UGC", icon: "Sailboat", prompt: "The subject relaxes on the deck of a luxury yacht cruising turquoise water, phone camera panning across the view" },
  // Commercial
  { name: "Balloon Lift", slug: "balloon", category: "Commercial", icon: "Circle", prompt: "Colorful balloons lift the product or subject gently into the air against a clean studio backdrop" },
  { name: "Exploded View", category: "Commercial", icon: "Boxes", prompt: "The product separates into its individual components which float apart in a clean exploded view, then reassemble" },
  // Transitions (start & end frame)
  { name: "Flipping Strips", slug: "column-wipe", category: "Transitions", icon: "Columns3", endFrame: true, prompt: "Split the picture into upright strips. Turn each strip in sequence to show the second image on its reverse." },
  { name: "Dive into a Screen", slug: "display-transition", category: "Transitions", icon: "Monitor", endFrame: true, prompt: "The camera pushes into a screen in the start frame, and the display content becomes the end frame as it fills the view" },
  { name: "Wall of Fire", slug: "flame-transition", category: "Transitions", icon: "Flame", endFrame: true, prompt: "Flames sweep across the frame and burn away the start frame, revealing the end frame beneath" },
  { name: "Palm Over Lens", slug: "hand-transition", category: "Transitions", icon: "Hand", endFrame: true, prompt: "A hand swipes across the lens, covering the start frame, and pulls away to reveal the end frame" },
  { name: "Opening in the Frame", slug: "hole-transition", category: "Transitions", icon: "CircleDot", endFrame: true, prompt: "A hole opens in the middle of the start frame and the camera dives through it into the end frame" },
  { name: "Land Somewhere New", slug: "jump-transition", category: "Transitions", icon: "ArrowUp", endFrame: true, prompt: "The subject jumps toward the camera and lands in the end frame's location, matched on the action" },
  { name: "Liquid Peel", slug: "melt-transition", category: "Transitions", icon: "Droplet", endFrame: true, prompt: "The start frame melts and drips away like liquid, revealing the end frame underneath" },
  { name: "Smoke Curtain", slug: "smoke-transition", category: "Transitions", icon: "CloudFog", endFrame: true, prompt: "Thick smoke billows across the frame, swallowing the start frame, and clears on the end frame" },
  { name: "Water Across the Lens", slug: "splash-transition", category: "Transitions", icon: "Droplets", endFrame: true, prompt: "A splash of water bursts across the lens, washing the start frame away and settling on the end frame" },
  { name: "Passing Truck", slug: "truck-wipe", category: "Transitions", icon: "Truck", endFrame: true, prompt: "Drive a box truck close across the frame. Cut behind its side panel to reveal the new background." },
  // Blockbuster (Visual Effects / Effects 2.0)
  { name: "Backdrop Glide", category: "Blockbuster", icon: "MoveHorizontal", prompt: "Keep the foreground figure centered while the scenery slides sideways into a new location." },
  { name: "Rough Transit", category: "Blockbuster", icon: "Gauge", prompt: "Launch the platform under the figure into a bumpy ride, with the rider scrambling to keep balance." },
  { name: "Window Heist", category: "Blockbuster", icon: "Hammer", prompt: "Start outside a display case. Track a gloved hand as it breaks the pane, snatches a lit jewel and leaves glass spinning behind it." },
  { name: "Summit Flip", category: "Blockbuster", icon: "RotateCcw", prompt: "Tilt up through a single backward somersault. Linger at full height and pick up speed as both shoes meet the ground." },
  { name: "Skyline Stride", category: "Blockbuster", icon: "Building2", prompt: "Shoot from curb height. Grow the figure until its shadow covers the intersection, then follow one foot as it clears a line of cars." },
  { name: "Cutout", category: "Blockbuster", icon: "Scissors", prompt: "The subject peels out of the scene as a flat paper cutout and flutters through the frame before landing back in place" },
  { name: "Screen Recursion", category: "Blockbuster", icon: "Copy", prompt: "Move straight through the phone glass into another view of this exact composition. Repeat twice, aligning the screen edges on each pass." },
  { name: "Candid Take", category: "Blockbuster", icon: "Smile", prompt: "Lock the camera on a calm face. Let debris burst outward behind it while the subject keeps looking into the lens." },
  { name: "Changing Worlds", category: "Blockbuster", icon: "Globe", prompt: "Hold the performer in the same spot as the ground and horizon flow from a courtyard into dunes and then an icy valley." },
  { name: "Lace Steps", category: "Blockbuster", icon: "Spline", prompt: "Follow a slow walk. With each footfall stitch another band of fine white lace over the fabric, following its folds." },
  { name: "Fire Walker", category: "Blockbuster", icon: "Flame", prompt: "Walk steadily toward the lens through rising flames, casting warm flickers across the ground with each step." },
  { name: "Jet Departure", category: "Blockbuster", icon: "Ticket", prompt: "Sweep an oversized boarding pass into view. Step through its center and emerge at the destination." },
  { name: "Creature Pose", category: "Blockbuster", icon: "PawPrint", prompt: "Bring a friendly giant into view behind the subject. Have both strike the same diagonal arm pose on cue." },
  { name: "Slow Descent", category: "Blockbuster", icon: "Feather", prompt: "Tip backward and float down in slow motion, letting the clothing rise as the body falls." },
  { name: "LiDAR Sweep", slug: "lidar-transition", category: "Blockbuster", icon: "Radar", prompt: "A lidar scanning wave sweeps across the scene, turning it into a glowing point-cloud scan that rebuilds as a new reality" },
  { name: "Building Ripple", category: "Blockbuster", icon: "Building", prompt: "Run a wave along the street, bending each facade and straightening it again as the wave passes." },
  { name: "Cast of Doubles", slug: "clones", category: "Blockbuster", icon: "Copy", prompt: "Several clones of the subject step out from their body, each doing a different action in the same scene" },
  { name: "Copies to the Horizon", slug: "infinite-clones", category: "Blockbuster", icon: "Infinity", prompt: "The camera pulls back to reveal endless rows of identical clones of the subject stretching to the horizon" },
  { name: "Photos and Tape", slug: "scrapbook-collage", category: "Blockbuster", icon: "Images", prompt: "The scene breaks into a handmade scrapbook collage of cutout photos, tape and doodles that animates around the subject" },
  { name: "Pause Reality", category: "Blockbuster", icon: "Pause", prompt: "Stop everything in the scene except the central figure, who moves between suspended objects." },
  { name: "Bronze Warrior", category: "Blockbuster", icon: "Swords", prompt: "Replace the clothes with polished bronze armor and a crested helmet as the figure takes a commanding stance." },
  { name: "Dark Wings", category: "Blockbuster", icon: "Feather", prompt: "Unfold two large black feathered wings behind the shoulders. Let loose feathers drift past the lens." },
  { name: "Single Eye", category: "Blockbuster", icon: "Eye", prompt: "Blend both eyes into one large eye at the center of the face and blink once." },
  { name: "Held Instant", category: "Blockbuster", icon: "Pause", prompt: "Stop the action in midair and move the camera around the suspended scene before time resumes." },
  { name: "Sudden Disappearance", slug: "vanish", category: "Blockbuster", icon: "EyeOff", prompt: "With a flick of the wrist, the subject vanishes in a puff of glittering smoke, leaving the scene empty" },
  { name: "Arena Champion", category: "Blockbuster", icon: "Swords", prompt: "Set the fighter under a circle of arena lights and raise both arms to the crowd." },
  { name: "Flock in Flight", slug: "pigeons", category: "Blockbuster", icon: "Bird", prompt: "A huge flock of pigeons bursts up around the subject and swirls through the frame in slow motion" },
  { name: "Castle of Sparks", slug: "fairytale-castle", category: "Blockbuster", icon: "Castle", prompt: "A magical fairytale castle rises in the distance behind the subject as sparkles swirl and fireworks burst above it" },
  { name: "Stage Debut", slug: "superstar", category: "Blockbuster", icon: "Star", prompt: "Stage lights snap on and the subject is revealed as a superstar on a glittering stage, confetti falling and crowd roaring" },
  { name: "Dutch Portrait", slug: "pearl-earring", category: "Blockbuster", icon: "Gem", prompt: "The subject becomes a living Dutch Golden Age painting in a blue and gold head wrap with a pearl earring, glancing over their shoulder" },
  { name: "Board Pup", category: "Blockbuster", icon: "Dog", prompt: "Place a dog on a rolling skateboard. Keep all four paws balanced as the board curves along the pavement." },
  { name: "Sunbeams Underwater", slug: "blue-depth", category: "Blockbuster", icon: "Waves", prompt: "The scene sinks into the deep blue ocean, light rays shimmering down as the subject floats weightlessly underwater" },
  { name: "Spotlight Moonwalk", slug: "moonwalk", category: "Blockbuster", icon: "Moon", prompt: "The subject performs a flawless moonwalk, gliding backward smoothly under a single spotlight" },
  { name: "Dolphin Leap", slug: "dolphin-ride", category: "Blockbuster", icon: "Fish", prompt: "The subject rides on the back of a leaping dolphin across sparkling ocean waves" },
  { name: "Sunlit Brushstrokes", slug: "impressionist-light", category: "Blockbuster", icon: "Palette", prompt: "Build the scene from short patches of paint. Let broken reflections dance over a sunlit pond." },
  // Mixed Media (video restyles)
  { name: "Neon Melt", category: "Mixed Media", icon: "FlaskConical", parity: RESTYLE, prompt: "Pull bright edges into winding bands of liquid color that lag behind the movement." },
  { name: "Acrylic", category: "Mixed Media", icon: "Brush", parity: RESTYLE, prompt: "Lay down opaque blocks of acrylic paint with visible knife edges and streaks of wet pigment." },
  { name: "Split Reflection", category: "Mixed Media", icon: "Shapes", parity: RESTYLE, prompt: "Break the image into irregular mirror shards, offsetting the reflected action slightly in each one." },
  { name: "Bubbles", category: "Mixed Media", icon: "Circle", parity: RESTYLE, prompt: "Iridescent soap bubbles float through the frame, each one reflecting and refracting the subject" },
  { name: "Smoke Haze", category: "Mixed Media", icon: "Leaf", parity: RESTYLE, prompt: "Pass a thin green mist in front of the camera and curl a trail of smoke around the outline." },
  { name: "Canvas", category: "Mixed Media", icon: "Frame", parity: RESTYLE, prompt: "The moving scene is painted onto textured canvas, brushstrokes and canvas weave visible as the subject moves" },
  { name: "Ice Sensor", category: "Mixed Media", icon: "Thermometer", parity: RESTYLE, prompt: "Map warm surfaces to orange and cool surfaces to deep blue, like a thermal display." },
  { name: "Comic", category: "Mixed Media", icon: "Zap", parity: RESTYLE, prompt: "Comic book restyle: bold ink outlines, halftone dots and flat colors, with action lines as the subject moves" },
  { name: "Strobe Panels", category: "Mixed Media", icon: "Zap", parity: RESTYLE, prompt: "Frame the movement in thick ink panels with a burst of white on each impact." },
  { name: "Fragments", category: "Mixed Media", icon: "Shapes", parity: RESTYLE, prompt: "The image breaks into floating geometric fragments that drift and reassemble around the moving subject" },
  { name: "Bristle Marks", category: "Mixed Media", icon: "Paintbrush", parity: RESTYLE, prompt: "Follow the shape of each moving object with broad strokes of thick paint and visible brush ridges." },
  { name: "Kaleido", category: "Mixed Media", icon: "Rainbow", parity: RESTYLE, prompt: "Rotate mirrored slices of the scene around the center and cycle their colors with the movement." },
  { name: "Lava", category: "Mixed Media", icon: "Flame", parity: RESTYLE, prompt: "Molten lava restyle: the scene glows orange and black, the subject's outline flowing like magma" },
  { name: "Paper Stack", category: "Mixed Media", icon: "Layers", parity: RESTYLE, prompt: "Rebuild each frame from overlapping scraps of printed paper. Cast a thin shadow under each torn edge." },
  { name: "Magazine", category: "Mixed Media", icon: "BookOpen", parity: RESTYLE, prompt: "Glossy magazine restyle: the frame becomes a printed editorial spread with halftone print texture and typography blocks around the subject" },
  { name: "Marble", category: "Mixed Media", icon: "Landmark", parity: RESTYLE, prompt: "Marble restyle: the subject and scene appear carved from veined white marble that moves like a living sculpture" },
  { name: "Modern", category: "Mixed Media", icon: "Shapes", parity: RESTYLE, prompt: "Modern-art restyle: flat bold color fields and clean geometric shapes reinterpret the scene as it moves" },
  { name: "Parallel Frames", category: "Mixed Media", icon: "Layers", parity: RESTYLE, prompt: "Split the shot into synchronized views, giving each its own colors and surface texture." },
  { name: "Noir", category: "Mixed Media", icon: "Moon", parity: RESTYLE, prompt: "Film noir restyle: high-contrast black and white, venetian-blind shadows and smoky atmosphere" },
  { name: "Ocean", category: "Mixed Media", icon: "Waves", parity: RESTYLE, prompt: "Ocean restyle: caustic underwater light ripples over the scene in deep blue tones as bubbles rise" },
  { name: "Origami", category: "Mixed Media", icon: "Shapes", parity: RESTYLE, prompt: "Origami restyle: the subject and scene are made of folded paper, creases flexing as they move" },
  { name: "Overexposed", category: "Mixed Media", icon: "SunDim", parity: RESTYLE, prompt: "Overexposed dreamy restyle: blown-out highlights, bloom and washed pastel tones around the moving subject" },
  { name: "Palette", category: "Mixed Media", icon: "Palette", parity: RESTYLE, prompt: "The scene is repainted live in a restricted bold color palette, flat posterized color blocks shifting with the motion" },
  { name: "Paper", category: "Mixed Media", icon: "FileText", parity: RESTYLE, prompt: "Paper cut-out stop-motion restyle: layered construction-paper shapes with visible texture and shadows" },
  { name: "Particles", category: "Mixed Media", icon: "Sparkles", parity: RESTYLE, prompt: "The subject is rendered as streams of glowing particles that scatter and reform with every movement" },
  { name: "Light Scatter", category: "Mixed Media", icon: "Lightbulb", parity: RESTYLE, prompt: "Bloom patches of colored light across changing parts of the scene, fading one as another appears." },
  { name: "Sketch", category: "Mixed Media", icon: "Pencil", parity: RESTYLE, prompt: "Pencil sketch restyle: the moving scene is drawn in graphite lines on white paper, lines redrawn every frame" },
  { name: "Neon Slime", category: "Mixed Media", icon: "Biohazard", parity: RESTYLE, prompt: "Pour luminous green gel along the contours, stretching it into strings as objects move apart." },
  { name: "Tracking", category: "Mixed Media", icon: "Crosshair", parity: RESTYLE, prompt: "Motion-tracking HUD restyle: tracking boxes, crosshairs and data labels lock onto the subject and follow every move" },
  { name: "Ink Pair", category: "Mixed Media", icon: "Contrast", parity: RESTYLE, prompt: "Reduce the image to two flat inks, using one for silhouettes and the other for open space." },
  { name: "Ultraviolet", category: "Mixed Media", icon: "Lightbulb", parity: RESTYLE, prompt: "Ultraviolet blacklight restyle: deep purple darkness with fluorescent highlights glowing on the subject" },
  { name: "Vintage", category: "Mixed Media", icon: "Film", parity: RESTYLE, prompt: "Vintage film restyle: faded warm colors, gate weave, dust, scratches and light flicker of old 8mm footage" },
  { name: "Retro Desktop", slug: "windows", category: "Mixed Media", icon: "AppWindow", parity: RESTYLE, prompt: "Retro desktop restyle: the moving scene plays inside stacked old computer windows that pop open and drag around the screen" },
  // Relight (lighting presets)
  { name: "Silhouette", category: "Relight", icon: "User", parity: RESTYLE, prompt: "Strong backlight behind the subject turns them into a dark silhouette with a glowing rim, while they move slowly" },
  { name: "Practicals", category: "Relight", icon: "Lamp", parity: RESTYLE, prompt: "The scene is lit only by practical lamps in the frame, warm pools of light and moody falloff on the subject" },
  { name: "Window", category: "Relight", icon: "AppWindow", parity: RESTYLE, prompt: "Soft natural light streams through a window onto the subject, gentle shadows of the window frame across the scene" },
  { name: "Narrow Top Light", slug: "crown-light", category: "Relight", icon: "ArrowDownToLine", parity: RESTYLE, prompt: "Place one narrow lamp directly overhead, throwing the brow and chin into shadow." },
  { name: "Contre-jour", category: "Relight", icon: "Sunset", parity: RESTYLE, prompt: "Contre-jour lighting: the sun sits directly behind the subject, flaring into the lens with glowing hair light" },
  { name: "Soft Cross Light", slug: "feathered-pair", category: "Relight", icon: "Lightbulb", parity: RESTYLE, prompt: "Aim two wide soft sources across the face from opposite sides, easing the shadows on both cheeks." },
  // Color grades
  { name: "35mm Palette", slug: "film-colors", category: "Color Grade", icon: "Film", parity: RESTYLE, prompt: "Graded like 35mm motion-picture film: soft contrast, warm highlights, rich color and fine grain" },
  { name: "Obsidian Shine", category: "Color Grade", icon: "Moon", parity: RESTYLE, prompt: "Deepen the shadows to polished black while holding crisp white glints on curved edges." },
  { name: "Rose Sorbet", category: "Color Grade", icon: "Candy", parity: RESTYLE, prompt: "Wash the highlights in pale pink, lift the blacks and soften transitions across skin." },
  { name: "Citrus Punch", category: "Color Grade", icon: "Citrus", parity: RESTYLE, prompt: "Push greens toward yellow and give bright areas a sharp lime tint against clean shadows." },
  { name: "Faded Denim", category: "Color Grade", icon: "Droplets", parity: RESTYLE, prompt: "Cool the midtones toward washed blue and fade the darkest tones like a worn print." },
  { name: "Ivory Veil", slug: "cream-haze", category: "Color Grade", icon: "Palette", parity: RESTYLE, prompt: "Blend a warm ivory veil into the highlights and keep contrast low throughout." },
  { name: "Night Shift", category: "Color Grade", icon: "Clock", parity: RESTYLE, prompt: "Pull the dark tones toward blue-green and add a fine layer of grain to muted colors." },
  { name: "Red Watch", category: "Color Grade", icon: "Moon", parity: RESTYLE, prompt: "Tint deep shadows crimson while preserving warm skin, narrow highlights and dark corners." },
  { name: "Bleach Bypass", category: "Color Grade", icon: "Contrast", parity: RESTYLE, prompt: "Bleach bypass grade: desaturated colors, harsh contrast and silvery highlights" },
  { name: "Dry Heat", category: "Color Grade", icon: "Sun", parity: RESTYLE, prompt: "Drain most color from a sunlit exposure and keep a dry amber cast in the brightest areas." },
  { name: "Silver Tones", category: "Color Grade", icon: "Contrast", parity: RESTYLE, prompt: "Remove hue, separate the midtone grays and keep a bright silver edge on highlights." },
  { name: "Blue Alloy", category: "Color Grade", icon: "Snowflake", parity: RESTYLE, prompt: "Cool reflections to steel blue and let dark neutrals stay nearly black." },
  { name: "Electric Signs", category: "Color Grade", icon: "Zap", parity: RESTYLE, prompt: "Push pools of magenta and cyan light against deep blue shadows without clipping the bright signs." },
  { name: "Daylight Balance", category: "Color Grade", icon: "Leaf", parity: RESTYLE, prompt: "Keep whites neutral in daylight and separate greens naturally from warm skin." },
  { name: "Streetlamp Fade", category: "Color Grade", icon: "Lamp", parity: RESTYLE, prompt: "Add orange pools of light with soft edges, leaving the spaces between them dim and slightly green." },
  { name: "Copper and Teal", category: "Color Grade", icon: "Clapperboard", parity: RESTYLE, prompt: "Separate copper skin tones from cool teal backgrounds with strong contrast and restrained highlights." },
];

export const MOTIONS: Preset[] = build("motion", MOTION_SPECS, 250);
export const EFFECTS: Preset[] = build("effect", EFFECT_SPECS, 20);
