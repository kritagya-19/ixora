export type PigmentNote = {
  label: string;
  hex: string;
  finish: string;
};

export type Look = {
  key: string;
  number: string;
  name: string;
  botanicalName: string;
  origin: string;
  seasonNote: string;
  swatch: string;
  word: string;
  palette: [string, string, string];
  tintBg: string;
  headline: string;
  description: string;
  textureNote: string;
  macroImage: string;
  macroAlt: string;
  pigments: [PigmentNote, PigmentNote, PigmentNote];
};

export type LookImages = Record<
  "bare1200" | "bare2000" | "bloom1200" | "bloom2000" | "mask" | "matte",
  string
>;

export const PAPER = "#f6f4f1";
export const INK = "#17140f";
export const STONE = "#665f56";

export const DISPLAY_FONT = '"Hanken Grotesk", system-ui, sans-serif';
export const SERIF_FONT = '"Instrument Serif", Georgia, serif';

export const LOOKS: Look[] = [
  {
    key: "strelitzia",
    number: "01",
    name: "Strelitzia",
    botanicalName: "Strelitzia reginae",
    origin: "Eastern Cape · Sunlit Terracotta",
    seasonNote: "First pour · Warm midday pigment",
    swatch: "#f0603d",
    word: "#e8532c",
    palette: ["#e8532c", "#ec6467", "#ef8530"],
    tintBg: "#f5eee9",
    headline: "Solar coral steeped in crushed mineral warmth",
    description:
      "Pressed bird-of-paradise nectar blended into a satin cream cheek glaze and luminous tangerine lid veil. Designed to catch sharp midday glare like unglazed terracotta.",
    textureNote: "Satin balm · Buildable sheer-to-opaque edge",
    macroImage: "/src/assets/images/strelitzia_pigment_study_1797668754918.jpg",
    macroAlt:
      "Orange-coral Strelitzia petal beside a glossy vermilion-coral cream pigment smear and mineral dust on warm travertine stone",
    pigments: [
      { label: "Vermilion Petal", hex: "#e8532c", finish: "Cream Satin" },
      { label: "Coral Nectar", hex: "#ec6467", finish: "Soft Flush" },
      { label: "Tangerine Dust", hex: "#ef8530", finish: "Pressed Pearl" },
    ],
  },
  {
    key: "wildflower",
    number: "02",
    name: "Wildflower",
    botanicalName: "Calendula officinalis",
    origin: "Highland Meadow · Amber Pollen",
    seasonNote: "Second pour · Golden hour wash",
    swatch: "#e9a93a",
    word: "#d68c14",
    palette: ["#d68c14", "#c9581f", "#dca04a"],
    tintBg: "#f4f0e7",
    headline: "Pressed marigold oil lifted with raw honey ochre",
    description:
      "Translucent golden pigment suspended in botanical nectar oil for sunlit temples and brushed brows. Melts seamlessly into bare skin with zero powder cast.",
    textureNote: "Nectar oil · Luminous second-skin glaze",
    macroImage: "/src/assets/images/wildflower_pigment_study_1797668754968.jpg",
    macroAlt:
      "Pressed golden marigold petals and amber pollen beside glowing ochre botanical oil droplets and honey-bronze pigment on linen paper",
    pigments: [
      { label: "Marigold Ochre", hex: "#d68c14", finish: "Oil Sheen" },
      { label: "Burnt Saffron", hex: "#c9581f", finish: "Velvet Stain" },
      { label: "Pollen Honey", hex: "#dca04a", finish: "Dewy Highlight" },
    ],
  },
  {
    key: "hibiscus",
    number: "03",
    name: "Hibiscus",
    botanicalName: "Hibiscus rosa-sinensis",
    origin: "Monsoon Garden · Carmine Dew",
    seasonNote: "Third pour · Dusk petal stain",
    swatch: "#e2456f",
    word: "#dc3a66",
    palette: ["#dc3a66", "#de4447", "#e06c62"],
    tintBg: "#f4ebee",
    headline: "Velvety carmine stain softened by fresh blossom dew",
    description:
      "Deep berry-rose infusion engineered for stained lips and flushed apples of the cheek. Sets with a crisp botanical sheen that wears down to a natural watercolour tint.",
    textureNote: "Water-gel stain · Cushioned petal finish",
    macroImage: "/src/assets/images/hibiscus_pigment_study_1797668754683.jpg",
    macroAlt:
      "Deep carmine-rose hibiscus petals with fresh dew drops beside a glossy berry-rose tint smear on pale alabaster marble",
    pigments: [
      { label: "Carmine Rose", hex: "#dc3a66", finish: "Gloss Stain" },
      { label: "Scarlet Calyx", hex: "#de4447", finish: "Sheer Tint" },
      { label: "Crushed Blossom", hex: "#e06c62", finish: "Cloud Matte" },
    ],
  },
  {
    key: "rainforest",
    number: "04",
    name: "Rainforest",
    botanicalName: "Alocasia amazonica",
    origin: "Cloud Canopy · Wet Mineral Green",
    seasonNote: "Fourth pour · Cool shaded depth",
    swatch: "#2f7a4e",
    word: "#2c7a4c",
    palette: ["#2c7a4c", "#1f6b55", "#4a8a3c"],
    tintBg: "#edf2ee",
    headline: "Dew-cooled canopy pigment grounded in deep moss",
    description:
      "Translucent emerald gel liner paired with dark fern shimmer that shifts quietly between forest jade and wet limestone under shifting gallery light.",
    textureNote: "Botanical gel · Cool mirror-gloss veil",
    macroImage: "/src/assets/images/rainforest_pigment_study_1797668752951.jpg",
    macroAlt:
      "Dewy emerald tropical leaf beside a translucent rainforest green gel tint swatch and mineral water beads on honed limestone",
    pigments: [
      { label: "Canopy Emerald", hex: "#2c7a4c", finish: "Gel Lacquer" },
      { label: "Deep River Jade", hex: "#1f6b55", finish: "Soft Kohl" },
      { label: "Fern Leaf", hex: "#4a8a3c", finish: "Translucent Wash" },
    ],
  },
];

/* Every photo, mask and matte of the four looks, written out in full. */
export const IMAGES: Record<string, LookImages> = {
  strelitzia: {
    bare1200:
      "https://cdn.21st.dev/assets/mirror/82/822106c752ddbd11e4d7036dc0a220418ea664a6f1db88f1b5a0de9fb850cf97.webp",
    bare2000:
      "https://cdn.21st.dev/assets/mirror/51/5108e73b824f45b53f0427ed33ea1211d78d427efdb9145336453ea56a383b15.webp",
    bloom1200:
      "https://cdn.21st.dev/assets/mirror/ff/ffc8e6775829f07b25c85db54df38eaacbfd5edcc878689876ec28864c554e30.webp",
    bloom2000:
      "https://cdn.21st.dev/assets/mirror/16/1633885832c79bdad7cc53f241786d62aa65140b28ca3b27fe6925e026d3511c.webp",
    mask: "https://cdn.21st.dev/assets/mirror/2e/2e8b4e1c61b05edaf744aa98ac51189d4237d7d5ad6bee898ee806cabc08a8be.webp",
    matte:
      "https://cdn.21st.dev/assets/mirror/7a/7a2e6b388a158363b9e0f0d9b615219af1bb2905f0c83d586f40c9b4cc4f5c94.webp",
  },
  wildflower: {
    bare1200:
      "https://cdn.21st.dev/assets/mirror/4f/4f4301bcaeb57c769ff31d5a210996649a1309daa344a84e9efacb4f0cf96fba.webp",
    bare2000:
      "https://cdn.21st.dev/assets/mirror/86/860ce7de6be69d333685831438c587aeb444c8cff83735f7a678a788dd12140d.webp",
    bloom1200:
      "https://cdn.21st.dev/assets/mirror/66/66e18e61515decba26f7e181e9b8c5bbfc85d3f2ca118a400392cdecc3095df4.webp",
    bloom2000:
      "https://cdn.21st.dev/assets/mirror/26/26449a48b628bd17fa563662264dfb4a3686fb58f9abfc94682ac2d12f84e8d0.webp",
    mask: "https://cdn.21st.dev/assets/mirror/a1/a1f4565dbfe78a3d06044d4f6566d5dbc809e12b3820cba9d6fc7424d8e227ce.webp",
    matte:
      "https://cdn.21st.dev/assets/mirror/e3/e3f04d3d6d5448c991913005f9dac5c4a7c9d305d98c0f610bc15c486fb8eb4f.webp",
  },
  hibiscus: {
    bare1200:
      "https://cdn.21st.dev/assets/mirror/d2/d23bf3385b8f70c88ad08500772a26d7c5cd2e3103087a1f23185dce3591fdbf.webp",
    bare2000:
      "https://cdn.21st.dev/assets/mirror/b7/b7d77ca7280e9fc242f63d7b3c6b6bf8ffa839c9ad608e1cf1e7b400e480aa94.webp",
    bloom1200:
      "https://cdn.21st.dev/assets/mirror/c5/c5a2058c7bc0ad6ff45dc41b82769de6c3888ad22dfd274188ce251c53ed6920.webp",
    bloom2000:
      "https://cdn.21st.dev/assets/mirror/1c/1c3ca912a94393c344d939628d62e1da07dd02e234772045ade21d633e745fcd.webp",
    mask: "https://cdn.21st.dev/assets/mirror/04/0474eac4cdf1d291b0f1595ab309a961b319782dbef48510b4135ff0c8b36666.webp",
    matte:
      "https://cdn.21st.dev/assets/mirror/dc/dc44ee87cf89a20f749195b9549292d880fb8940b3ea2727e12a60147e1e6d95.webp",
  },
  rainforest: {
    bare1200:
      "https://cdn.21st.dev/assets/mirror/e8/e8df9fae1bf334c8c5bd7a40b2125bfe35340c5e38614d64273bcf52486349a0.webp",
    bare2000:
      "https://cdn.21st.dev/assets/mirror/1b/1bb58f1f0aed229f185e570a0562a8aa65a77be668176798babd48da43ca8f8a.webp",
    bloom1200:
      "https://cdn.21st.dev/assets/mirror/58/589612be8bd950d9d9f7fcf3fd9085fa883fab44da81d9d41daa3f98712027bd.webp",
    bloom2000:
      "https://cdn.21st.dev/assets/mirror/6e/6e742b0b857c8f314f486ca7115f33592aa99e289cb79d13a251ea6560105825.webp",
    mask: "https://cdn.21st.dev/assets/mirror/05/05cc19e14c0473ca47e26f7e006ba63d52ebaf42114f6592e2cf10ccbc7e2cb4.webp",
    matte:
      "https://cdn.21st.dev/assets/mirror/1d/1dc833daa08a75eb955c846a8376deb9b4c57a833bb66650754b05844f7d1cc9.webp",
  },
};

export const getLookPhoto = (
  key: string,
  kind: "bare" | "bloom",
  w: 1200 | 2000,
) => IMAGES[key][`${kind}${w}`];

export const EDITORIAL_IMAGES: Record<string, string> = {
  strelitzia: "/src/assets/images/iris_strelitzia_editorial_1797754757781.jpg",
  wildflower: "/src/assets/images/iris_wildflower_editorial_1797754757887.jpg",
  hibiscus: "/src/assets/images/iris_hibiscus_editorial_1797754757469.jpg",
  rainforest: "/src/assets/images/iris_rainforest_editorial_1797754758301.jpg",
};

