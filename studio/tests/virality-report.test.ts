import { describe, expect, it } from "vitest";
import { hookSignals } from "@/lib/av/virality";
import { readReport } from "@/components/virality/report";

const signals = hookSignals({
  duration: 4, width: 1080, height: 1920, motion: [{ t: 0, diff: 0 }, { t: 0.25, diff: 0.3 }],
  opening: { brightness: 0.7, contrast: 0.1 }, faces: null, text: null, loudness: { step: 0.1, db: [-20, -34] },
});
const report = { seconds: 3, signals };

describe("Browser hook reports", () => {
  it("retains the seven displayed measurements and drops local media and analysis input", () => {
    expect(readReport({ ...report, name: "private.mp4", opening: "data:", clip: "blob:", signals: signals.map((s) => ({ ...s, text: "private", input: [] })) })).toEqual(report);
  });
  it("drops invalid or repeated signals, impossible times and unbounded reports", () => {
    expect(readReport({ ...report, seconds: 10 })).toBeNull();
    expect(readReport({ ...report, signals: signals.slice(0, 6) })).toBeNull();
    expect(readReport({ ...report, signals: Array(7).fill(signals[0]) })).toBeNull();
    for (const bad of [{ detail: "a".repeat(600) }, { verdict: "viral" }, { at: 4 }, { id: "unknown" }]) {
      expect(readReport({ ...report, signals: [{ ...signals[0], ...bad }, ...signals.slice(1)] })).toBeNull();
    }
  });
});
