"use client";

import { Pop } from "@openhiggsfield/ui";
import { RectangleHorizontal, RectangleVertical, Square, Check, Wand2, SlidersHorizontal } from "lucide-react";

function classifyRatio(val: string): "square" | "portrait" | "landscape" {
    // "w:h" format
    const colonParts = val.split(":").map(Number);
    if (colonParts.length === 2 && colonParts.every(Number.isFinite)) {
        const [w = 0, h = 0] = colonParts;
        if (w === h) return "square";
        return h > w ? "portrait" : "landscape";
    }
    // Named format: extract last two numbers (e.g. widescreen_16_9)
    const m = val.match(/_(\d+)_(\d+)$/);
    if (m) {
        const w = Number(m[1]), h = Number(m[2]);
        if (w === h) return "square";
        return h > w ? "portrait" : "landscape";
    }
    if (val.includes("square")) return "square";
    if (val.includes("portrait") || val.includes("vertical") || val.includes("story")) return "portrait";
    return "landscape";
}

function prettifyRatio(val: string): string {
    if (val.includes(":")) return val;
    const m = val.match(/_(\d+)_(\d+)$/);
    if (m) return `${m[1]}:${m[2]}`;
    return val.replace(/_/g, " ");
}

function AspectRatioIcon({ ratio }: { ratio: string }) {
    if (ratio === "custom") return <SlidersHorizontal className="w-4 h-4" />;
    if (!ratio || ratio === "auto") return <Wand2 className="w-4 h-4" />;
    const c = classifyRatio(ratio);
    if (c === "square") return <Square className="w-4 h-4" />;
    if (c === "portrait") return <RectangleVertical className="w-4 h-4" />;
    return <RectangleHorizontal className="w-4 h-4" />;
}

interface CustomFields {
    widthId: string;
    heightId: string;
    widthLabel: string;
    heightLabel: string;
    defaultWidth: number;
    defaultHeight: number;
}

interface AspectRatioPillProps {
    labels: Record<"auto" | "aspectRatio" | "custom" | "portrait" | "landscape", string>;
    ratios: [string, string][];
    value: string;
    onChange: (ratio: string) => void;
    customFields?: CustomFields | null;
    fieldValues?: Record<string, unknown>;
    onFieldChange?: (id: string, val: unknown) => void;
}

export function AspectRatioPill({ ratios, value, onChange, labels, customFields, fieldValues, onFieldChange }: AspectRatioPillProps) {
    const t = (key: keyof typeof labels) => labels[key];
    const auto = ratios.find(([val]) => !val || val === "auto");
    function ratioLabel(val: string, label = val) {
        if (!val || val === "auto") return t("auto");
        if (val === "custom") return t("custom");
        if (/^\d+(?:\.\d+)?:\d+(?:\.\d+)?$/.test(val)) return val;
        return prettifyRatio(label);
    }
    const displayValue = ratioLabel(value);
    const widthLabel = customFields?.widthLabel;
    const heightLabel = customFields?.heightLabel;

    const portrait = ratios.filter(([val]) => classifyRatio(val) === "portrait");
    const square = ratios.filter(([val]) => classifyRatio(val) === "square");
    const landscape = ratios.filter(([val]) => val !== auto?.[0] && classifyRatio(val) === "landscape");

    function renderRatioButton(val: string, label: string, close: () => void) {
        const selected = value === val;
        return (
            <button
                type="button"
                aria-pressed={selected}
                onClick={() => { onChange(val); close(); }}
                className="flex items-center gap-2 rounded-[10px] min-h-10 px-2 py-2 text-xs transition-colors cursor-pointer w-full"
                style={{
                    background: selected ? "color-mix(in srgb, var(--accent) 12%, transparent)" : "transparent",
                    color: selected ? "var(--accent)" : "var(--text)",
                    fontWeight: selected ? 700 : 500,
                }}
                onMouseEnter={(e) => { if (!selected) e.currentTarget.style.background = "var(--soft-2)"; }}
                onMouseLeave={(e) => { if (!selected) e.currentTarget.style.background = "transparent"; }}
            >
                <AspectRatioIcon ratio={val} />
                <span className="flex-1 text-left">{label}</span>
                {selected && <Check className="h-3 w-3 shrink-0" style={{ color: "var(--accent)" }} />}
            </button>
        );
    }

    function renderTopButton(val: string, label: string, Icon: React.ElementType, close?: () => void) {
        const selected = value === val;
        return (
            <button
                type="button"
                aria-pressed={selected}
                onClick={() => { onChange(val); close?.(); }}
                className="flex items-center gap-2 w-full rounded-[10px] min-h-10 px-2 py-2 text-xs transition-colors cursor-pointer"
                style={{
                    background: selected ? "color-mix(in srgb, var(--accent) 12%, transparent)" : "transparent",
                    color: selected ? "var(--accent)" : "var(--text)",
                    fontWeight: selected ? 700 : 500,
                }}
                onMouseEnter={(e) => { if (!selected) e.currentTarget.style.background = "var(--soft-2)"; }}
                onMouseLeave={(e) => { if (!selected) e.currentTarget.style.background = "transparent"; }}
            >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1 text-left">{label}</span>
                {selected && <Check className="h-3 w-3 shrink-0" style={{ color: "var(--accent)" }} />}
            </button>
        );
    }

    return (
        <Pop
            label={t("aspectRatio") + " · " + displayValue}
            className="chip campaign-aspect-trigger"
            face={
                <>
                    <AspectRatioIcon ratio={value} />
                    <span className="cut">{displayValue}</span>
                </>
            }
        >
            {close => <div className="campaign-aspect-panel">
            <p className="text-[10px] font-extrabold uppercase tracking-[.08em] mb-2 px-1" style={{ color: "var(--dim)" }}>
                {t("aspectRatio")}
            </p>

            {/* Unified 2-column layout: Auto over Portrait | 1:1 over Landscape */}
            <div className="flex gap-2">
                {/* Left column */}
                <div className="flex flex-col min-w-0">
                    {auto && renderTopButton(auto[0], t("auto"), Wand2, close)}
                    {portrait.length > 0 && (
                        <>
                            <div className="h-px my-1.5" style={{ background: "var(--line)" }} />
                            <p className="text-[10px] font-extrabold uppercase tracking-[.08em] mb-1 px-2" style={{ color: "var(--dim)" }}>{t("portrait")}</p>
                            <div className="space-y-0.5">
                                {portrait.map(([val, label]) => (
                                    <div key={val}>{renderRatioButton(val, ratioLabel(val, label), close)}</div>
                                ))}
                            </div>
                        </>
                    )}
                </div>

                {/* Single continuous vertical divider */}
                <div className="w-px self-stretch" style={{ background: "var(--line)" }} />

                {/* Right column */}
                <div className="flex flex-col min-w-0">
                    {square.map(([val, label]) => (
                        <div key={val}>{renderTopButton(val, ratioLabel(val, label), Square, close)}</div>
                    ))}
                    {landscape.length > 0 && (
                        <>
                            <div className="h-px my-1.5" style={{ background: "var(--line)" }} />
                            <p className="text-[10px] font-extrabold uppercase tracking-[.08em] mb-1 px-2" style={{ color: "var(--dim)" }}>{t("landscape")}</p>
                            <div className="space-y-0.5">
                                {landscape.map(([val, label]) => (
                                    <div key={val}>{renderRatioButton(val, ratioLabel(val, label), close)}</div>
                                ))}
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* Custom option + inputs */}
            {customFields && (
                <>
                    <div className="h-px my-2" style={{ background: "var(--line)" }} />
                    {renderTopButton("custom", t("custom"), SlidersHorizontal)}
                </>
            )}
            {value === "custom" && customFields && (
                <div className="mt-2 space-y-2">
                    <div className="flex gap-2">
                        <div className="flex-1 space-y-1">
                            <p className="text-[10px] font-semibold px-1" style={{ color: "var(--dim)" }}>{widthLabel}</p>
                            <input
                                type="number"
                                aria-label={widthLabel}
                                min={64}
                                max={4096}
                                value={Number(fieldValues?.[customFields.widthId] ?? customFields.defaultWidth)}
                                onChange={(e) => onFieldChange?.(customFields.widthId, Number(e.target.value))}
                                className="w-full rounded-[8px] border px-2 py-1 text-xs bg-transparent outline-none"
                                style={{ borderColor: "var(--line-2)", color: "var(--text)" }}
                            />
                        </div>
                        <div className="flex-1 space-y-1">
                            <p className="text-[10px] font-semibold px-1" style={{ color: "var(--dim)" }}>{heightLabel}</p>
                            <input
                                type="number"
                                aria-label={heightLabel}
                                min={64}
                                max={4096}
                                value={Number(fieldValues?.[customFields.heightId] ?? customFields.defaultHeight)}
                                onChange={(e) => onFieldChange?.(customFields.heightId, Number(e.target.value))}
                                className="w-full rounded-[8px] border px-2 py-1 text-xs bg-transparent outline-none"
                                style={{ borderColor: "var(--line-2)", color: "var(--text)" }}
                            />
                        </div>
                    </div>
                    <div className="h-px" style={{ background: "var(--line)" }} />
                </div>
            )}
            </div>}
        </Pop>
    );
}
