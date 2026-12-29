# Model guides

On the image, video and edit introductions choose **Model guides**, or use the related links on a model page. Choose **Try it** on the pages with a short introduction. Other pages show the brief immediately. Start with a sample or your own text, select the model and choose **Review**. This opens a draft without submitting a job.

Available local choices include Z-Image Turbo, Wan 2.1 Compact and Qwen Edit. The studio checks their requirements after you open the draft. You can review the hosted selection only when the installation allows that engine. Hosted models require a connection and can incur costs. The guide shows the specific catalog names. If a requested model version is absent, the page says so and offers available choices. A writing assistant can help with a brief. It does not supply a local image or video engine.

## Comparison and checks

The desktop and phone checks cover all 28 landing pages, both header and primary control positions, the sample button, the local-only model restriction, the entered description and the target studio. They compare the public layout at the review size with the actual studio screen after loading. The original labels wrap differently, so each heading reserves the measured space. The page at `/seedance/2-5` uses a drawn title region. Its text size is an estimate, its link position comes from the public control, and its two shot selectors load original briefs. A delayed status message initially shifted four forms. It now has an accessible announcement without adding a row.

Run `node scripts/check-reading-routes.mjs models --run PORT` on the isolated open-engine studio. Omit the last two arguments to verify the saved results. The model tests check requested operations against the local provider catalog. Live hosted jobs are reserved for the owner.
