/** The paid model providers, in display order. Never use a default for a named key. */
export const CLOUD_PROVIDERS = ["fal", "replicate", "imagineart"] as const;
export type CloudProvider = (typeof CLOUD_PROVIDERS)[number];
export const isCloudProvider = (p: unknown): p is CloudProvider => CLOUD_PROVIDERS.some((id) => id === p);

export const FAL_KEYS_URL = "https://fal.ai/dashboard/keys";
/** Where to make a Replicate API token. */
export const REPLICATE_TOKENS_URL = "https://replicate.com/account/api-tokens";

export const CLOUD_KEY: Record<
  CloudProvider,
  { label: string; field: string; setting: "falKey" | "replicateToken" | "imagineartKey"; placeholder: string; keysUrl: string; getKey: string; blurb: string }
> = {
  fal: { label: "fal.ai", field: "fal.ai API key", setting: "falKey", placeholder: "key_id:key_secret", keysUrl: FAL_KEYS_URL, getKey: "Get a key", blurb: "One key runs almost every paid model." },
  replicate: { label: "Replicate", field: "Replicate API token", setting: "replicateToken", placeholder: "r8_…", keysUrl: REPLICATE_TOKENS_URL, getKey: "Get a token", blurb: "Hosts some of the same models." },
  imagineart: { label: "ImagineArt", field: "ImagineArt API key", setting: "imagineartKey", placeholder: "API key", keysUrl: "https://platform.imagine.art", getKey: "Get a key", blurb: "Make images and videos with ImagineArt." },
};

export const cloudLabel = (p: string) => isCloudProvider(p) ? CLOUD_KEY[p].label : p;

/** A remembered choice must never turn into a different key. */
export function displayKey(keys: readonly CloudProvider[], selected?: CloudProvider): CloudProvider | undefined {
  return selected ? keys.find((p) => p === selected) : CLOUD_PROVIDERS.find((p) => keys.includes(p));
}
