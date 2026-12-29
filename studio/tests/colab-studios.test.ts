import { describe, expect, it } from "vitest";
import { colabKind } from "@/lib/gpu/colab-studios";
import { AUDIO_STUDIO, DIALOGUE_STUDIO, EDIT_STUDIO, IMAGE_STUDIO, INPAINT_STUDIO, MUSIC_STUDIO, UPSCALE_STUDIO, VIDEO_STUDIO, VIDEO_UPSCALE_STUDIO } from "@/lib/studios";

describe("the notebook's fixed job choices", () => {
  it("permits matching single-studio jobs", () => {
    expect(colabKind(IMAGE_STUDIO)).toBe("image");
    expect(colabKind(EDIT_STUDIO)).toBe("edit");
    expect(colabKind(VIDEO_STUDIO)).toBe("video");
    expect(colabKind(UPSCALE_STUDIO)).toBe("upscale");
    expect(colabKind(MUSIC_STUDIO)).toBe("audio");
  });

  it("never treats speech as music, masked editing as restyling or video as image upscaling", () => {
    for (const config of [AUDIO_STUDIO, DIALOGUE_STUDIO, INPAINT_STUDIO, VIDEO_UPSCALE_STUDIO]) {
      expect(colabKind(config)).toBeNull();
    }
  });
});
