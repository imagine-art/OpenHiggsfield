"use client";

import { BRAND } from "@/lib/brand";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDown, ExternalLink, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConnectField, type PublicSetting } from "@/components/connect-field";
import { LLM_PROVIDERS, offersFree, type LlmProviderDef, type ProviderGroup } from "@/lib/catalog/llm-providers";
import { cn } from "@/lib/utils";

/** What GET /api/llm says about the hosted providers (no keys). */
interface HostedInfo {
  checked: string;
  smart: string;
  free: string;
  providers: { id: string; status: string; models: { model: string; name: string }[] }[];
}

const GROUPS: { id: ProviderGroup; title: string }[] = [
  { id: "labs", title: "Big labs" },
  { id: "china", title: "China" },
  { id: "hosts", title: "Hosts and routers" },
];

/** Anthropic has its own field above; the local servers have theirs below. */
const ROWS = LLM_PROVIDERS.filter((p) => p.adapter === "openai-chat" || p.adapter === "openai-responses");

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const longDay = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** "sk-or-…" from "OpenRouter keys start with sk-or-". */
const placeholderOf = (p: LlmProviderDef) => {
  const start = p.keyHint && /start with (\S+?)(?: \(|$)/.exec(p.keyHint.text)?.[1];
  return start ? `${start}…` : "Paste the key";
};

function ProviderRow({ p, info, get, set, expanded = false }: { expanded?: boolean; p: LlmProviderDef; info?: HostedInfo["providers"][number]; get: (n: string) => PublicSetting | undefined; set: (n: string) => (v: string) => void }) {
  const [open, setOpen] = useState(expanded);
  const keySet = !!(p.keySetting && get(p.keySetting)?.isSet);
  const status = info ? info.status : keySet && p.workspaceSetting ? "Needs the workspace id" : keySet ? "Key set" : "Not set";
  const tick = p.freePlan?.kind === "plan" && p.freePlan.setting ? p.freePlan.setting : null;
  const region = p.regionSetting && p.regions && p.regions.length > 1 ? p.regionSetting : null;
  const regionValue = region ? get(region)?.value || p.regions![0].id : null;
  const note = p.regions?.find((r) => r.id === regionValue)?.note;
  const tryIt = useMutation({
    mutationFn: async () =>
      (await (await fetch("/api/llm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "try", provider: p.id }) })).json()) as { ok: boolean; detail: string },
    onSuccess: (r) => (r.ok ? toast.success(r.detail) : toast.error(r.detail)),
  });
  const rowId = `llm-${p.id}${expanded ? "-selected" : ""}`;
  const bodyId = rowId + "-body";

  return (
    <li id={rowId} className="scroll-mt-28 md:scroll-mt-20">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={bodyId}
        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-accent"
      >
        <span className={cn("size-2 shrink-0 rounded-full", info ? (status === "Key rejected" ? "bg-warning" : "bg-success") : "bg-subtle-foreground")} />
        <span className="min-w-0 flex-1 truncate font-medium">{p.label}</span>
        {offersFree(p) && <span className="shrink-0 rounded-md bg-brand-faint px-1.5 py-0.5 text-[11px] text-brand-text">Free</span>}
        <span className="shrink-0 text-[12px] text-muted-foreground">{status}</span>
        <ChevronDown className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div id={bodyId} className="mt-1 mb-3 space-y-4 rounded-lg border p-3">
          {p.keySetting && (
            <ConnectField
              name={p.keySetting}
              setting={get(p.keySetting)}
              provider="llm"
              label={`${p.label} API key`}
              placeholder={placeholderOf(p)}
              hint={p.modelsPath || p.id === "openrouter" ? "Test checks the key with a free call (its model list)." : "Test sends one tiny message (a fraction of a cent)."}
            />
          )}
          {p.workspaceSetting && (
            <ConnectField
              name={p.workspaceSetting}
              setting={get(p.workspaceSetting)}
              provider="llm"
              label="Workspace id"
              placeholder="ws-…"
              hint={`From Model Studio's Workspace page: ${BRAND.name} builds the official address from it and the region.`}
            />
          )}
          {region && p.regions && (
            <div className="space-y-1.5">
              <Label htmlFor={`${rowId}-region`} className="text-[13px]">
                Region
              </Label>
              <Select value={regionValue ?? undefined} onValueChange={set(region)}>
                <SelectTrigger id={`${rowId}-region`} className="w-full sm:w-auto sm:min-w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {p.regions.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {note && <p className="text-[12px] text-muted-foreground">{note}</p>}
            </div>
          )}
          {!expanded && tick && p.freePlan && (
            <label className="flex items-start gap-2 text-[13px]">
              <input type="checkbox" className="mt-0.5" checked={get(tick)?.value === "1"} onChange={(e) => set(tick)(e.target.checked ? "1" : "0")} />
              <span>
                My key is on {p.short}&apos;s free plan
                <span className="block text-[12px] text-muted-foreground">
                  {p.freePlan.limits}.{p.freePlan.caveat ? ` ${p.freePlan.caveat}` : ""}
                  {p.freePlan.tooSmall ? ` ${p.freePlan.tooSmall}.` : " Free then offers its free models only."}
                </span>
              </span>
            </label>
          )}
          {!expanded && p.freeLimits && (
            <p className="text-[12px] text-muted-foreground">
              Free models: {p.freeLimits.text}.{p.freeLimits.caveat ? ` ${p.freeLimits.caveat}` : ""}
            </p>
          )}
          {!expanded && p.freePlan?.kind === "trial" && <p className="text-[12px] text-muted-foreground">Trial: {p.freePlan.limits}. A trial isn&apos;t counted as free.</p>}
          <div className="flex flex-wrap items-center gap-2">
            {p.keysUrl && (
              <Button asChild variant="outline" size="sm" className="h-8 text-[12px]">
                <a href={p.keysUrl} target="_blank" rel="noreferrer">
                  Get a key <ExternalLink />
                </a>
              </Button>
            )}
            {!expanded && <><Button variant="outline" size="sm" className="h-8 text-[12px]" disabled={!info || tryIt.isPending} onClick={() => tryIt.mutate()}>
              {tryIt.isPending && <Loader2 className="animate-spin" />} Try a reply
            </Button>
            <span className="text-[11px] text-muted-foreground">One tiny message, timed. On a paid model it costs a fraction of a cent.</span></>}
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * Settings → AI helper: the hosted providers Assist can plan with (src/lib/catalog/llm-providers.ts), one row
 * each, and the two choices Smart and Free make. Keys stay on the server: rows show "Key set", never a key.
 */
export function LlmProviderSettings({ get, set }: { get: (n: string) => PublicSetting | undefined; set: (n: string) => (v: string) => void }) {
  const llm = useQuery({
    queryKey: ["llm"],
    queryFn: async () => (await (await fetch("/api/llm")).json()) as { hosted?: HostedInfo },
    refetchInterval: 30_000,
  });
  const hosted = llm.data?.hosted;
  const plan = get("smartPlan")?.value || "auto";
  const options = [
    { value: "auto", label: "Automatic (the best connected model)" },
    ...(hosted?.providers ?? []).flatMap((g) => g.models.map((m) => ({ value: `${g.id}|${m.model}`, label: `${m.name} · ${LLM_PROVIDERS.find((p) => p.id === g.id)?.short ?? g.id}` }))),
  ];

  return (
    <div className="min-w-0 space-y-4 rounded-xl border p-4">
      <div className="space-y-1">
        <p className="text-[13px] font-medium">Providers for Assist</p>
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          Add a key and Assist can plan with that provider&apos;s models: Smart picks the best one you&apos;ve connected, Free uses the free ones, and Manual lists them all. Keys stay on this server.
        </p>
      </div>
      {GROUPS.map((g) => (
        <div key={g.id} className="space-y-1">
          <p className="px-2 text-[12px] font-medium text-muted-foreground">{g.title}</p>
          <ul className="space-y-0.5">
            {ROWS.filter((p) => p.group === g.id).map((p) => (
              <ProviderRow key={p.id} p={p} info={hosted?.providers.find((x) => x.id === p.id)} get={get} set={set} />
            ))}
          </ul>
        </div>
      ))}
      <div className="space-y-4 border-t pt-4">
        <div className="space-y-1.5">
          <Label htmlFor="setting-smart-plan" className="text-[13px]">
            Smart plans with
          </Label>
          <Select value={options.some((o) => o.value === plan) ? plan : "auto"} onValueChange={set("smartPlan")}>
            {/* On a phone a long choice takes a second line, so it shows whole. */}
            <SelectTrigger id="setting-smart-plan" className="w-full max-sm:min-h-8 max-sm:py-1 max-sm:text-left max-sm:whitespace-normal max-sm:data-[size=default]:h-auto sm:w-auto sm:min-w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hosted && <p className="text-[12px] text-muted-foreground">{hosted.smart}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="setting-free-order" className="text-[13px]">
            Free uses
          </Label>
          <Select value={get("freeOrder")?.value === "local" ? "local" : "best"} onValueChange={set("freeOrder")}>
            <SelectTrigger id="setting-free-order" className="w-full sm:w-auto sm:min-w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="best">The best free model</SelectItem>
              <SelectItem value="local">My local model first</SelectItem>
            </SelectContent>
          </Select>
          {hosted && <p className="text-[12px] text-muted-foreground">{hosted.free}</p>}
        </div>
        {hosted && <p className="text-[11px] text-muted-foreground">Model list checked {longDay(hosted.checked)}, from each provider&apos;s own pages.</p>}
      </div>
    </div>
  );
}


export function TextProviderPicker({ get, set, save, openOnly, free }: {
  get: (name: string) => PublicSetting | undefined;
  set: (name: string) => (value: string) => void;
  save: (values: Record<string, string>) => void;
  openOnly: boolean;
  free?: string;
}) {
  const mode = (get("enhanceProvider")?.value || "auto").replace(/^ollama$/, "local");
  const [service, model] = (get("helperModel")?.value || "").split("|");
  const selected = mode === "hosted" ? service : mode;
  const provider = ROWS.find(p => p.id === selected);
  const choose = (id: string) => {
    const p = ROWS.find(row => row.id === id);
    if (!p) return set("enhanceProvider")(id);
    const available = p.models.filter(m => !m.manualOnly && !m.router && (!m.expires || m.expires >= new Date().toISOString().slice(0, 10)));
    const first = available.find(m => m.speed === "fast" && m.vision) ?? available.find(m => m.speed === "fast") ?? available[0];
    if (!first) return toast.error("No current text model is available from that provider.");
    save({ enhanceProvider: "hosted", helperModel: id + "|" + first.id });
  };
  const control = "mt-1 block h-10 w-full rounded-lg border bg-background px-3 text-sm";
  return <div className="min-w-0 space-y-4">
    <label className="block text-sm font-medium">Text provider
      <select id="setting-enhancer" className={control} value={selected} onChange={event => choose(event.target.value)}>
        <option value="auto">Automatic</option>
        <option value="local">Local model</option>
        {(free || mode === "free") && <option value="free">{free ?? "Workers"} (free)</option>}
        <option value="none">Offline rewriter</option>
        <option value="anthropic">Anthropic · Claude</option>
        {ROWS.map(p => <option key={p.id} value={p.id} disabled={openOnly}>{p.label}</option>)}
      </select>
    </label>
    {mode === "auto" && <p className="text-sm text-muted-foreground">Automatic uses {openOnly ? "a local model" : "Claude when connected, then a local model"} or the offline rewriter.</p>}
    {mode === "none" && <p className="text-sm text-muted-foreground">Writing and translation steps are off.</p>}
    {mode === "anthropic" && <ConnectField name="anthropicKey" setting={get("anthropicKey")} provider="llm" label="Anthropic API key" placeholder="sk-ant-…" />}
    {provider && <>
      <label className="block text-sm font-medium">Text model
        <select value={model} className={control} disabled={openOnly} onChange={event => set("helperModel")(provider.id + "|" + event.target.value)}>
          {provider.models.map(m => <option key={m.id} value={m.id} disabled={!!m.expires && m.expires < new Date().toISOString().slice(0,10)}>{m.name}{m.vision ? " · vision" : ""}</option>)}
        </select>
      </label>
      <p className="text-xs text-muted-foreground">{openOnly ? "Only local text tools can run in this engine mode." : "Text and supported reference images go to this provider. API charges may apply."}</p>
      <ul><ProviderRow key={provider.id} p={provider} get={get} set={set} expanded /></ul>
    </>}
  </div>;
}
