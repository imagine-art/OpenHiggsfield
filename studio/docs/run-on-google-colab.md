# Run on Google Colab

Experimental. Real Colab, browser permissions and GPU renders still need the checks below. Use your own account for interactive work. No shared runtimes, tunnels or deepfakes. See [Google’s Colab rules](https://research.google.com/colaboratory/faq.html#disallowed-activities).

**Free plan or no units left?** Stay in the notebook. With paid Colab units, you can also try the Google Colab workspace in your private local studio. Check your balance yourself before each run. Stop immediately if it reaches zero.

## Try it on real Colab

1. In Settings → Google Colab, download [the notebook](../notebooks/OpenHiggsfield-Colab.ipynb). In [Colab](https://colab.research.google.com/) choose File → Upload notebook. Use a fresh GPU runtime. Keep this browser open.
2. Keep Z-Image Turbo selected in step 1. Check GPU, free memory, disk, download size and licence. Run step 2. Check that only the selected weights download and verify. Drive caching starts off. Mounting Drive exposes other files to notebook code. If you opt in, use a private Drive and check that a fresh runtime restores verified files from `MyDrive/OpenHiggsfield-weights` and unmounts Drive before startup.
3. For notebook use, enter a prompt in step 3. For Edit, select **Z-Image Turbo Restyle** in step 1, describe the finished picture in step 3 and choose one source picture. Restyle changes the whole image. Masks and extra references stay in the local editor. Run it and check the preview and download. In your local studio, open **Settings → Google Colab → Import step 3 result** and choose that PNG, MP4 or MP3. For instrumental audio, select ACE-Step 1.5 Turbo and describe the style and instruments. You can open the saved result in Editor. Skip step 4 on free or zero balance.
4. To test pairing with paid units, copy the studio address from Settings → Google Colab into step 4. Keep Matching studio, or choose Canvas for a still or Cinema for a video. Run the cell and confirm your balance. Click **Copy pairing code**, then **Open local studio**. In the newly opened Image, Edit, Video, Upscale, Audio, Canvas or Cinema tab paste the code within two minutes. Check the GPU and model in the workspace. The regular composer returns when you disconnect and go back. Keep the code private. If Google blocks the frame, the tab cannot connect, or the code expires, rerun step 4 or use step 3 alone.
5. Check the balance box and choose **Run on Colab** to run Z-Image Turbo and check the PNG in Library → Uploads. Other tools retain their current settings. Repeat with Real-ESRGAN and a small photo, then Wan with and without a start frame. Play the three-second MP4. Try FLUX.1 schnell on a GPU with enough memory. Use a fresh runtime for each model.
6. Stop during a job and try reusing the code. Confirm it fails. Pair again, delete the runtime during a run and check for disconnection, no paid retry and intact previous results. Check that saved notebook output contains no code. Sessions end after five idle minutes or 30 minutes total.
7. When finished, choose **Stop and disconnect** in the workspace, run step 5 and choose Runtime → Disconnect and delete runtime. Download any notebook results you need first.

The notebook embeds a helper using [Google’s port iframe](https://github.com/googlecolab/colabtools/blob/main/google/colab/output/_util.py). The frame opens the studio so Google authentication stays inside Colab. Only that tab can submit to its selected workflow. Connect would need a studio address reachable from Colab. Regenerate the notebook with `node scripts/build-colab.mjs`.

See [supported jobs and offline checks](full-studio/colab.md) for the exact inputs and how to use the results in a project.
