/* mesh-worker.js — builds the cave surface off the main thread.
 * Receives {levelId, voxel, detail, part, parts} (several workers share the
 * job, each taking every parts-th chunk), rebuilds the same World from the same level data, and
 * streams chunk meshes back (transferring the typed arrays, no copies). */

import { prepareLevel, buildWorld } from "../core/levelgraph.js";
import { chunkOrigins, meshChunk } from "../core/mesher.js?v=5";
import { LEVELS } from "../levels/index.js";

self.onmessage = async (ev) => {
  try {
    const def = await LEVELS[ev.data.levelId]();
    const world = buildWorld(prepareLevel(def));
    const { voxel, detail, part = 0, parts = 1 } = ev.data;
    let origins = chunkOrigins(world);
    // mesh near the spawn first so the first frame is complete as early as possible
    const s = def.start.pos;
    origins.sort((a, b) => Math.hypot(a[0] + 8 - s[0], a[1] + 8 - s[1], a[2] + 8 - s[2]) - Math.hypot(b[0] + 8 - s[0], b[1] + 8 - s[1], b[2] + 8 - s[2]));
    const total = origins.length;
    origins = origins.filter((_, i) => i % parts === part);
    let batch = [], transfer = [], last = 0;
    const flush = (done, i) => {
      self.postMessage({ type: "chunks", chunks: batch, did: i - last, total }, transfer);
      last = i;
      batch = []; transfer = [];
    };
    for (let i = 0; i < origins.length; i++) {
      const m = meshChunk(world, ...origins[i], { voxel, detail });
      if (m) { batch.push(m); transfer.push(m.positions.buffer, m.normals.buffer, m.colors.buffer, m.aux.buffer, m.indices.buffer); }
      if (batch.length >= 12 || i === origins.length - 1) flush(false, i + 1);
    }
    self.postMessage({ type: "done" });
  } catch (err) {
    self.postMessage({ type: "error", message: String(err && err.message || err) });
  }
};
