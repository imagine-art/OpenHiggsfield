import { expect, it } from "vitest";
import { tempDir } from "./helpers/temp-dir";

process.env.FUOBE_DATA_DIR = tempDir("fuobe-owner-keys-");
process.env.FAL_KEY = "stand-in-env";
const { db } = await import("@/server/db");
const { getSetting, mask, publicSettings, setSetting, withCandidates } = await import("@/server/settings");

function stored(key: string) {
  return (db().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined)?.value;
}

it("seals owner keys, binds them to their setting and fails closed on a damaged value", () => {
  setSetting("falKey", "stand-in-fal-key");
  const box = stored("fal.key")!;
  expect(box).not.toContain("stand-in");
  expect(getSetting("falKey")).toBe("stand-in-fal-key");
  expect(publicSettings().find((s) => s.name === "falKey")?.value).toBe(mask("stand-in-fal-key"));
  db().prepare("INSERT INTO settings (key, value) VALUES ('replicate.token', ?)").run(box);
  expect(getSetting("replicateToken")).toBe("");
  db().prepare("UPDATE settings SET value = ? WHERE key = 'fal.key'").run(box + "xx");
  expect(getSetting("falKey")).toBe("");
  setSetting("falKey", "");
  expect(getSetting("falKey")).toBe("stand-in-env");
  expect(stored("fal.key")).toBeUndefined();
});

it("migrates plaintext once, without storing test values or changing ordinary settings", () => {
  db().prepare("INSERT INTO settings (key, value) VALUES ('google.key', ?)").run("v1.legacy-key");
  expect(withCandidates({ googleKey: "try-me" }, () => getSetting("googleKey"))).toBe("try-me");
  expect(stored("google.key")).toBe("v1.legacy-key");
  expect(getSetting("googleKey")).toBe("v1.legacy-key");
  const box = stored("google.key");
  expect(box).not.toContain("legacy-key");
  expect(getSetting("googleKey")).toBe("v1.legacy-key");
  expect(stored("google.key")).toBe(box);
  setSetting("engineMode", "open");
  expect(stored("engine.mode")).toBe("open");
});
