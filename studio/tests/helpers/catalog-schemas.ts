import { inputSchema, SCHEMA_INDEX, schemaFile } from "./provider-schemas";
import fs from "node:fs";

interface Field {
  anyOf?: Field[];
  type?: string;
  description?: string;
  enum?: string[];
  minimum?: number;
  maximum?: number;
  maxItems?: number;
  minItems?: number;
  maxLength?: number;
  items?: Input;
}

interface Input {
  properties: Record<string, Field>;
  required?: string[];
}

// Normalize the provider snapshots already used for route conformance tests.
export const schemas = (["fal", "replicate"] as const).flatMap((provider) => {
  const source = fs.readFileSync(`tests/fixtures/provider-schemas/${provider}/live-routes.json`, "utf8");
  const { endpoints } = JSON.parse(source) as { endpoints: Record<string, { input: Input; source: string; fetched: string }> };
  for (const endpoint of SCHEMA_INDEX[provider]) {
    if (endpoints[endpoint]) continue;
    const input = inputSchema(provider, endpoint) as Input;
    endpoints[endpoint] = { input, source: schemaFile(provider, endpoint), fetched: "" };
  }
  return Object.entries(endpoints).map(([endpoint, { input, source, fetched }]) => ({
    provider,
    endpoint,
    source,
    fetched,
    verified: !!source && !!Object.keys(input.properties).length,
    inputs: Object.fromEntries(Object.entries(input.properties).map(([key, raw]) => {
      const field = { ...raw, ...raw.anyOf?.find((option) => option.type !== "null") };
      return [key, {
        ...field,
        required: input.required?.includes(key) ?? false,
        values: field.enum,
        desc: field.description,
        itemSchema: field.items?.properties,
        itemRequired: field.items?.required,
      }];
    })),
  }));
});
