import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { torchOptions } from "../scripts/eval/lib/metrics.mjs";

it("uses Apple's native PyPI packages and keeps the CPU mirror for other platforms", () => {
  expect(torchOptions("darwin")).toEqual([]);
  expect(torchOptions("linux")).toEqual(["--torch-backend", "cpu"]);
  expect(torchOptions("win32","auto")).toEqual(["--torch-backend", "auto"]);
  const lines = readFileSync("scripts/eval/metrics/requirements.txt","utf8").split("\n");
  for (const name of ["torch","torchvision"]) {
    const pins = lines.filter(l => l.startsWith(name + "=="));
    expect(pins).toHaveLength(2);
    const native = pins.find(l => l.endsWith("sys_platform == 'darwin'"));
    expect(native).toBeTruthy();
    expect(native).not.toContain("+cpu");
    expect(pins).toContain(native!.replace(" ; sys_platform ==", "+cpu ; sys_platform !="));
  }
});
