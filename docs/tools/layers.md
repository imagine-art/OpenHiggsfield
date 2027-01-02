# Layers

[Open Layers](https://imagine-art.github.io/OpenHiggsfield/#/layers) · [All tools](README.md)

Move an object within a photo and fill the space it leaves behind. To isolate the main subject on transparency, see [Background removal](background-removal.md).

1. Select **Add a picture**. Use **Box** or **Paint** to mark one object on the base image.
2. **Exact area** keeps the outline you draw and works without a download. Choose **Person** or **Anything** to have a browser model find edges inside your selection.
3. Select **Lift object and fill hole** to create a new layer. To remove the object entirely, use **Erase selection** instead.
4. Choose **Move** and drag the object. Choose **Turn** and drag around it to rotate it. Adjust **Scale** and **Opacity**, or select **Add text** and use the arrows in the stack to place the text behind the object.

## Turn, flip or repeat a layer

Select a layer in the stack, then use the controls below it.

| Control | What it does |
| --- | --- |
| **Turn** | Rotates the layer around its centre. Dragging on the picture settles at every 45°, and the slider sets any whole degree |
| **Turn left 90°**, **Turn right 90°** | Quarter turns that keep every pixel as it was |
| **Flip left to right**, **Flip top to bottom** | Mirrors the layer as you see it, for example to make a reflection |
| **Duplicate layer** | Adds a copy on top, with its mask, text and colour settings |

The original pixels are kept, so turning a layer several times does not blur it. Masks turn with their layer. To change a mask, **Edit mask** shows the layer upright.

## Save the right file

If you still see the selection controls, choose **View stack and export**.

| Export | What it keeps |
| --- | --- |
| **Visible layers as one PNG** | A flat picture of the visible result. This also saves a copy to Library. |
| **Separate PNGs (.zip)** | Individual layer images, including hidden layers. |
| **Layered file (.ora)** | An editable OpenRaster file with text, masks, hidden layers and original pixels behind masks. Choose **Reopen studio file (.ora)** in Layers to continue. |

For a picture you plan to share, check the visible layers and export a single PNG. The editable formats can include content you hid.

## Paint or crop a copy

Choose **Edit a copy in the layer editor** to take the current stack into the painting workspace. You can also start there with **Edit a photo with layers**. Name the project and choose **Save draft** to keep working in the same browser.

For a portable copy, choose **Editable project · JSON → Download**. Return to Layers and select **Open project (.json or .psd)** to restore it. To keep the visible picture in the studio, choose **Save PNG to Library**.
