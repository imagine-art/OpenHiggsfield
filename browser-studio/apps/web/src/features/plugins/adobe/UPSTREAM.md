# Adobe handoffs

The browser packages one host at a time. Each archive includes the pinned
source link, the licence and any separate copyright notice. The scripts
run locally in the host after the user opens them.

* [Photoshop UXP samples](https://github.com/AdobeDocs/uxp-photoshop-plugin-samples/tree/d937f1a36f3a2149a92c3f5af56181a3caaae036/layer-creation-js-sample)
  (MIT). The file picker and layer action run in standalone scripts.
  Export saves a PNG copy and placement uses a single history state.
  The sample panel and text layer controls are omitted.
* [After Effects panel](https://github.com/Adobe-CEP/Samples/blob/e4946b73ac1e566dced8e95dba10811c31036927/AfterEffectsPanel/jsx/After%20Effects.jsx)
  (MIT). The composition and layer calls in MakeComp and NestInComp
  take local footage in an undo group. The CEP panel and random project
  generator are omitted.
* [Premiere UXP samples](https://github.com/AdobeDocs/uxp-premiere-pro-samples/tree/2d05616144d688696c92302c0745e17409b60564/sample-panels/premiere-api)
  (Apache-2.0). The panel connects import, sequence creation and frame
  export to the selected file and active sequence. The sample log,
  unrelated commands and TypeScript build are omitted.
