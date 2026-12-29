# Highlight extraction

[Anil-matcha/AI-Youtube-Shorts-Generator](https://github.com/Anil-matcha/AI-Youtube-Shorts-Generator/tree/c37c47be524451ce0cb961dcf6d607f15ccf89ff) at c37c47be524451ce0cb961dcf6d607f15ccf89ff, MIT. On first setup, the local helper uses Git to download the unchanged shorts_generator package and requirements from the pinned commit. It copies the licence from this folder and omits the CLI, samples, test suite and site. No YouTube or MuAPI requests are used. The sole adapter is apps/runner/src/modules/shorts.py.

The setup downloads [Systran/faster-whisper-base](https://huggingface.co/Systran/faster-whisper-base/tree/ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66) at ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66 (MIT). The video stays on this computer. Only the transcript for ranking goes to the selected provider with explicit permission.
