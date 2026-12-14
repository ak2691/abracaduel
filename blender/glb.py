"""Makes an exported .glb smaller."""
import json
import os
import struct


def shrink(path):
    """Normals, colours, weights and joints as bytes (KHR_mesh_quantization, which three.js reads itself): about half the size."""
    with open(path, "rb") as f:
        raw = f.read()
    n = struct.unpack_from("<I", raw, 12)[0]
    g = json.loads(raw[20:20 + n])
    blob = raw[20 + n + 8:]
    size = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
    width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
    letter = {5120: "b", 5121: "B", 5122: "h", 5123: "H", 5125: "I", 5126: "f"}
    top = {5121: 255, 5123: 65535, 5126: 1}
    use = {}
    for m in g["meshes"]:
        for p in m["primitives"]:
            for k, a in p["attributes"].items():
                use[a] = k
            for t in p.get("targets", []):
                for k, a in t.items():
                    use[a] = "T" + k
    out, views = bytearray(), []
    for i, a in enumerate(g["accessors"]):
        v = g["bufferViews"][a["bufferView"]]
        w, ct = width[a["type"]], a["componentType"]
        at = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        assert "byteStride" not in v or v["byteStride"] == w * size[ct]
        vals = struct.unpack_from(f"<{a['count'] * w}{letter[ct]}", blob, at)
        kind, stride = use.get(i, ""), None
        if kind in ("NORMAL", "TNORMAL"):
            rows = [(*[round(max(-1, min(1, x)) * 127) for x in vals[j:j + 3]], 0) for j in range(0, len(vals), 3)]
            data, stride = struct.pack(f"<{len(rows) * 4}b", *[x for r in rows for x in r]), 4
            a.update(componentType=5120, normalized=True)
        elif kind.startswith(("COLOR", "WEIGHTS")):
            q = [round(max(0, min(1, x / top[ct])) * (65535 if kind[0] == "C" else 255)) for x in vals]
            if kind[0] == "W":  # each vertex's weights still have to add up to exactly 1
                for j in range(0, len(q), 4):
                    big = max(range(j, j + 4), key=lambda z: q[z])
                    q[big] += 255 - sum(q[j:j + 4])
            data = struct.pack(f"<{len(q)}{'H' if kind[0] == 'C' else 'B'}", *q)
            a.update(componentType=5123 if kind[0] == "C" else 5121, normalized=True)
        else:
            data = struct.pack(f"<{len(vals)}{letter[ct]}", *vals)
        for k in ("min", "max"):
            if kind in ("NORMAL", "TNORMAL"):
                a.pop(k, None)
        while len(out) % 4:
            out.append(0)
        nv = {"buffer": 0, "byteOffset": len(out), "byteLength": len(data)}
        if stride:
            nv["byteStride"] = stride
        if "target" in v:
            nv["target"] = v["target"]
        views.append(nv)
        out += data
        a["bufferView"] = i
        a.pop("byteOffset", None)
    while len(out) % 4:
        out.append(0)
    g["bufferViews"] = views
    g["buffers"] = [{"byteLength": len(out)}]
    for k in ("extensionsUsed", "extensionsRequired"):
        g[k] = sorted({*g.get(k, []), "KHR_mesh_quantization"})
    js = json.dumps(g, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(out), 0x004E4942) + out)
    return len(raw), os.path.getsize(path)
