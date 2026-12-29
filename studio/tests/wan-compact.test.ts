import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getModel } from "@/lib/catalog";
import { inferOperation } from "@/lib/catalog/plan";
import { applyBindings, computeDimensions, computeFrames, type ManifestWorkflow } from "@/lib/comfy";
import manifest from "../workflows/comfyui/manifest.json";
import pins from "../workflows/comfyui/model-pins.json";

const model = getModel("oss-wan21-compact")!;
const sources = new Map(Object.entries(pins));

describe("the local Wan 2.1 compact installation", () => {
  it("routes one picture to a reference render and text alone to a text render", () => {
    expect(inferOperation(model, { inputs: {} })).toBe("t2v");
    expect(inferOperation(model, { inputs: { images: ["/api/files/uploads/sky.png"] } })).toBe("ref2v");
    expect(inferOperation(getModel("oss-wan22-5b")!, { inputs: { images: ["/api/files/uploads/sky.png"] } })).toBe("i2v");
  });
  for (const op of ["ref2v","t2v"]) it("binds " + op + " to the same three pinned files and no full-size fallback", () => {
    const route = model.routes.find(r=>r.op===op)!;
    const entry = manifest.workflows.find(w=>w.id===route.endpoint)! as unknown as ManifestWorkflow;
    expect(entry.license).toMatch(/^Apache-2.0/);
    expect(entry.models).toHaveLength(3);
    const files = entry.models.map(m=>sources.get(m.url!)!);
    expect(files.reduce((sum,f)=>sum+f.sizeBytes,0)).toBe(4446011446);
    expect(files.map(f=>f.sha256).sort()).toEqual([
      "2fc39d31359a4b0a64f55876d8ff7fa8d780956ae2cb13463b0223e15148976b",
      "4aad55fa293bac6e6305a46b6c1c6f43414ea3f8559cc2d0dbb08006484d51f4",
      "f64f8d6dc4d8a24276df69d0ccea789aae686f7417950a41e6568c30cb478a5c",
    ]);
    const graph=JSON.parse(readFileSync("workflows/comfyui/"+entry.file,"utf8"));
    for(const [ratio,w,h] of [["16:9",512,288],["9:16",288,512],["1:1",384,384]] as const){
      const dims = computeDimensions(ratio,undefined,entry.defaults,16);
      expect(dims).toEqual({width:w,height:h});
      const frames=computeFrames(3,16,4,81);
      expect(frames).toBe(49);
      const {workflow:g,missing}=applyBindings(graph,entry.bindings,{prompt:"a flag in the wind",seed:983,image:op==="ref2v"?"subject.png":undefined,...dims,frames});
      expect(missing).toEqual([]);
      expect(g["109"].inputs).toMatchObject({...dims,length:49});
      expect(g["109"].class_type).toBe(op==="ref2v"?"CosmosPredict2ImageToVideoLatent":"EmptyHunyuanLatentVideo");
      expect(g["109"].inputs.start_image).toEqual(op==="ref2v"?["73",0]:undefined);
      expect(g["109"].inputs.vae).toEqual(op==="ref2v"?["114",0]:undefined);
      expect(g["109"].inputs.reference_image).toBeUndefined();
      expect(g["108"].inputs).toMatchObject({positive:["105",0],negative:["107",0],latent_image:["109",0]});
      expect(g["119"]).toMatchObject({class_type:"VAEDecodeTiled",inputs:{
        samples:["108",0],vae:["114",0],tile_size:512,overlap:64,temporal_size:16,temporal_overlap:4,
      }});
      expect(g["68"].inputs.images).toEqual(["119",0]);
      expect(g["69"].inputs.video).toEqual(["68",0]);
      expect(g["73"]?.inputs.image).toBe(op==="ref2v"?"subject.png":undefined);
      expect(g["127"]).toMatchObject({class_type:"CLIPLoaderGGUF",inputs:{type:"wan"}});
      expect(g["127"].inputs.device).toBeUndefined();
      expect(g["113"].class_type).toBe("UnetLoaderGGUF");
      expect(g["69"].inputs.format).toBe("mp4");
      expect(g["105"].inputs.text).toBe("a flag in the wind");
      expect(g["108"].inputs.seed).toBe(983);
    }
  });
});
