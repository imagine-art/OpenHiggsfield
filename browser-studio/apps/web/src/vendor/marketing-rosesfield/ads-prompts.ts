import type { KindValue, StyleValue } from "./ads-values.ts"

export const stylePhrases: Readonly<Record<StyleValue, string>> = {
  studio: "Use soft, broad light with a small highlight along the edge.",
  lifestyle: "Catch an everyday moment in a room lit by a nearby window.",
  outdoor: "Make it feel like open air in bright daylight with a long shadow.",
  "flat-lay":
    "Look straight down at a neatly arranged surface.",
  minimal: "Limit the palette to two colours and leave room around the subject.",
  bold: "Use vivid colours and a strong separation between light and dark.",
}

export const kindLeads: Readonly<Record<KindValue, string>> = {
  "product-shot": "Create a retail photograph from the supplied product image. ",
  ad: "Design an advertising still featuring the supplied product. ",
}

export const wordsLeads: Readonly<Record<KindValue, string>> = {
  "product-shot": " ",
  ad: ' Use just this headline: "',
}

export const lineLeads: Readonly<Record<KindValue, string>> = {
  "product-shot": "",
  ad: '", followed by this smaller line: "',
}

export const wordsEnd = '". '

export const quoteCleanups: Readonly<Record<KindValue, string>> = {
  "product-shot": '(?<=\\.)\\s*"\\.|"(?=\\.)',
  ad: "(?!)",
}

export const keepRule =
  "Match the original silhouette, label and colours."

export const personRule =
  " The person in the final reference holds the item."

export const linkPattern = "https?://\\S+"

export const lineBreakPattern = "\\s*\\n\\s*"
