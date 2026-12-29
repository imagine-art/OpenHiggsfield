# Chatterbox

[Resemble AI Chatterbox](https://github.com/resemble-ai/chatterbox/tree/cc812d31d4a9b05452a1b906b086f5417a4cbd4a) at cc812d31d4a9b05452a1b906b086f5417a4cbd4a (MIT).

On first setup, the runner uses Git to download `src/chatterbox`, its package metadata and the README referenced by the build from the pinned commit. Upstream files are unchanged. Examples, demo UI, artwork, CI and tests are omitted. Apache-licensed components in the speech generator retain their own headers and the licence in LICENSE-Apache-2.0.

The isolated installer pins the [Perth watermark dependency](https://github.com/resemble-ai/Perth/tree/ff1c8ac55a976971245cdd53c18d6131ca00d993) to ff1c8ac55a976971245cdd53c18d6131ca00d993 (MIT) and omits Gradio. [Multilingual weights](https://huggingface.co/ResembleAI/chatterbox/tree/5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18) use the MIT licence. Only the v2 multilingual files, voice encoder, vocoder, tokenizer and built-in voice are fetched during setup. No samples, model files or Python code ship with the browser.
