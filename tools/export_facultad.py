"""
Exporta SOLO la facultad (exterior del edificio + interiores) desde el .blend a un .glb para Three.js.

Se descartan las colecciones de entorno (calle, vegetacion, montana/bosque, cielo, camaras):
todo eso se reconstruye de forma procedural en Three.js (src/entities/*).

Ademas escribe `luces.json` con la posicion de las luces interiores para que Three.js
las active por cercania (LightPool).

Uso (PowerShell):
  & "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b "<ruta>\\Facultad_Ingenieria_Sistemas_3D_v3.blend" --python tools/export_facultad.py
"""
import bpy, json, os, sys

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(os.path.dirname(AQUI), "public", "models")
os.makedirs(SALIDA, exist_ok=True)

DESCARTAR = ("20_", "21_", "22_", "30_", "31_")


def coleccion_descartable(c):
    return c.name.startswith(DESCARTAR)


def todas(col):
    yield col
    for h in col.children:
        yield from todas(h)


# 1) luces interiores -> JSON (Blender Z-up -> glTF/Three Y-up: x, z, -y)
luces = []
for ob in bpy.data.objects:
    if ob.type == 'LIGHT' and ob.data.type == 'POINT':
        x, y, z = ob.matrix_world.translation
        luces.append({
            "nombre": ob.name.replace("_Luz", ""),
            "pos": [round(x, 3), round(z, 3), round(-y, 3)],
            "energia": round(ob.data.energy, 2),
            "color": [round(c, 3) for c in ob.data.color],
        })
with open(os.path.join(SALIDA, "luces.json"), "w", encoding="utf-8") as f:
    json.dump(luces, f, ensure_ascii=False, indent=1)
print("luces:", len(luces))

# 2) borrar entorno
borrar = set()
for c in todas(bpy.context.scene.collection):
    if coleccion_descartable(c):
        for ob in c.objects:
            borrar.add(ob)
for ob in borrar:
    bpy.data.objects.remove(ob, do_unlink=True)
for ob in [o for o in bpy.data.objects if o.type in {'CAMERA', 'LIGHT'}]:
    bpy.data.objects.remove(ob, do_unlink=True)

# 3) informe de materiales (para afinarlos en Three.js)
for m in bpy.data.materials:
    if m.users == 0:
        continue
    em = 0
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                try:
                    em = max(em, n.inputs['Emission Strength'].default_value)
                except Exception:
                    pass
            if n.type == 'EMISSION':
                em = max(em, n.inputs['Strength'].default_value)
    print("MAT", m.name, "users", m.users, "emision", round(em, 2))

# 4) exportar
glb = os.path.join(SALIDA, "facultad.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_lights=False, export_cameras=False,
                          export_apply=True, use_visible=True, export_image_format='AUTO')
print("GLB:", glb, os.path.getsize(glb) // 1024, "KB")
