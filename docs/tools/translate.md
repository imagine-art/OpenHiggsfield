# Translate

[Open Translate](https://imagine-art.github.io/OpenHiggsfield/#/audio/translate) · [All tools](README.md)

Replace a video’s soundtrack, dub it line by line with **Timed dub**, or translate the dialogue with a local tool or a paid service.

## Save subtitles from Timed dub

Open a clip and add or import lines. Choose **Original**, **Translation** or **Original and translation** under **Subtitle text**. Select **SRT** or **WebVTT** and choose **Save subtitles**. For both languages, fill in both fields on every line. Each cue shows the original above the translation at the time you set. You can save subtitles before generating any voices.

## Use a recording you already have

Choose **My recording**, add **Original clip** and **New recording**, then select **Replace audio locally**. Supply the translated recording yourself. Both files stay in your browser. The new audio starts at zero and ends with the clip.

Use [Mix with video](mix-audio.md) if you need to delay the voiceover or keep some of the original sound.

## Dub in the original voices

Open **Auto dub** in the [local studio](../local-model.md#install-a-python-tool) and install Masis Dub. Start with a short clip. Select a target language and confirm permission to dub the clip and clone each speaker's voice.

For translation on your computer, load a chat model in Ollama or LM Studio, select that service and choose **Dub on this computer**. The OpenAI option sends the transcript for paid translation with your approval. The finished video includes the original soundtrack as a second track. Check both tracks before sharing.

## Request a paid dub

1. [Connect ElevenLabs](../provider.md) and choose **Paid translation**.
2. Add **Original clip** and choose the target language under **Dub into**.
3. Confirm the speakers’ permission and authorize the upload and charges. **Start paid dub** sends the clip to ElevenLabs. Your browser then combines the returned audio with the video.

When the voice track is available, **Download voice track** saves a FLAC file. If the video export fails, try **Rebuild video locally** while the track is still on the page. Changing the clip or target language clears the track. Check ElevenLabs before repeating a paid submission.
