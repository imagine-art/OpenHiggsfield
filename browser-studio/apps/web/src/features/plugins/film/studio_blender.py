# Video editor scene and strip import adapted from Rwijngaarden/blender_skills
# b1b21dfb73bc40b874ebf2aa12645931bfed3523, skills/blender-video-editing/scripts/vse_edit.py
# Copyright (c) 2026 EL4CTEO. See blender-MIT.txt.

bl_info = {
    "name": "Studio media",
    "author": "OpenHiggsfield",
    "version": (1, 0, 0),
    "blender": (4, 2, 0),
    "location": "File > Import and File > Export",
    "description": "Bring a picture or movie into your scene and save a render for Studio",
    "category": "Import-Export",
}

import json
from pathlib import Path

import bpy
from bpy.props import EnumProperty, StringProperty
from bpy_extras.io_utils import ExportHelper, ImportHelper


def _details(path):
    # Metadata is optional. Only use it for the chosen file, never to open other paths.
    info = path.with_name("studio-clip.json")
    try:
        if info.is_file() and info.stat().st_size < 16384:
            data = json.loads(info.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data.get("filename") == path.name:
                return data
    except (OSError, ValueError):
        pass
    return {}


def _add_clip(scene, path, name, details):
    editor = scene.sequence_editor_create()
    strips = editor.strips if hasattr(editor, "strips") else editor.sequences
    render = scene.render
    start = 1
    render.use_sequencer = True
    render.resolution_percentage = 100
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    note = "Switch an editor to Video Sequencer to see your strips."
    if path.suffix.lower() == ".mp4":
        strip = strips.new_movie(name, str(path), 1, start)
        if strip.fps > 0:
            render.fps = max(1, round(strip.fps))
            render.fps_base = render.fps / strip.fps
        try:
            strips.new_sound(name + " audio", str(path), 2, start)
        except RuntimeError:
            note = "Video only. If the clip has sound, add a separate audio file in Video Sequencer."
    else:
        strip = strips.new_image(name, str(path), 1, start)
        seconds = details.get("seconds")
        if not isinstance(seconds, (int, float)) or not 0 < seconds <= 86400:
            seconds = 5
        end = start + max(1, round(seconds * render.fps / render.fps_base))
        if hasattr(strip, "right_handle"):
            strip.right_handle = end
        else:
            strip.frame_final_end = end
    if strip.elements:
        first = strip.elements[0]
        if first.orig_width and first.orig_height:
            render.resolution_x = first.orig_width
            render.resolution_y = first.orig_height
    editor.active_strip = strip
    scene.frame_start = start
    scene.frame_end = (strip.right_handle if hasattr(strip, "right_handle")
                       else strip.frame_final_end) - 1
    scene.frame_set(start)
    return note


class STUDIO_OT_import_media(bpy.types.Operator, ImportHelper):
    bl_idname = "studio.import_media"
    bl_label = "Import Studio Media"
    bl_options = {"UNDO", "REGISTER"}

    filter_glob: StringProperty(default="*.png;*.mp4", options={"HIDDEN"})
    destination: EnumProperty(
        name="Place in",
        items=[
            ("PLANE", "3D scene", "Add a textured plane at the 3D cursor"),
            ("EDIT", "New video edit", "Open a separate scene with editable video strips"),
        ],
    )

    def execute(self, context):
        path = Path(bpy.path.abspath(self.filepath))
        if not path.is_file() or path.suffix.lower() not in {".png", ".mp4"}:
            self.report({"ERROR"}, "Select a PNG picture or MP4 movie from the extracted folder.")
            return {"CANCELLED"}
        details = _details(path)
        name = str(details.get("title") or path.stem).replace("\x00", "")[:55]
        if self.destination == "PLANE":
            if context.mode != "OBJECT":
                self.report({"ERROR"}, "Switch to Object Mode before adding a plane.")
                return {"CANCELLED"}
            try:
                return bpy.ops.image.import_as_mesh_planes(
                    filepath=str(path), directory=str(path.parent),
                    files=[{"name": path.name}], overwrite_material=False,
                    use_auto_refresh=True, location=tuple(context.scene.cursor.location),
                )
            except RuntimeError as error:
                self.report({"ERROR"}, "Could not add the plane. " + str(error))
                return {"CANCELLED"}
        scene = bpy.data.scenes.new("Studio " + name)
        try:
            note = _add_clip(scene, path, name, details)
        except Exception as error:
            bpy.data.scenes.remove(scene)
            self.report({"ERROR"}, "Could not create the edit. " + str(error))
            return {"CANCELLED"}
        context.window.scene = scene
        if hasattr(context.workspace, "sequencer_scene"):
            context.workspace.sequencer_scene = scene
        self.report({"INFO"}, note)
        return {"FINISHED"}


class STUDIO_OT_export_render(bpy.types.Operator, ExportHelper):
    bl_idname = "studio.export_render"
    bl_label = "Save Render for Studio"
    filename_ext = ".png"
    filter_glob: StringProperty(default="*.png", options={"HIDDEN"})

    def execute(self, context):
        image = bpy.data.images.get("Render Result")
        if image is None:
            self.report({"ERROR"}, "Render an image with F12 first.")
            return {"CANCELLED"}
        # Retain the scene's color management without changing its output settings.
        copy = context.scene.copy()
        try:
            settings = copy.render.image_settings
            if hasattr(settings, "media_type"):
                settings.media_type = "IMAGE"
            settings.file_format = "PNG"
            settings.color_mode = "RGBA"
            image.save_render(bpy.path.abspath(self.filepath), scene=copy)
        except (RuntimeError, OSError, TypeError) as error:
            self.report({"ERROR"}, "Render a frame and choose a writable folder. " + str(error))
            return {"CANCELLED"}
        finally:
            bpy.data.scenes.remove(copy)
        return {"FINISHED"}


def _import_menu(self, context):
    self.layout.operator(STUDIO_OT_import_media.bl_idname, text="Studio Media (.png, .mp4)")


def _export_menu(self, context):
    self.layout.operator(STUDIO_OT_export_render.bl_idname, text="Studio Render (.png)")


def register():
    bpy.utils.register_class(STUDIO_OT_import_media)
    bpy.utils.register_class(STUDIO_OT_export_render)
    bpy.types.TOPBAR_MT_file_import.append(_import_menu)
    bpy.types.TOPBAR_MT_file_export.append(_export_menu)


def unregister():
    bpy.types.TOPBAR_MT_file_export.remove(_export_menu)
    bpy.types.TOPBAR_MT_file_import.remove(_import_menu)
    bpy.utils.unregister_class(STUDIO_OT_export_render)
    bpy.utils.unregister_class(STUDIO_OT_import_media)


if __name__ == "__main__":
    register()
