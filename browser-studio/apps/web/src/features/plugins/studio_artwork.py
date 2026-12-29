# Blender panel, registration and import adapted from drune9d/blender-asset-importer
# asset_importer.py at 7240b0d757c0fb83076e12d50559429cb5c85e62.
# MIT License
#
# Copyright (c) 2026 Drune
#
# Permission is hereby granted, free of charge, to any person obtaining a copy
# of this software and associated documentation files (the "Software"), to deal
# in the Software without restriction, including without limitation the rights
# to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
# copies of the Software, and to permit persons to whom the Software is
# furnished to do so, subject to the following conditions:
#
# The above copyright notice and this permission notice shall be included in all
# copies or substantial portions of the Software.
#
# THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
# IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
# FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
# AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
# LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
# OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
# SOFTWARE.

bl_info = {
    "name": "Studio Artwork",
    "author": "OpenHiggsfield and Drune",
    "version": (1, 0, 0),
    "blender": (4, 0, 0),
    "location": "View3D > Sidebar > Studio",
    "description": "Receive one approved set of textured planes from your local studio",
    "category": "Import-Export",
}

import http.client
import json
import re
import tempfile
from pathlib import Path

import bpy
from bpy.props import BoolProperty, FloatVectorProperty, IntProperty, StringProperty
from bpy.types import Operator, Panel, WindowManager
from mathutils import Vector


def _request(port, ticket, action, fields=None):
    if not getattr(bpy.app, "online_access", True):
        raise ValueError("Blender network access is disabled. Use the file download instead.")
    client = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    try:
        client.request("POST", "/api/plugins/blender?action=" + action, json.dumps(fields or {}), {
            "Authorization": "Bearer " + ticket, "Content-Type": "application/json",
        })
        response = client.getresponse()
        data = response.read(16_000_001)
        if response.status != 200:
            raise ValueError(json.loads(data)["error"])
        if action == "take":
            if not data.startswith(b"glTF") or len(data) > 16_000_000:
                raise ValueError("The studio did not return a valid model.")
            return data
        return json.loads(data)
    finally:
        client.close()


class STUDIO_OT_connect(Operator):
    bl_idname = "studio.connect_artwork"
    bl_label = "Connect at cursor"
    bl_description = "Share Blender version and the chosen anchor name with your local studio for one import"
    selected: BoolProperty(default=False)

    def execute(self, context):
        wm = context.window_manager
        pair = re.fullmatch(r"(\d{1,5})\.([a-f0-9]{24})", wm.studio_pair.strip())
        if not pair or not 0 < int(pair[1]) <= 65535:
            self.report({"ERROR"}, "Paste the full pairing code from the studio.")
            return {"CANCELLED"}
        if self.selected and context.active_object not in context.selected_objects:
            self.report({"ERROR"}, "Select an object or connect at the cursor.")
            return {"CANCELLED"}
        anchor = context.active_object if self.selected else None
        wm.studio_point = anchor.matrix_world.translation if anchor else context.scene.cursor.location
        try:
            result = _request(int(pair[1]), pair[2], "connect", {
                "version": bpy.app.version_string, "anchor": anchor.name if anchor else "3D cursor",
            })
            wm.studio_port = int(pair[1])
            wm.studio_receiver = result["receiver"]
            wm.studio_pair = ""
            self.report({"INFO"}, "Approve your artwork in the studio, then import it here.")
            return {"FINISHED"}
        except Exception as error:
            self.report({"ERROR"}, "Could not connect. " + str(error))
            return {"CANCELLED"}


class STUDIO_OT_receive(Operator):
    bl_idname = "studio.receive_artwork"
    bl_label = "Import approved artwork"
    bl_options = {"UNDO"}

    def execute(self, context):
        wm = context.window_manager
        try:
            data = _request(wm.studio_port, wm.studio_receiver, "take")
        except Exception as error:
            self.report({"ERROR"}, str(error))
            return {"CANCELLED"}
        before = set(bpy.data.objects)
        imported = False
        try:
            with tempfile.TemporaryDirectory() as folder:
                path = Path(folder) / "studio.glb"
                path.write_bytes(data)
                result = bpy.ops.import_scene.gltf(filepath=str(path), import_pack_images=True)
            objects = set(bpy.data.objects) - before
            if "FINISHED" not in result or not objects:
                raise ValueError("No objects were imported.")
            for obj in objects:
                if obj.parent not in objects:
                    obj.location += Vector(wm.studio_point)
            imported = True
        except Exception as error:
            for obj in set(bpy.data.objects) - before:
                bpy.data.objects.remove(obj, do_unlink=True)
            self.report({"ERROR"}, "Import failed. " + str(error))
        try:
            _request(wm.studio_port, wm.studio_receiver, "finish", {"imported": imported})
        except Exception:
            self.report({"WARNING"}, "Could not report the result to the studio.")
        wm.studio_receiver = ""
        return {"FINISHED"} if imported else {"CANCELLED"}


class STUDIO_OT_close(Operator):
    bl_idname = "studio.close_artwork"
    bl_label = "Disconnect"

    def execute(self, context):
        wm = context.window_manager
        try:
            _request(wm.studio_port, wm.studio_receiver, "close")
        except Exception:
            self.report({"WARNING"}, "Disconnected locally. Check the studio to end any pending transfer.")
        wm.studio_receiver = ""
        return {"FINISHED"}


class STUDIO_PT_artwork(Panel):
    bl_label = "Studio Artwork"
    bl_idname = "STUDIO_PT_artwork"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Studio"

    def draw(self, context):
        col = self.layout.column()
        wm = context.window_manager
        if wm.studio_receiver:
            col.operator("studio.receive_artwork")
            col.operator("studio.close_artwork")
        else:
            col.prop(wm, "studio_pair")
            col.operator("studio.connect_artwork")
            if context.active_object in context.selected_objects:
                col.label(text="Send the selected name to the studio")
                col.operator("studio.connect_artwork", text="Connect at selected object").selected = True


classes = [STUDIO_OT_connect, STUDIO_OT_receive, STUDIO_OT_close, STUDIO_PT_artwork]


def register():
    for cls in classes:
        bpy.utils.register_class(cls)
    WindowManager.studio_pair = StringProperty(name="Pairing code", subtype="PASSWORD", options={"SKIP_SAVE"})
    WindowManager.studio_receiver = StringProperty(options={"SKIP_SAVE"})
    WindowManager.studio_port = IntProperty(options={"SKIP_SAVE"})
    WindowManager.studio_point = FloatVectorProperty(size=3, options={"SKIP_SAVE"})


def unregister():
    del WindowManager.studio_pair
    del WindowManager.studio_receiver
    del WindowManager.studio_port
    del WindowManager.studio_point
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)
