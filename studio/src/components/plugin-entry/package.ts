// Each template runs only in its own application after the user inspects the archive.
// No user filenames, prompts, paths or URLs are substituted into executable text.
export const HOSTS = {
  "plugins/after-effects": ["After Effects", "Open a project. Choose File → Scripts → Run Script File and select import.jsx. The footage appears in the Project panel."],
  "plugins/blender": ["Blender", "In Scripting, open import.py as an external file and run it. Select the loaded picture or movie in the Image Editor."],
  "plugins/davinci": ["DaVinci Resolve", "With your project open, choose the Python console. Set studio_media to the full path of the media file, then run the lines in import.py to add it to your media pool."],
  "plugins/figma": ["Figma", "Drag artwork.svg into your design. The original PNG is included for direct placement."],
  "plugins/minecraft": ["Minecraft", "For Java Edition 1.20–1.20.1, put the unopened ZIP in the resourcepacks folder. Enable it in Resource Packs. Place a block of white wool to see your texture."],
  "plugins/photoshop": ["Photoshop", "Choose File → Scripts → Browse and select import.jsx. It opens your picture as a separate document."],
  "plugins/premiere-pro": ["Premiere Pro", "In a version that supports ExtendScript, execute import.jsx in your open project using your scripting tool. You can also drag the media straight into the Project panel."],
} as const;
export type Host = keyof typeof HOSTS;
export const canUseVideo = (host: Host) => !["plugins/figma", "plugins/minecraft", "plugins/photoshop"].includes(host);

const packages = new Map<Host, string>([
  ["plugins/after-effects", "app.project.importFile(new ImportOptions(source));"],
  ["plugins/photoshop", "app.open(source);"],
  ["plugins/premiere-pro", "if (!app.project.importFiles([source.fsName], false, app.project.rootItem, false)) throw new Error('Unable to import the footage.');"],
]);

/** Host names and file extensions come from a closed list, never a user path. */
export function scriptFor(host: Host, video: boolean) {
  if (video && !canUseVideo(host)) throw Error("Choose a PNG for this application.");
  const filename = video ? "media.mp4" : "media.png";
  const command = packages.get(host);
  if (command) return { name: "import.jsx", code: [
    "(function () {",
    '    var source = new File(new File($.fileName).parent.fsName + "/' + filename + '");',
    '    if (!source.exists) throw new Error("Extract this script and its media file together.");',
    "    " + command,
    "}());",
  ].join("\n") };
  if (host === "plugins/blender") return { name: "import.py", code: [
    "import bpy",
    "from pathlib import Path",
    "text = getattr(bpy.context.space_data, 'text', None)",
    "path = bpy.path.abspath(text.filepath) if text and text.filepath else __file__",
    "source = Path(path).resolve().with_name('" + filename + "')",
    "image = bpy.data.images.load(str(source), check_existing=True)",
    "print('Loaded', image.name)",
  ].join("\n") };
  if (host === "plugins/davinci") return { name: "import.py", code: [
    "# In the Resolve Python console set studio_media to the absolute path to " + filename + ".",
    "from pathlib import Path",
    "source = Path(studio_media).expanduser().resolve(strict=True)",
    "project = resolve.GetProjectManager().GetCurrentProject()",
    "clips = project.GetMediaPool().ImportMedia([str(source)])",
    "print('Loaded' if clips else 'Unable to load', source.name)",
  ].join("\n") };
  return null;
}

export type PictureSize = { width: number; height: number };
export function readSize(data: Uint8Array): PictureSize {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82];
  if (data.length < 33 || signature.some((value, i) => data[i] !== value)) throw Error("Choose a PNG picture.");
  const header = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const width = header.getUint32(16);
  const height = header.getUint32(20);
  if (!width || !height || width > 8192 || height > 8192 || width * height > 16777216) throw Error("Choose a PNG up to 16 megapixels and 8192 pixels per side.");
  return { width, height };
}

export function figmaSvg({ width, height }: PictureSize, data: string) {
  if (!/^[A-Za-z0-9+/]+=*$/.test(data)) throw Error("Choose another PNG.");
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">\n' +
    '  <image width="' + width + '" height="' + height + '" xlink:href="data:image/png;base64,' + data + '"/>\n</svg>';
}

export const blocks = ["white_wool", "red_wool", "blue_wool", "orange_wool"] as const;
export type Block = typeof blocks[number];
export function texturePath(block: Block) {
  if (!blocks.includes(block)) throw Error("Choose one of the listed blocks.");
  return "assets/minecraft/textures/block/" + block + ".png";
}

export function checkFile(host: Host, file: Pick<File, "size" | "type">) {
  const video = file.type === "video/mp4";
  if ((!video && file.type !== "image/png") || (video && !canUseVideo(host))) {
    throw Error(canUseVideo(host) ? "Choose a PNG picture or MP4 clip." : "Choose a PNG picture.");
  }
  const limit = video ? 80 : 12;
  if (file.size < 33 || file.size > limit * 1024 * 1024) throw Error("Choose a valid file up to " + limit + " MB.");
  return video;
}
