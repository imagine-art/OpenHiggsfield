import { sceneLimit, lineLimit, headlineLimit, type KindValue } from "./ads-values.ts"

type Inputs = Readonly<Record<string, unknown>>
type PromptInput = { name: string; kind: KindValue; maxLength: number }
type AppListing = { inputs: PromptInput[] }
export const productForm: AppListing = { inputs: [
  { name: "scene", kind: "product-shot", maxLength: sceneLimit },
  { name: "headline", kind: "ad", maxLength: headlineLimit },
  { name: "line", kind: "ad", maxLength: lineLimit },
] }
export type AdsKind = KindValue

const kindInput = "kind"
function textOf(value: unknown): string {
  return typeof value === "string" ? value : ""
}

export function kindOf(inputs: Inputs): AdsKind {
  return inputs[kindInput] === "ad" ? "ad" : "product-shot"
}

export function promptInputsOf(app: AppListing, kind: AdsKind): PromptInput[] {
  return app.inputs.filter((input) => input.kind === kind)
}

export function barTextOf(app: AppListing, inputs: Inputs): string {
  return promptInputsOf(app, kindOf(inputs))
    .map((input) => textOf(inputs[input.name]))
    .filter((text, index) => index === 0 || text !== "")
    .join("\n")
}

export function barTextInputs(
  app: AppListing,
  kind: AdsKind,
  text: string
): Record<string, string> {
  const [first, second] = promptInputsOf(app, kind)
  if (first === undefined) {
    return {}
  }
  if (second === undefined) {
    return { [first.name]: text }
  }
  const breakAt = text.indexOf("\n")
  return breakAt < 0
    ? { [first.name]: text, [second.name]: "" }
    : {
        [first.name]: text.slice(0, breakAt),
        [second.name]: text.slice(breakAt + 1),
      }
}

export function holdsBarText(
  app: AppListing,
  inputs: Inputs,
  kind: AdsKind,
  text: string
): boolean {
  return Object.entries(barTextInputs(app, kind, text)).every(
    ([name, value]) => (inputs[name] ?? "") === value
  )
}
