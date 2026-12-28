# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Sketo
#
# This program is free software: you can redistribute it and/or modify it under the terms of the
# GNU General Public License as published by the Free Software Foundation, either version 3 of the
# License, or (at your option) any later version. It comes with no warranty. See COPYING.txt.
"""Turns a folder of plain data (scene.json and its buffers) into pictures, with Blender.

It knows nothing about what it draws: every shape, color, light and movement is in the data, one
value per frame. Run it with the bpy package or with the Blender app:

    python player.py <scene folder> --out <frames folder> [--frames 0,24,48] [--scale 0.5] [--samples 24]
    blender -b --factory-startup -P player.py -- <the same>
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Euler, Vector


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c]


def at(track, n):
    """A track is a value that never changes, or {"f": [one value per frame]}."""
    if isinstance(track, dict) and "f" in track:
        f = track["f"]
        return f[min(n, len(f) - 1)]
    return track


def moves(track):
    return isinstance(track, dict) and "f" in track


class Player:
    def __init__(self, folder):
        self.folder = folder
        with open(os.path.join(folder, "scene.json"), encoding="utf-8") as f:
            self.data = json.load(f)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene
        self.images, self.materials, self.objects, self.each = {}, {}, {}, []
        self.world()
        for name, m in self.data.get("materials", {}).items():
            self.materials[name] = self.material(name, m)
        for i, o in enumerate(self.data["objects"]):
            self.add(o, o.get("id") or f"o{i}")
        for l in self.data.get("lights", []):
            self.light(l)
        self.camera()

    # ---- files

    def raw(self, name, kind):
        return np.fromfile(os.path.join(self.folder, name), kind)

    def image(self, name, color=True):
        key = (name, color)
        if key not in self.images:
            img = bpy.data.images.load(os.path.join(self.folder, name), check_existing=False)
            if not color:
                img.colorspace_settings.name = "Non-Color"
            self.images[key] = img
        return self.images[key]

    # ---- light and lens

    def world(self):
        w = self.data.get("world", {"color": "#ffffff", "strength": .5})
        world = bpy.data.worlds.new("world")
        self.scene.world = world
        try:
            world.use_nodes = True
        except AttributeError:
            pass
        back = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")

        def step(n):
            back.inputs[0].default_value = srgb(at(w["color"], n)) + [1]
            back.inputs[1].default_value = at(w["strength"], n)
        step(0)
        if moves(w["color"]) or moves(w["strength"]):
            self.each.append(step)

    def light(self, l):
        kind = l["type"].upper()
        data = bpy.data.lights.new("light", kind)
        if kind == "AREA":
            data.size = l.get("size", 1)
        if kind == "SUN":
            data.angle = l.get("angle", .02)
        if kind in ("POINT", "SPOT"):
            data.shadow_soft_size = l.get("size", .1)
        if kind == "SPOT":
            data.spot_size, data.spot_blend = l.get("cone", .8), l.get("blend", .5)
        edge = l.get("shadow", {})  # thin things throw a stepped shadow unless its edge is sampled again and again
        data.use_shadow_jitter = edge.get("jitter", kind == "SUN")
        data.shadow_filter_radius = edge.get("filter", 1)
        o = bpy.data.objects.new("light", data)
        self.scene.collection.objects.link(o)

        def step(n):
            loc = Vector(at(l["loc"], n))
            o.location = loc
            data.energy = at(l["energy"], n)
            data.color = srgb(at(l.get("color", "#ffffff"), n))
            if kind != "POINT":
                o.rotation_euler = (Vector(at(l.get("look", [0, 0, 0]), n)) - loc).to_track_quat("-Z", "Y").to_euler()
        step(0)
        if any(moves(v) for v in l.values()):
            self.each.append(step)

    def camera(self):
        c = self.data["camera"]
        data = bpy.data.cameras.new("camera")
        data.clip_end = 1000
        o = bpy.data.objects.new("camera", data)
        self.scene.collection.objects.link(o)
        self.scene.camera = o

        def step(n):
            loc = Vector(at(c["loc"], n))
            d = Vector(at(c["look"], n)) - loc
            q = d.to_track_quat("-Z", "Y")
            roll = at(c.get("roll", 0), n)
            o.location = loc
            o.rotation_euler = (q @ Euler((0, 0, roll)).to_quaternion()).to_euler() if roll else q.to_euler()
            data.lens = at(c.get("lens", 50), n)
            stop = at(c.get("fstop", 0), n)
            data.dof.use_dof = bool(stop)
            if stop:
                data.dof.aperture_fstop = stop
                data.dof.focus_distance = at(c["focus"], n) if c.get("focus") is not None else d.length
        self.each.append(step)

    # ---- surfaces

    def material(self, name, m):
        mat = bpy.data.materials.new(name)
        try:
            mat.use_nodes = True
        except AttributeError:
            pass
        t = mat.node_tree
        b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
        new, link = t.nodes.new, t.links.new

        def put(key, value):
            if key in b.inputs:
                b.inputs[key].default_value = value
        put("Roughness", m.get("rough", .8))
        put("Specular IOR Level", m.get("spec", .3))
        put("Metallic", m.get("metal", 0))
        put("Coat Weight", m.get("coat", 0))
        put("Coat Roughness", m.get("coatRough", .1))
        put("Sheen Weight", m.get("sheen", 0))
        put("Sheen Roughness", m.get("sheenRough", .4))
        if m.get("soft"):  # wax, skin, leaves: light goes in and comes out again nearby
            put("Subsurface Weight", m["soft"].get("weight", .3))
            put("Subsurface Scale", m["soft"].get("scale", .05))
            put("Subsurface Radius", [max(v, .05) for v in srgb(m["soft"].get("color", "#ff7755"))])
        coords = None
        if m.get("map"):
            tc, mp = new("ShaderNodeTexCoord"), new("ShaderNodeMapping")
            s = m["map"].get("scale", 1)
            mp.inputs["Scale"].default_value = s if isinstance(s, list) else (s, s, s)
            link(tc.outputs["Object" if m["map"].get("by") == "object" else "UV"], mp.inputs[0])
            coords = mp.outputs[0]

        def picture(file, color=True):
            n = new("ShaderNodeTexImage")
            n.image = self.image(file, color)
            if coords:
                link(coords, n.inputs[0])
            return n
        out = None
        if m.get("image"):
            out = picture(m["image"]).outputs[0]
            if m.get("over"):  # a second picture, let in by a track or shown where a third one is white
                mix = new("ShaderNodeMix")
                mix.data_type = "RGBA"
                fac = next(i for i in mix.inputs if i.name == "Factor" and i.type == "VALUE")
                a, z = [i for i in mix.inputs if i.type == "RGBA"][:2]
                link(out, a)
                link(picture(m["over"]["image"]).outputs[0], z)
                out = next(o for o in mix.outputs if o.type == "RGBA")

                amount = fac
                if m["over"].get("mask"):  # dark places of the mask come first: (amount * (1 + soft) - mask) / soft
                    soft = max(m["over"].get("soft", .08), 1e-3)
                    level, part = new("ShaderNodeMath"), new("ShaderNodeMath")
                    level.operation, part.operation, part.use_clamp = "SUBTRACT", "DIVIDE", True
                    part.inputs[1].default_value = soft
                    link(picture(m["over"]["mask"], False).outputs[0], level.inputs[1])
                    link(level.outputs[0], part.inputs[0])
                    link(part.outputs[0], fac)
                    amount = level.inputs[0]

                def step(n):
                    a = at(m["over"]["amount"], n)
                    amount.default_value = a * (1 + soft) if m["over"].get("mask") else a
                step(0)
                self.each.append(step)
        else:
            rgb = new("ShaderNodeRGB")

            def step(n):
                rgb.outputs[0].default_value = srgb(at(m["color"], n)) + [1]
            step(0)
            if moves(m["color"]):
                self.each.append(step)
            out = rgb.outputs[0]
        if m.get("vary"):  # no two inches of anything real are the same shade
            tex, rng, hsv = new("ShaderNodeTexNoise"), new("ShaderNodeMapRange"), new("ShaderNodeHueSaturation")
            tex.inputs["Scale"].default_value = m["vary"].get("scale", 9)
            a = m["vary"].get("amount", .2)
            for key, v in (("From Min", .3), ("From Max", .7), ("To Min", 1 - a), ("To Max", 1 + a)):
                rng.inputs[key].default_value = v
            link(tex.outputs[0], rng.inputs[0])
            link(rng.outputs[0], hsv.inputs["Value"])
            link(out, hsv.inputs["Color"])
            out = hsv.outputs[0]
        link(out, b.inputs["Base Color"])
        if m.get("alpha"):  # a cut-out: the picture's own light and dark
            link(picture(m["alpha"], False).outputs[0], b.inputs["Alpha"])
        normal = None
        for key in ("bump", "height"):
            if not m.get(key):
                continue
            k = new("ShaderNodeBump")
            k.inputs["Strength"].default_value = m[key].get("strength", .3)
            k.inputs["Distance"].default_value = m[key].get("distance", .01)
            if key == "bump":
                tex = new("ShaderNodeTexNoise")
                tex.inputs["Scale"].default_value = m[key].get("scale", 60)
                link(tex.outputs[0], k.inputs["Height"])
            else:
                link(picture(m[key]["image"], False).outputs[0], k.inputs["Height"])
            if normal:
                link(normal, k.inputs["Normal"])
            normal = k.outputs[0]
        if normal:
            link(normal, b.inputs["Normal"])
        if m.get("glow"):
            if m["glow"].get("image"):  # in its own colors: paper in the shade gets lighter, the print on it stays dark
                link(out, b.inputs["Emission Color"])
            else:
                put("Emission Color", srgb(m["glow"].get("color", "#ffffff")) + [1])

            def step(n):
                put("Emission Strength", at(m["glow"]["strength"], n))
            step(0)
            if moves(m["glow"]["strength"]):
                self.each.append(step)
        return mat

    # ---- things

    def add(self, o, name):
        kind = o["kind"]
        thing = getattr(self, "make_" + kind)(o, name)
        self.objects[name] = thing
        if o.get("parent"):
            thing.parent = self.objects[o["parent"]]
        if o.get("bevel"):
            w = thing.modifiers.new("bevel", "BEVEL")
            w.width, w.segments, w.limit_method = o["bevel"], 3, "ANGLE"
        if o.get("solid"):
            w = thing.modifiers.new("solid", "SOLIDIFY")
            w.thickness, w.offset = o["solid"], -1
        if o.get("camera") is False:
            thing.visible_camera = False
        if o.get("shadow") is False:
            thing.visible_shadow = False
        spec = [(k, o[k]) for k in ("loc", "rot", "scale", "show") if k in o]

        def put(n, only_moving):
            for k, track in spec:
                if only_moving and not moves(track):
                    continue
                v = at(track, n)
                if k == "loc":
                    thing.location = v
                elif k == "rot":
                    thing.rotation_euler = v
                elif k == "scale":
                    thing.scale = v if isinstance(v, list) else (v, v, v)
                else:
                    for x in [thing, *thing.children_recursive]:
                        x.hide_render = not v
        put(0, False)
        if any(moves(t) for _, t in spec):
            self.each.append(lambda n: put(n, True))

    def link(self, name, data, o):
        thing = bpy.data.objects.new(name, data)
        self.scene.collection.objects.link(thing)
        if data is not None and o.get("material"):
            data.materials.append(self.materials[o["material"]])
        return thing

    def make_group(self, o, name):
        return self.link(name, None, o)

    def make_mesh(self, o, name):
        v = self.raw(o["verts"], "<f4").reshape(-1, 3)
        me = bpy.data.meshes.new(name)
        if o.get("grid"):
            nx, ny = o["grid"]
            i = np.arange(nx * ny).reshape(ny, nx)
            f = np.stack([i[1:, :-1], i[1:, 1:], i[:-1, 1:], i[:-1, :-1]], -1).reshape(-1, 4)
        else:
            f = self.raw(o["faces"], "<u4").reshape(-1, o.get("sides", 3))
        sides = f.shape[1]
        me.vertices.add(len(v))
        me.vertices.foreach_set("co", v.ravel())
        me.loops.add(f.size)
        me.loops.foreach_set("vertex_index", f.ravel().astype(np.int32))
        me.polygons.add(len(f))
        me.polygons.foreach_set("loop_start", np.arange(0, f.size, sides, dtype=np.int32))
        me.update(calc_edges=True)
        if o.get("grid"):
            a, z = np.meshgrid(np.linspace(0, 1, nx), np.linspace(1, 0, ny))
            uv = np.stack([a.ravel(), z.ravel()], -1)
        else:
            uv = self.raw(o["uv"], "<f4").reshape(-1, 2) if o.get("uv") else None
        if uv is not None:
            me.uv_layers.new().data.foreach_set("uv", uv[f.ravel()].ravel().astype(np.float32))
        if o.get("smooth", True):
            me.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
        thing = self.link(name, me, o)
        for k, s in enumerate(o.get("shapes", [])):  # the same mesh in other positions: a bent flap, a flat map
            if k == 0:
                thing.shape_key_add(name="rest")
            key = thing.shape_key_add(name=f"s{k}")
            key.data.foreach_set("co", self.raw(s["verts"], "<f4"))
            key.slider_min, key.slider_max = -2, 2

            def step(n, key=key, s=s):
                v = at(s["amount"], n)
                if abs(key.value - v) > 1e-7:  # setting it at all has the whole mesh worked out again
                    key.value = v
            step(0)
            self.each.append(step)
        return thing

    def make_slab(self, o, name):
        """A flat outline with a thickness: card, a flap, a tag."""
        p, h, n = o["outline"], o["thick"], len(o["outline"])
        me = bpy.data.meshes.new(name)
        me.from_pydata([(x, y, 0) for x, y in p] + [(x, y, h) for x, y in p], [], [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)])
        xs, ys = [q[0] for q in p], [q[1] for q in p]
        w, d = max(xs) - min(xs), max(ys) - min(ys)
        uv = me.uv_layers.new()
        for loop in me.loops:
            x, y, _ = me.vertices[loop.vertex_index].co
            uv.data[loop.index].uv = ((x - min(xs)) / w, (y - min(ys)) / d)
        return self.link(name, me, o)

    def make_box(self, o, name):
        x, y, z = [v / 2 for v in o["size"]]
        return self.make_slab({**o, "outline": [[-x, -y], [x, -y], [x, y], [-x, y]], "thick": z * 2}, name)

    def make_plane(self, o, name):
        x, y = [v / 2 for v in o["size"]]
        me = bpy.data.meshes.new(name)
        me.from_pydata([(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0)], [], [(0, 1, 2, 3)])
        me.uv_layers.new().data.foreach_set("uv", [0, 0, 1, 0, 1, 1, 0, 1])
        return self.link(name, me, o)

    def primitive(self, op, o, name, **kw):
        op(**kw)
        thing = bpy.context.object
        bpy.ops.object.shade_smooth()
        thing.name = name
        if o.get("material"):
            thing.data.materials.append(self.materials[o["material"]])
        return thing

    def make_ball(self, o, name):
        return self.primitive(bpy.ops.mesh.primitive_uv_sphere_add, o, name, radius=o["radius"], segments=48, ring_count=24)

    def make_rod(self, o, name):
        """Stands on its own foot, along z; `top` is its other radius."""
        h = o["length"]
        bpy.ops.mesh.primitive_cone_add(radius1=o["radius"], radius2=o.get("top", o["radius"]), depth=h, vertices=40)
        thing = bpy.context.object
        thing.data.transform(__import__("mathutils").Matrix.Translation((0, 0, h / 2)))
        for p in thing.data.polygons:
            p.use_smooth = len(p.vertices) == 4 or abs(p.normal.z) < .9
        thing.name = name
        if o.get("material"):
            thing.data.materials.append(self.materials[o["material"]])
        return thing

    def make_strands(self, o, name):
        """Threads, lines and cords. Each one grows from its first point to its last in its own time.
        meta: [material, first point, points, radius, start frame, frames to grow, thin ends 0-1] a strand."""
        root = self.link(name, None, {})
        pts = self.raw(o["points"], "<f4").reshape(-1, 3)
        meta = self.raw(o["meta"], "<f4").reshape(-1, 7)
        order = np.lexsort((meta[:, 4], meta[:, 0]))
        parts, size = [], o.get("chunk", 220)
        for m in np.unique(meta[:, 0]):  # small bundles, so a frame only rebuilds what is moving
            rows = [i for i in order if meta[i, 0] == m]
            parts += [(int(m), rows[k:k + size]) for k in range(0, len(rows), size)]
        for m, rows in parts:
            c = bpy.data.curves.new(name, "CURVE")
            c.dimensions, c.bevel_depth, c.bevel_resolution = "3D", 1, o.get("round", 1)
            c.use_fill_caps = o.get("caps", False)
            thing = bpy.data.objects.new(name, c)
            self.scene.collection.objects.link(thing)
            thing.parent = root
            c.materials.append(self.materials[o["materials"][m]])
            strands = []
            for i in rows:
                _, first, count, radius, t0, dur, thin = meta[i]
                p = pts[int(first):int(first) + int(count)]
                s = c.splines.new("POLY")
                s.points.add(len(p) - 1)
                s.use_smooth = True
                seg = np.linalg.norm(np.diff(p, axis=0), axis=1)
                along = np.concatenate([[0], np.cumsum(seg)])
                along = along / max(along[-1], 1e-9)
                r = radius * (1 - thin + thin * np.sqrt(np.sin(np.pi * np.clip(along, 0, 1)).clip(0)))
                strands.append([s, p, along, r, t0, max(dur, 1e-6), None])

            def step(n, strands=strands, thing=thing):
                any_seen = False
                for q in strands:
                    s, p, along, r, t0, dur, was = q
                    g = min(1., max(0., (n - t0) / dur))
                    any_seen = any_seen or g > 0
                    if g == was:
                        continue
                    q[6] = g
                    co = np.ones((len(p), 4), np.float32)
                    if g >= 1:
                        co[:, :3], rad = p, r
                    elif g <= 0:
                        co[:, :3], rad = p[0], np.zeros(len(p))
                    else:
                        u = np.minimum(along, g)
                        for k in range(3):
                            co[:, k] = np.interp(u, along, p[:, k])
                        rad = np.interp(u, along, r)
                    s.points.foreach_set("co", co.ravel())
                    s.points.foreach_set("radius", rad.astype(np.float32))
                thing.hide_render = not any_seen
                thing.data.update_tag()
            self.each.append(step)
        return root

    def make_copies(self, o, name):
        """Many of one small thing, each popping up in its own time.
        meta: [material, x, y, z, turn x, turn y, turn z, size, start frame, frames to grow] a copy."""
        root = self.link(name, None, {})
        meta = self.raw(o["meta"], "<f4").reshape(-1, 10)
        base = o["of"]
        if base["kind"] == "ring":
            bpy.ops.mesh.primitive_torus_add(major_radius=base["major"], minor_radius=base["minor"], major_segments=16, minor_segments=9)
        else:
            bpy.ops.mesh.primitive_uv_sphere_add(radius=base.get("radius", 1), segments=20, ring_count=12)
        bpy.ops.object.shade_smooth()
        first = bpy.context.object
        forms = {}
        for m in np.unique(meta[:, 0]):
            forms[m] = first.data.copy()
            forms[m].materials.append(self.materials[o["materials"][int(m)]])
        bpy.data.objects.remove(first)
        copies = []
        for row in meta:
            thing = bpy.data.objects.new(name, forms[row[0]])
            self.scene.collection.objects.link(thing)
            thing.parent = root
            thing.location, thing.rotation_euler = row[1:4], row[4:7]
            copies.append([thing, float(row[7]), float(row[8]), max(float(row[9]), 1e-6), None])

        def step(n):
            for c in copies:
                g = min(1., max(0., (n - c[2]) / c[3]))
                if g == c[4]:
                    continue
                c[4] = g
                c[0].hide_render = g <= 0
                e = g * g * (3 - 2 * g)
                c[0].scale = (c[1] * max(e, .01),) * 3
        self.each.append(step)
        return root

    # ---- pictures

    def render(self, out, frames, scale, samples):
        s, (w, h) = self.scene, self.data["size"]
        for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
            try:
                s.render.engine = engine
                break
            except TypeError:
                continue
        s.eevee.taa_render_samples = samples or self.data.get("samples", 40)
        for key, v in (("use_raytracing", self.data.get("bounce", True)), ("use_shadows", True)):
            if hasattr(s.eevee, key):
                setattr(s.eevee, key, v)
        s.render.resolution_x, s.render.resolution_y = round(w * scale / 2) * 2, round(h * scale / 2) * 2
        s.render.resolution_percentage = 100
        s.render.use_persistent_data = True
        s.render.image_settings.file_format = "PNG"
        s.render.image_settings.compression = 30
        s.view_settings.view_transform = "Standard"
        s.view_settings.exposure = self.data.get("exposure", 0)
        os.makedirs(out, exist_ok=True)
        for n in frames:
            t = time.time()
            for step in self.each:
                step(n)
            final = os.path.join(out, f"{n:05d}.png")
            half = os.path.join(out, f"half-{n:05d}.png")
            s.render.filepath = half
            bpy.ops.render.render(write_still=True)
            os.replace(half, final)  # a stopped run never leaves half a picture behind
            print(f"@frame {n} {time.time() - t:.2f}", flush=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    p = argparse.ArgumentParser()
    p.add_argument("scene")
    p.add_argument("--out", required=True)
    p.add_argument("--frames", default="all")
    p.add_argument("--scale", type=float, default=1)
    p.add_argument("--samples", type=int, default=0)
    a = p.parse_args(argv)
    t = time.time()
    player = Player(os.path.abspath(a.scene))
    every = range(player.data["frames"])
    frames = every if a.frames == "all" else [int(x) for x in a.frames.split(",") if x != ""]
    print(f"@ready {bpy.app.version_string} {time.time() - t:.2f}", flush=True)
    player.render(os.path.abspath(a.out), frames, a.scale, a.samples)
    print("@done", flush=True)


if __name__ == "__main__":
    main()
