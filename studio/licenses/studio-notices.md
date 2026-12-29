## OpenHiggsfield ports

The timeline, its renderer and tests are adapted from OpenHiggsfield under [Apache 2.0](../public/vendor/openhiggsfield/Apache-2.0.txt).
The movie writer includes work from [Massless](../public/vendor/openhiggsfield/massless.txt) by Chuck Crawley and uses [mp4-muxer](../public/vendor/openhiggsfield/mp4-muxer.txt) by Vanilagy, both MIT.

The browser speech port uses OpenHiggsfield's English text processing and worker (Apache 2.0) with a WebAssembly-only adaptation of the Massless loader (MIT).

- [Kokoro-82M](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231) by hexgrad and ONNX Community. The English vocabulary subset, model and voices use [Apache 2.0](../public/vendor/openhiggsfield/Apache-2.0.txt).
- [CMUdict](https://github.com/cmusphinx/cmudict/tree/74790861f652b15e4ac49015a90074ad62a27690) by Carnegie Mellon University. See the [dictionary licence and acknowledgments](../public/vendor/openhiggsfield/cmudict.txt).
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) by Microsoft, MIT. The runtime, model, voices and dictionary download on request.

The sketch shapes, curved arrows and geometry tests are adapted from OpenHiggsfield (Apache 2.0) for the studio’s stroke history and motion paths.

The OpenRaster exporter is adapted from OpenHiggsfield (Apache 2.0) to use the Layers renderer and ZIP writer.

### 3D model viewer

The viewer decodes compressed 3D geometry with [meshoptimizer 1.2.0](https://github.com/zeux/meshoptimizer) by Arseny Kapoulkine. The bundled `public/vendor/meshopt_decoder.js` is an unchanged copy of `meshopt_decoder.cjs` from that package. See the [MIT licence and copyright notice](meshoptimizer-MIT.txt).

### Optional browser tracking downloads

The local installer uses [ONNX Runtime Web 1.30.0](https://github.com/microsoft/onnxruntime) from Microsoft (MIT) and [MediaPipe Tasks Vision 0.10.21](https://github.com/google-ai-edge/mediapipe) from Google (Apache-2.0). It also downloads Google's [face detector](https://ai.google.dev/edge/mediapipe/solutions/vision/face_detector), [face landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) and [image segmenter](https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter) models. Check the model cards and applicable terms before use. Body Double weights must be supplied separately.

### Local pixel art

[Mini Pixel Art](https://github.com/AnticPan/mini-pixel-art) by AnticPan provides the MIT-licensed L-P1 model and sampling algorithm. The TypeScript adaptation uses a seeded noise generator and ONNX Runtime Web. The weights are fetched on request or selected locally. See the [MIT licence](mini-pixel-art-MIT.txt) and [training data notice](mini-pixel-art-NOTICE.txt).

### OpenRaster import

Layers uses [fflate 0.8.3](https://github.com/101arrowz/fflate) to decompress OpenRaster entries in the browser.

MIT License

Copyright (c) 2026 Arjun Barrett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.