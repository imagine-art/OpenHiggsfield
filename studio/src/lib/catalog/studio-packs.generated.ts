// Maintained locally.

export interface PackMeta {
  id: string;
  name: string;
  count: number;
  description: string;
  product: "photodump" | "instadump";
}

export interface FashionTemplateMeta {
  id: string;
  name: string;
  /** Shots in the template (Fuobe's photoset makes one photo per shot). */
  shots: number;
  description: string;
}

export const PHOTODUMP_PACKS: PackMeta[] = [
  {
    "id": "first-alarm",
    "name": "First Alarm",
    "count": 17,
    "description": "Soft bedroom light, tangled bedding and quiet moments before breakfast",
    "product": "photodump"
  },
  {
    "id": "tea-break",
    "name": "Tea Break",
    "count": 10,
    "description": "Stretch outside, pour tea and pause by the water",
    "product": "photodump"
  },
  {
    "id": "sun-patches",
    "name": "Sun Patches",
    "count": 12,
    "description": "Catch small gestures in patches of angled daylight",
    "product": "photodump"
  },
  {
    "id": "nine-to-five",
    "name": "Nine to Five",
    "count": 11,
    "description": "Follow a tailored outfit from the commute to the meeting room",
    "product": "photodump"
  },
  {
    "id": "trick-of-scale",
    "name": "Trick of Scale",
    "count": 12,
    "description": "Change the size of familiar objects and pose beside a double",
    "product": "photodump"
  },
  {
    "id": "mirror-worlds",
    "name": "Mirror Worlds",
    "count": 10,
    "description": "Stage a second round of impossible reflections and shifts in gravity",
    "product": "photodump"
  },
  {
    "id": "two-lives",
    "name": "Two Lives",
    "count": 12,
    "description": "Play contrasting roles with different hair and clothes",
    "product": "photodump"
  },
  {
    "id": "off-duty",
    "name": "Off Duty",
    "count": 15,
    "description": "Mix mirror portraits with snapshots out with friends",
    "product": "photodump"
  },
  {
    "id": "tailored-day",
    "name": "Tailored Day",
    "count": 15,
    "description": "Show menswear in a mix of street portraits and formal poses",
    "product": "photodump"
  },
  {
    "id": "frost-walk",
    "name": "Frost Walk",
    "count": 9,
    "description": "Layer wool scarves against snowy streets and warm indoor lights",
    "product": "instadump"
  },
  {
    "id": "still-poise",
    "name": "Still Poise",
    "count": 14,
    "description": "Hold a relaxed stance as deep shadows frame the figure",
    "product": "instadump"
  },
  {
    "id": "face-study",
    "name": "Face Study",
    "count": 15,
    "description": "Find flattering angles with careful light along the jaw",
    "product": "instadump"
  },
  {
    "id": "flip-phone",
    "name": "Flip Phone",
    "count": 15,
    "description": "Pair bright flash with low-rise denim and glossy accessories",
    "product": "instadump"
  },
  {
    "id": "cover-test",
    "name": "Cover Test",
    "count": 15,
    "description": "Try poses and lighting for a print fashion spread",
    "product": "instadump"
  }
];

export const FASHION_TEMPLATES: FashionTemplateMeta[] = [
  {
    "id": "block-party",
    "name": "Block Party",
    "shots": 11,
    "description": "Place the outfit against broad slabs of saturated color"
  },
  {
    "id": "lagoon-sweep",
    "name": "Lagoon Sweep",
    "shots": 10,
    "description": "Move across a backdrop that shifts from deep blue to green"
  },
  {
    "id": "flash-crowd",
    "name": "Flash Crowd",
    "shots": 9,
    "description": "Catch a stride on the sidewalk with a burst of flash"
  },
  {
    "id": "bird-view",
    "name": "Bird View",
    "shots": 6,
    "description": "See the outfit from a series of high camera positions"
  },
  {
    "id": "sky-sweep",
    "name": "Sky Sweep",
    "shots": 10,
    "description": "Show garment seams against a pale blue backdrop"
  },
  {
    "id": "rouge-stage",
    "name": "Rouge Stage",
    "shots": 9,
    "description": "Match a red floor to the walls and light the garment from the side"
  }
];
