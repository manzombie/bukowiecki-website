/* mesh-worker.js — builds cave surface chunks off the main thread.
 * init {levelId, voxel, detail} rebuilds the same World from the same level
 * data; each {id, list} is then answered with {id, chunks} (typed arrays are
 * transferred, not copied). The queue itself lives in main.js. */

import { prepareLevel, buildWorld } from "../core/levelgraph.js";
import { meshChunk } from "../core/mesher.js?v=6";
import { LEVELS } from "../levels/index.js";

let ready, opt;
self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.levelId) { opt = { voxel: m.voxel, detail: m.detail }; ready = LEVELS[m.levelId]().then((def) => buildWorld(prepareLevel(def))); return; }
    const world = await ready, chunks = [], transfer = [];
    for (const o of m.list) {
      const c = meshChunk(world, ...o, opt);
      if (c) { chunks.push(c); transfer.push(c.positions.buffer, c.normals.buffer, c.colors.buffer, c.aux.buffer, c.indices.buffer); }
    }
    self.postMessage({ id: m.id, chunks }, transfer);
  } catch (err) { self.postMessage({ id: m.id, error: String(err && err.message || err) }); }
};
