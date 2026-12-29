# Source edition

Use this edition to run the full server with your own inputs and model files. Extract the archive, enter the OpenHiggsfield folder and follow the [quick start](../README.md#quick-start). Choose a studio on the home screen. Import your own files through Library or directly in a tool.

The source edition uses drawn covers as navigation. They carry no claim about a model's results. Recorded tours, sample inputs, inherited before-and-after pairs and placeholder generation are unavailable. A board or a narrated project that usually comes with sample files may require an image, clip or voice from you. The optional worker face check and development tests that read the omitted media fixtures need the corresponding local test inputs. They are listed in `tests/needs-media.json` and run only where `public/samples` exists.

## Build a local archive

From the maintainer checkout with Python 3.9 or newer, run `python3 scripts/package-source.py`. It reads the committed tree at HEAD. The archive and SHA-256 file appear under `coverage/`. Review the archive and the included notices before sharing it. To verify an archive, enter that directory and run `shasum -a 256 -c <filename>.sha256` with the name of the checksum file.

The package includes the app, local and Colab workflows, dependency lockfile, model setup scripts, tests, licences and notices. It leaves out Git history, uncommitted files, deployment workflows, installed dependencies, user data, model weights, inherited preview collections, other media fixtures and the local runtime downloads. The connector uses the studio icon. The original checkout and its history still contain inherited media. See the [media inventory](media-review.md).

The app detects the missing recording collection at build time. Maintainers can preview the illustrated interface in the original checkout by setting `FUOBE_ILLUSTRATED=1` before starting development or building. This switch affects presentation only. Use the archive to exclude the files themselves.

## Verify what ships

In a maintainer checkout, run `python3 scripts/check-source.py` to produce two archives from the same commit and compare their SHA-256 checksums. The check verifies regular files, paths, the media exclusion, required licences and the pinned MIT Glint binary. It writes the release inventory and checksum to `coverage/source-audit.json`. The fonts keep their OFL notices.

Run `node scripts/check-studio-media.mjs` to compare the archive with the [media inventory](media-sources.md). It accounts for the seven icon paths and the small embedded images used by filters, compatibility checks and tests. The package contains no recorded clips or sounds.

A standalone archive can be verified with its checksum file. Rebuilding it with the packaging scripts requires the original Git checkout. Install the application itself from the extracted folder with `pnpm install --frozen-lockfile`. For the production server, use `pnpm build` and then `pnpm start`.
