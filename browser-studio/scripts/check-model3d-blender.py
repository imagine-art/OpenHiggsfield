"""Independent verification of the file downloaded by the production editor."""
import sys
import bpy

path = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
assert bpy.ops.import_scene.gltf(filepath=path) == {'FINISHED'}
scene = bpy.context.scene
mesh, = [obj for obj in scene.objects if obj.type == 'MESH']
rig, = [obj for obj in scene.objects if obj.type == 'ARMATURE']
assert len(rig.data.bones) == 5
assert mesh.find_armature() == rig
assert mesh.data.uv_layers
assert any(node.type == 'TEX_IMAGE' and node.image and node.image.size[0] > 1
           for material in mesh.data.materials for node in material.node_tree.nodes)


def points(frame):
    scene.frame_set(frame)
    obj = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    data = obj.to_mesh()
    try:
        return [obj.matrix_world @ vertex.co for vertex in data.vertices]
    finally:
        obj.to_mesh_clear()


rest = points(0)
height = max(p.z for p in rest) - min(p.z for p in rest)
assert abs(height - 2.8) < 0.005, height
bent = points(round(scene.render.fps / scene.render.fps_base))
assert max((b - a).length for a, b in zip(rest, bent)) > 0.05
print('Blender verified size, embedded texture, skin and motion', path)
