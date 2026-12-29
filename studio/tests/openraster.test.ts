import { afterEach, expect, it, vi } from "vitest";
import { openRaster } from "@/components/layers/render";
import { initialDoc } from "@/lib/layers";
import { readZip } from "./helpers/zip-read";

afterEach(() => vi.unstubAllGlobals());

it("exports editable layers in front-to-back order with a merged image and thumbnail", async () => {
  vi.stubGlobal(
    "Image",
    class {
      naturalWidth = 400;
      naturalHeight = 200;
      onload?: () => void;
      set src(_value: string) {
        this.onload?.();
      }
    },
  );
  // Record the size and paint operations in place of encoding a PNG.
  const canvas = () => {
    const paints: string[] = [];
    const ctx = {
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      scale() {},
      translate() {},
      rotate() {},
      save() {},
      restore() {},
      drawImage() {
        paints.push(this.globalCompositeOperation + "/" + this.globalAlpha);
      },
    };
    return {
      width: 0,
      height: 0,
      getContext: () => ctx,
      toBlob(done: (b: Blob) => void) {
        done(new Blob([this.width + "x" + this.height + " " + paints.join(",")]));
      },
    };
  };
  vi.stubGlobal("document", { createElement: canvas });
  const doc = initialDoc("base", 400, 200);
  doc.nodes[0].natural = [800, 400];
  doc.nodes.push({
    ...doc.nodes[0],
    id: "top",
    name: 'Café & "<sky>"',
    z: 1,
    hidden: true,
    opacity: 0.4,
    x: -5,
    y: 30,
    w: 40,
    h: 20,
    rotation: 90,
    maskSrc: "mask",
  });
  const blob = await openRaster(doc);
  expect(blob.type).toBe("image/openraster");
  const data = Buffer.from(await blob.arrayBuffer());
  expect(data.readUInt16LE(8)).toBe(0);
  expect(data.subarray(30, 38).toString()).toBe("mimetype");
  const zip = readZip(data);
  expect(zip.read("mimetype").toString()).toBe(blob.type);
  expect(zip.read("mergedimage.png").toString()).toBe("800x400 source-over/1");
  expect(zip.read("Thumbnails/thumbnail.png").toString()).toBe("256x128 source-over/1");
  expect(zip.read("data/layer0.png").toString()).toBe("40x80 source-over/1");
  const xml = zip.read("stack.xml").toString();
  expect(xml).toContain('w="800" h="400"');
  expect(xml).toContain('<stack><layer name="Café &amp; &quot;&lt;sky&gt;&quot;" src="data/layer0.png" x="10" y="40" opacity="0.4" visibility="hidden"');
  expect(xml).toContain('src="data/layer1.png" x="0" y="0" opacity="1" visibility="visible"');
  expect(doc.nodes[1]).toMatchObject({ hidden: true, opacity: 0.4 });
  const normal = readZip(new Uint8Array(await (await openRaster(doc, "document")).arrayBuffer()));
  expect(normal.read("stack.xml").toString()).toContain('w="400" h="200"');
});
