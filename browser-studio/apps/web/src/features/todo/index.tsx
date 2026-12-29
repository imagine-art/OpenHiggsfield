const tools = [
  ['Train a LoRA', 'image?advanced=1', 'Check for training nodes on your ComfyUI server and choose 10–30 pictures.'],
  ['Local lip sync', 'video/lip-sync', 'Animate a portrait using LTX 2.5 and a voice recording. Requires ComfyUI and the LTX files.'],
  ['Smoother video', 'video/edit', 'Convert a clip to 30, 48 or 60 fps in your browser.'],
  ['SDR to HDR', 'video/edit', 'Map SDR video to a 10-bit PQ file using browser codecs.'],
  ['Translate a video', 'audio/translate', 'Use your own translated recording locally or choose paid translation through ElevenLabs.'],
  ['Write together', 'cinema', 'Coedit a script across tabs or connect through a local Yjs relay.'],
  ['Contests', 'contests', 'Collect entries and judge them on one browser.'],
  ['Languages', 'languages', 'Choose English, Spanish or Arabic. Extra text translation depends on browser support.'],
] as const;
export default function Tools() {
  return <div className="page stack"><h1 className="display page-title">Studio tools</h1>
    <div className="grid grid-2">{tools.map(([name, path, about]) =>
      <a className="panel stack" key={name} href={'#/' + path}><h2>{name} ↗</h2><p className="dim">{about}</p></a>)}</div>
  </div>;
}
