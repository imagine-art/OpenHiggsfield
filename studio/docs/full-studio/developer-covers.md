# Kinetic cover review

The internal path `/dev/kinetic-covers` belongs to the local rendering tools. Production must return 404 at this path. There is no public product equivalent to compare. The check requests that exact production path at 390 × 844 and 1440 × 900. It verifies that neither the ready marker nor the browser hooks exist.

The second half mounts the original development React component in an intercepted local document using Vitest's Vite dependency and the current production styles. No additional server or public page is created. This is a component check, separate from the production 404. It uses the same [Fuobe](https://github.com/workingprototype/Fuobe) Kinetic engine and script interface as the cover tool. [Motion Canvas](https://github.com/motion-canvas/motion-canvas) has a different timeline and scene representation. Keeping the existing engine lets the review evaluate the same recipes, text measurements and frame drawing as the editor.

The phone view stacks the search, scrollable list and frame. Desktop keeps the list beside the preview. Both checks search all 18 templates, recover from an empty search, reload the selected template from the URL, handle a simulated frame error and retry with the real renderer. A 1080 × 1440 image must decode in the browser. Moving the time slider clears the old frame. The bundled-font option only affects the interactive preview. Automated exports still require their specified typefaces. The local sample is a code-rendered test frame, separate from any model evidence.

Run the first command on a disposable loopback build. The second verifies measurements and the eight captures offline.

```sh
CHROMIUM_PATH=/path/to/chrome node scripts/check-kinetic-covers-route.mjs --disposable 3435
node scripts/check-kinetic-covers-route.mjs
node_modules/.bin/vitest run tests/kinetic-covers.test.ts tests/kinetic-cover-rules.test.ts --maxWorkers=1
```
