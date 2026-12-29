import { describe, expect, it } from "vitest";
import { estimateSpend, packets, packetText } from "@/lib/service-tools";

describe("Service information", () => {
  it("only calculates from explicit rates and validates quantities", () => {
    expect(estimateSpend("5", "0.013", "2.10")).toEqual({ variable: 0.065, total: 2.165 });
    expect(estimateSpend("0", "0", "0")).toEqual({ variable: 0, total: 0 });
    expect(estimateSpend("10", "", "0")).toBeNull();
    expect(estimateSpend("1.5", "1", "0")).toBeNull();
    expect(estimateSpend("100", "-1", "0")).toBeNull();
    expect(estimateSpend("100", "3", "$5")).toBeNull();
    expect(estimateSpend("9999999", "9999999", "10")).toBeNull();
  });
  it.each(["contact", "partners", "grants"] as const)("prepares an editable offline %s note with all three fields", kind => {
    expect(packetText(kind, ["", "b", "c"])).toBe("");
    expect(packetText(kind, ["a", "b", "c".repeat(805)])).toBe("");
    expect(packetText(kind, ["a", "b"])).toBe("");
    const text = packetText(kind, ["  Morning  ", "Quiet river", "Six shots"]);
    expect(text.startsWith(packets[kind].name + "\n")).toBe(true);
    expect(text).toContain("\nMorning\n");
    for (const title of packets[kind].fields) expect(text).toContain(title);
  });
});
