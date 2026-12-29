# Masis Dub

[masis-ai/masis-dub](https://github.com/masis-ai/masis-dub/tree/c344fc010af74e67926d1fb3bf396612f6925e9f) at c344fc010af74e67926d1fb3bf396612f6925e9f (Apache-2.0).

On first setup, the runner uses Git to download the unmodified `masis_dub` package, build README and package metadata from the pinned commit. It installs the Qwen3 extra and copies the notices from this folder. It omits demo assets, platform launchers, benchmarks, installers, docs and tests. The browser bundle excludes Python sources, media, models and the upstream web interface. The adapter selects the translator explicitly and leaves the noncommercial OmniVoice option out. The local mode needs a running local translation server. The paid mode passes a one-session OpenAI key to the local CLI.

Setup downloads these models to the isolated module directory.

- [Qwen3-TTS Base 1.7B](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base/tree/fd4b254389122332181a7c3db7f27e918eec64e3) (Apache-2.0)
- [Faster Whisper large-v3](https://huggingface.co/Systran/faster-whisper-large-v3/tree/edaa852ec7e145841d8ffdb056a99866b5f0a478) (MIT)
- [SpeechBrain ECAPA](https://huggingface.co/speechbrain/spkrec-ecapa-voxceleb/tree/0f99f2d0ebe89ac095bcc5903c4dd8f72b367286) (Apache-2.0)
- [KimberleyJSN Mel-Band RoFormer](https://huggingface.co/KimberleyJSN/melbandroformer/tree/ac9b0614ab3cd7f77219e18ba494dfd93956c348) (MIT), used for both vocals and instrumental stems via audio-separator. This replaces the default separate instrumental model, whose weight terms are unclear.
