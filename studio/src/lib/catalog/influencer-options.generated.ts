// Maintained locally.

/** Human tiers: Average (normal), Bold (freak), Extreme (total). */
export type HumanTier = "normal" | "freak" | "total";
export type CreatureType = "insects" | "frogs" | "cats" | "dogs" | "capybaras" | "birds";
export type InfluencerTier = HumanTier | CreatureType;

export interface InfluencerOption {
  id: string;
  label: string;
  /** The tiers that show it (human tiers or creature types; creature types also get every option of their categories but Centaur). */
  visibleIn?: InfluencerTier[];
  /** Colour categories: the tile's swatch. */
  swatch?: string;
  /** Features: one option per slot (marks, cheeks, eyes, lips, brows, nose, ears, teeth, chin, forehead). */
  slot?: string;
}

export interface InfluencerCategory {
  id: string;
  label: string;
  kind: "media" | "text" | "color";
  /** How many options can be picked (Features: one per slot, up to this many). */
  max: number;
  options: InfluencerOption[];
}

export interface CreatureDef {
  id: CreatureType;
  label: string;
  species: { id: string; label: string }[];
}

export const INFLUENCER_CATEGORIES: InfluencerCategory[] = [
  {
    "id": "tier",
    "label": "Character type",
    "kind": "media",
    "max": 1,
    "options": [
      {
        "id": "normal",
        "label": "Average"
      },
      {
        "id": "freak",
        "label": "Bold"
      },
      {
        "id": "total",
        "label": "Extreme"
      },
      {
        "id": "insects",
        "label": "Insect"
      },
      {
        "id": "frogs",
        "label": "Frog"
      },
      {
        "id": "cats",
        "label": "Cat"
      },
      {
        "id": "dogs",
        "label": "Dog"
      },
      {
        "id": "capybaras",
        "label": "Rodent"
      },
      {
        "id": "birds",
        "label": "Bird"
      }
    ]
  },
  {
    "id": "gender",
    "label": "Gender",
    "kind": "media",
    "max": 1,
    "options": [
      {
        "id": "male",
        "label": "Male",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "female",
        "label": "Female",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "other",
        "label": "Other",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      }
    ]
  },
  {
    "id": "ethnicity_origin_base",
    "label": "Ethnicity",
    "kind": "media",
    "max": 1,
    "options": [
      {
        "id": "african",
        "label": "African",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "east_asian",
        "label": "Asian",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "european",
        "label": "European",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "indian",
        "label": "Indian",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "middle_eastern",
        "label": "Middle Eastern",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "latin_american",
        "label": "Mixed",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      }
    ]
  },
  {
    "id": "age",
    "label": "Age",
    "kind": "text",
    "max": 1,
    "options": [
      {
        "id": "adult",
        "label": "Adult",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "mature",
        "label": "Mature",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "senior",
        "label": "Senior",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      }
    ]
  },
  {
    "id": "skin_tone",
    "label": "Skin color",
    "kind": "color",
    "max": 1,
    "options": [
      {
        "id": "st_porcelain",
        "label": "Porcelain",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#ede5db"
      },
      {
        "id": "st_fair",
        "label": "Fair",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#e4ccbb"
      },
      {
        "id": "st_light",
        "label": "Light",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#d6b7a0"
      },
      {
        "id": "st_olive",
        "label": "Olive",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#b29a74"
      },
      {
        "id": "st_tan",
        "label": "Tan",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#b8916d"
      },
      {
        "id": "st_brown",
        "label": "Brown",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#7c543b"
      },
      {
        "id": "st_deep",
        "label": "Deep brown",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#503927"
      },
      {
        "id": "st_ebony",
        "label": "Ebony",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#292421"
      }
    ]
  },
  {
    "id": "height",
    "label": "Height",
    "kind": "media",
    "max": 1,
    "options": [
      {
        "id": "h_short",
        "label": "Short",
        "visibleIn": [
          "insects",
          "frogs",
          "cats",
          "dogs",
          "capybaras",
          "birds"
        ]
      },
      {
        "id": "h_average",
        "label": "Average",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "h_tall",
        "label": "Tall",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "h_very_tall",
        "label": "Very tall",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      }
    ]
  },
  {
    "id": "body_type",
    "label": "Build",
    "kind": "media",
    "max": 1,
    "options": [
      {
        "id": "body_slim",
        "label": "Slim",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "body_athletic",
        "label": "Athletic",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "body_muscular",
        "label": "Muscular",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "body_curvy",
        "label": "Curvy",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "body_heavy",
        "label": "Heavy",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "body_ultra",
        "label": "Ultra Muscular",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "pr_centaur",
        "label": "Centaur",
        "visibleIn": [
          "total"
        ]
      }
    ]
  },
  {
    "id": "proportions",
    "label": "Proportions",
    "kind": "media",
    "max": 2,
    "options": [
      {
        "id": "pr_longlimbs",
        "label": "Long limbs",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "pr_shortlegs",
        "label": "Short legs",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "pr_shoulders",
        "label": "Broad shoulders",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "pr_waist",
        "label": "Tiny waist",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "pr_egg",
        "label": "Oval torso",
        "visibleIn": [
          "freak",
          "total"
        ]
      }
    ]
  },
  {
    "id": "freak_head",
    "label": "Head shape",
    "kind": "media",
    "max": 1,
    "options": [
      {
        "id": "head_oval",
        "label": "Standard",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "head_long",
        "label": "Long",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "head_tiny",
        "label": "Tiny",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "head_forehead",
        "label": "High forehead",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "head_ancient",
        "label": "Caveman",
        "visibleIn": [
          "total"
        ]
      },
      {
        "id": "head_herojaw",
        "label": "Square jaw",
        "visibleIn": [
          "total"
        ]
      },
      {
        "id": "head_megachin",
        "label": "Oversized chin",
        "visibleIn": [
          "total"
        ]
      },
      {
        "id": "head_round",
        "label": "Round",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "head_square",
        "label": "Square",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "head_heart",
        "label": "Heart",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      }
    ]
  },
  {
    "id": "freak_neck",
    "label": "Neck",
    "kind": "media",
    "max": 1,
    "options": [
      {
        "id": "neck_normal",
        "label": "Standard",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "neck_column",
        "label": "Column",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "neck_long",
        "label": "Long",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "neck_short",
        "label": "Short",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      }
    ]
  },
  {
    "id": "eye_shape",
    "label": "Eye shape",
    "kind": "media",
    "max": 1,
    "options": [
      {
        "id": "es_almond",
        "label": "Almond",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "es_round",
        "label": "Round",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "es_monolid",
        "label": "Monolid",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "es_close",
        "label": "Close-set",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "es_wide",
        "label": "Wide-set",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "es_uneven",
        "label": "Uneven",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "es_large",
        "label": "Large",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "es_huge",
        "label": "Huge",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "es_hooded",
        "label": "Hooded",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "es_upturned",
        "label": "Upturned",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "es_downturned",
        "label": "Downturned",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      }
    ]
  },
  {
    "id": "eye_color",
    "label": "Eye color",
    "kind": "color",
    "max": 1,
    "options": [
      {
        "id": "eye_black",
        "label": "Black",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#15191b"
      },
      {
        "id": "eye_brown",
        "label": "Brown",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#634632"
      },
      {
        "id": "eye_hazel",
        "label": "Hazel",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#84784c"
      },
      {
        "id": "eye_green",
        "label": "Green",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#60855a"
      },
      {
        "id": "eye_blue",
        "label": "Blue",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#4d85a7"
      },
      {
        "id": "eye_ice_blue",
        "label": "Ice blue",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#a1cedc"
      },
      {
        "id": "eye_amber",
        "label": "Amber",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#b98f4b"
      },
      {
        "id": "eye_grey",
        "label": "Grey",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#8f9ea3"
      }
    ]
  },
  {
    "id": "freak_face",
    "label": "Features",
    "kind": "media",
    "max": 4,
    "options": [
      {
        "id": "fn_freckles",
        "label": "Freckles",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "slot": "marks"
      },
      {
        "id": "fn_dimples",
        "label": "Dimples",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "slot": "cheeks"
      },
      {
        "id": "fn_eyebags",
        "label": "Heavy eye bags",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "slot": "eyes"
      },
      {
        "id": "ff_marks_12",
        "label": "Blush",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "marks"
      },
      {
        "id": "fn_cheekbones",
        "label": "High cheekbones",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "slot": "cheeks"
      },
      {
        "id": "fn_fulllips",
        "label": "Full lips",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "slot": "lips"
      },
      {
        "id": "fn_thickbrows",
        "label": "Thick brows",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "slot": "brows"
      },
      {
        "id": "fn_mole",
        "label": "Beauty mark",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "slot": "marks"
      },
      {
        "id": "ff_nose_0",
        "label": "Rounded nose",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "nose"
      },
      {
        "id": "ff_nose_1",
        "label": "Button nose",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "nose"
      },
      {
        "id": "ff_nose_2",
        "label": "Pointy nose",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "nose"
      },
      {
        "id": "fn_tinynose",
        "label": "Tiny nose",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "slot": "nose"
      },
      {
        "id": "ff_lips_3",
        "label": "Pouty lips",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "lips"
      },
      {
        "id": "ff_lips_4",
        "label": "Small puckered lips",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "lips"
      },
      {
        "id": "fn_widemouth",
        "label": "Wide mouth",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "slot": "lips"
      },
      {
        "id": "ff_brows_5",
        "label": "Unibrow",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "brows"
      },
      {
        "id": "ff_brows_6",
        "label": "Thin high brows",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "brows"
      },
      {
        "id": "ff_brows_7",
        "label": "Bushy eyebrows",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "brows"
      },
      {
        "id": "ff_ears_8",
        "label": "Prominent ears",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "ears"
      },
      {
        "id": "ff_ears_9",
        "label": "Uneven ears",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "ears"
      },
      {
        "id": "ff_teeth_10",
        "label": "Gap teeth",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "teeth"
      },
      {
        "id": "ff_teeth_11",
        "label": "Buck teeth",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "teeth"
      },
      {
        "id": "fn_pointychin",
        "label": "Pointy chin",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "slot": "chin"
      },
      {
        "id": "ff_chin_13",
        "label": "Weak chin",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "chin"
      },
      {
        "id": "ff_forehead_14",
        "label": "Big forehead",
        "visibleIn": [
          "freak",
          "total"
        ],
        "slot": "forehead"
      }
    ]
  },
  {
    "id": "facial_hair",
    "label": "Facial hair",
    "kind": "media",
    "max": 1,
    "options": [
      {
        "id": "fh_none",
        "label": "Clean",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "fh_stubble",
        "label": "Stubble",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "fh_beard",
        "label": "Full beard",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "fh_goatee",
        "label": "Goatee",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "fh_moustache",
        "label": "Moustache",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "fh_pencil",
        "label": "Pencil",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "fh_pushbroom",
        "label": "Push-broom",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "fh_braid",
        "label": "Braided",
        "visibleIn": [
          "freak",
          "total"
        ]
      }
    ]
  },
  {
    "id": "hair",
    "label": "Hairstyle",
    "kind": "media",
    "max": 1,
    "options": [
      {
        "id": "hs_lampshade",
        "label": "Bob",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hair_bald",
        "label": "Bald",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "hair_buzz",
        "label": "Buzz cut",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "hair_bowl",
        "label": "Bowl cut",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "hair_mullet",
        "label": "Mullet",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "hair_braids",
        "label": "Braids",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "hair_pigtails",
        "label": "Pigtails",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "hair_afro",
        "label": "Afro",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "hair_punk",
        "label": "Mohawk",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_pompadour",
        "label": "Volume waves",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_beehive",
        "label": "Beehive",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_dome",
        "label": "Perm",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hair_long",
        "label": "Long hair",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "hair_short",
        "label": "Short hair",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_horns",
        "label": "Twin peaks",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_softserve",
        "label": "Spiral updo",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_sphere",
        "label": "Round curls",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_mouse",
        "label": "Twin buns",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_wings",
        "label": "Swept out",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_hedgehog",
        "label": "Short spikes",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_tufts",
        "label": "Side tufts",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_stairs",
        "label": "Stepped layers",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_shelf",
        "label": "Blunt bob",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_corkscrews",
        "label": "Corkscrews",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_sidecoil",
        "label": "Single roll",
        "visibleIn": [
          "freak",
          "total"
        ]
      },
      {
        "id": "hs_mushroom",
        "label": "Mushroom",
        "visibleIn": [
          "freak",
          "total"
        ]
      }
    ]
  },
  {
    "id": "hair_colour",
    "label": "Hair Color",
    "kind": "color",
    "max": 1,
    "options": [
      {
        "id": "hc_black",
        "label": "Jet black",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#11181b"
      },
      {
        "id": "hc_darkbrown",
        "label": "Dark brown",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#352b25"
      },
      {
        "id": "hc_chestnut",
        "label": "Chestnut",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#754d39"
      },
      {
        "id": "hc_ginger",
        "label": "Ginger",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#b16437"
      },
      {
        "id": "hc_red",
        "label": "Red",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#b0393c"
      },
      {
        "id": "hc_blonde",
        "label": "Blonde",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#d5ba7a"
      },
      {
        "id": "hc_platinum",
        "label": "Platinum",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#e0dcc2"
      },
      {
        "id": "hc_grey",
        "label": "Grey",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#888f92"
      },
      {
        "id": "hc_white",
        "label": "White",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#eaece3"
      },
      {
        "id": "hc_pink",
        "label": "Pastel pink",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#d99dbd"
      },
      {
        "id": "hc_lilac",
        "label": "Lilac",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#aca3d4"
      },
      {
        "id": "hc_blue",
        "label": "Blue",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#3c83c1"
      },
      {
        "id": "hc_green",
        "label": "Green",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ],
        "swatch": "#508366"
      }
    ]
  },
  {
    "id": "distinctive",
    "label": "Identifying details",
    "kind": "media",
    "max": 2,
    "options": [
      {
        "id": "df_hetero",
        "label": "Odd eyes",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "df_facetattoo",
        "label": "Face tattoo",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "df_septum",
        "label": "Piercing",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "df_ears",
        "label": "Ear piercing",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "df_slits",
        "label": "Brow slits",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "df_bleached",
        "label": "Bleached",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "df_nobrows",
        "label": "No brows",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "df_grill",
        "label": "Gold grill",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "df_braces",
        "label": "Braces",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "df_scar",
        "label": "Brow scar",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "df_gems",
        "label": "Face gems",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "df_elf",
        "label": "Elf ears",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "df_lashes",
        "label": "Big lashes",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "df_bandage",
        "label": "Nose tape",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      }
    ]
  },
  {
    "id": "aesthetic",
    "label": "Style",
    "kind": "media",
    "max": 1,
    "options": [
      {
        "id": "retro",
        "label": "Retro",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "sporty",
        "label": "Sporty",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "y2k",
        "label": "Y2K",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "theatrical",
        "label": "Theatre",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "goth",
        "label": "Goth",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "suits",
        "label": "Suits",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "streetstyle",
        "label": "Streetstyle",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "casual",
        "label": "Casual",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      }
    ]
  },
  {
    "id": "accessory",
    "label": "Accessories",
    "kind": "media",
    "max": 3,
    "options": [
      {
        "id": "acc_none",
        "label": "None",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "acc_glasses",
        "label": "Glasses",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "acc_headphones",
        "label": "Headphones",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "acc_jewelry",
        "label": "Jewelry",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "acc_hat",
        "label": "Hat",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      },
      {
        "id": "acc_bag",
        "label": "Bag",
        "visibleIn": [
          "normal",
          "freak",
          "total"
        ]
      }
    ]
  }
];

export const CREATURE_TYPES: CreatureDef[] = [
  {
    "id": "insects",
    "label": "Insect",
    "species": [
      {
        "id": "ant",
        "label": "Ant"
      },
      {
        "id": "mantis",
        "label": "Mantis"
      },
      {
        "id": "grasshopper",
        "label": "Grasshopper"
      },
      {
        "id": "honeybee",
        "label": "Honeybee"
      },
      {
        "id": "bumblebee",
        "label": "Bumblebee"
      },
      {
        "id": "butterfly",
        "label": "Butterfly"
      },
      {
        "id": "moth",
        "label": "Moth"
      },
      {
        "id": "dragonfly",
        "label": "Dragonfly"
      },
      {
        "id": "ladybird",
        "label": "Ladybird"
      },
      {
        "id": "fluffy_tarantula",
        "label": "Fluffy tarantula"
      }
    ]
  },
  {
    "id": "frogs",
    "label": "Frog",
    "species": [
      {
        "id": "tree_frog",
        "label": "Tree frog"
      },
      {
        "id": "bullfrog",
        "label": "Bullfrog"
      },
      {
        "id": "horned_frog",
        "label": "Horned frog"
      },
      {
        "id": "tomato_frog",
        "label": "Tomato frog"
      },
      {
        "id": "rain_frog",
        "label": "Rain frog"
      }
    ]
  },
  {
    "id": "cats",
    "label": "Cat",
    "species": [
      {
        "id": "sphynx",
        "label": "Sphynx"
      },
      {
        "id": "maine_coon",
        "label": "Maine Coon"
      },
      {
        "id": "british_shorthair",
        "label": "British Shorthair"
      },
      {
        "id": "siamese",
        "label": "Siamese"
      },
      {
        "id": "persian",
        "label": "Persian"
      }
    ]
  },
  {
    "id": "dogs",
    "label": "Dog",
    "species": [
      {
        "id": "pug",
        "label": "Pug"
      },
      {
        "id": "borzoi",
        "label": "Borzoi"
      },
      {
        "id": "dachshund",
        "label": "Dachshund"
      },
      {
        "id": "poodle",
        "label": "Poodle"
      },
      {
        "id": "corgi",
        "label": "Corgi"
      }
    ]
  },
  {
    "id": "capybaras",
    "label": "Rodent",
    "species": [
      {
        "id": "cylindrical",
        "label": "Cylindrical"
      },
      {
        "id": "barrel",
        "label": "Barrel"
      },
      {
        "id": "slender",
        "label": "Slender"
      },
      {
        "id": "pear",
        "label": "Pear"
      },
      {
        "id": "broad_shoulders",
        "label": "Broad shoulders"
      }
    ]
  },
  {
    "id": "birds",
    "label": "Bird",
    "species": [
      {
        "id": "goose",
        "label": "Goose"
      },
      {
        "id": "duck",
        "label": "Duck"
      },
      {
        "id": "platypus",
        "label": "Platypus"
      },
      {
        "id": "puffin",
        "label": "Puffin"
      },
      {
        "id": "pigeon",
        "label": "Pigeon"
      }
    ]
  }
];

/** The categories a creature type shows (plus its species and body colour). */
export const CREATURE_CATEGORIES: string[] = [
  "gender",
  "body_type",
  "height",
  "proportions",
  "facial_hair",
  "distinctive",
  "accessory",
  "hair",
  "hair_colour",
  "aesthetic"
];

/** The builder lists these first, then the rest in the parity research's order. */
export const DISPLAY_ORDER_FIRST: string[] = [
  "gender",
  "body_type",
  "hair",
  "hair_colour",
  "aesthetic"
];

/** Shuffle probabilities and choices preserved by a reference photo. */
export const SHUFFLE_RESEARCH = {
  "keepsWithReference": {
    "normal": [
      "gender",
      "ethnicity_origin_base",
      "skin_tone",
      "age",
      "eye_color"
    ],
    "other": [
      "gender",
      "ethnicity_origin_base",
      "age"
    ]
  },
  "weights": {
    "gender": {
      "male": 0.5,
      "female": 0.5
    },
    "aesthetic": {
      "suits": 0.125,
      "retro": 0.125
    },
    "hair": {
      "hs_lampshade": 0.1
    }
  }
} as const;

/** Explain incompatible choices. */
export const CONFLICT_MESSAGES = {
  "heavyTall": "For a heavy build, set height to Average or shorter.",
  "buildLegs": "Choose standard limb proportions for this build or switch modes."
} as const;

/** Option ids Fuobe no longer shows, per category: the option a saved pick or link that carries one becomes. */
export const RETIRED_OPTIONS: Record<string, Record<string, string>> = {
  "gender": {
    "trans_man": "male",
    "trans_woman": "female",
    "non_binary": "other"
  }
};
