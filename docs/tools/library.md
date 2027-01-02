# Library

[Open Library](https://imagine-art.github.io/OpenHiggsfield/#/library) · [All tools](README.md)

Collect source media, compare versions and reopen edits from the browser where you saved them.

1. Choose **Import files** or drop photos, videos and audio into Library. The import limit is 100 MB per file.
2. Use **Edit details** to give a file a title and notes. Group several files with **Set collection**. Search also checks prompts, model names and source tools.
3. Select two pictures and choose **Compare** to slide between versions. Open a picture for **Edit a region**, **Turn into video** or **Use as reference**. On an export with a linked timeline, choose **Reopen edit**.
4. **Download** saves the original media. **Save details as JSON** saves metadata such as the prompt, local identifiers and notes. Review those fields before sharing.

## Label AI files

Open a picture or clip and turn on **Label AI files when downloading** to mark the downloaded copy as made or edited with AI. The setting is off at first and applies to every picture and clip you download from Library.

The label is the [IPTC digital source type](https://cv.iptc.org/newscodes/digitalsourcetype/), which other programs can read. It says only that AI was used. It never includes your prompt, the model or your name. The picture and sound stay the same.

- The studio suggests a label from what Library knows: which model made the file, and which files went into an edit. It can't know about AI used elsewhere, or about clips placed in the multitrack editor. Check **Label for this file** and change it if needed.
- PNG, JPEG, WebP and MP4 files can carry the label. Other formats, such as WebM, GIF and sound files, are saved without it.
- A file with signed Content Credentials from its provider is saved unchanged, because a change would break the signature.
- Websites and editors can remove the label. It does not replace any notice that a law or platform asks for. Downloads from inside other tools are not labelled.

**Trash** still uses browser storage. Restore an item there or delete its Library copy permanently. Files referenced by saved projects can remain in use. Before clearing site data, [download a whole-studio backup](../troubleshooting.md#back-up-and-move-the-whole-studio) from **Back up**, or download originals and [export editable projects](projects.md) one at a time.
