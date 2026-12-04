// Turns a short text note into a position/rotation inside the room's bounding box.
import * as THREE from 'three';

export interface Placement { x: number; z: number; rotY: number; }

export function parsePlacement(note: string, box: THREE.Box3, size: THREE.Vector3): Placement {
  const t = note.toLowerCase();
  const c = box.getCenter(new THREE.Vector3());
  const m = 0.05; // gap to wall
  let x = c.x, z = c.z, rotY = 0;
  const has = (...w: string[]) => w.some((k) => t.includes(k));
  const left = has('left'), right = has('right'), back = has('back', 'far'), front = has('front', 'near', 'entrance', 'door');
  // Walls: -X = left, +X = right, -Z = back, +Z = front (relative to the scan's axes; flip in UI if wrong)
  if (left) { x = box.min.x + size.x / 2 + m; rotY = Math.PI / 2; }
  if (right) { x = box.max.x - size.x / 2 - m; rotY = -Math.PI / 2; }
  if (back) { z = box.min.z + size.z / 2 + m; rotY = Math.PI; }
  if (front) { z = box.max.z - size.z / 2 - m; rotY = 0; }
  // Footprint rotates by 90° when against a side wall
  if (left || right) {
    x = left ? box.min.x + size.z / 2 + m : box.max.x - size.z / 2 - m;
  }
  if (has('center', 'middle')) { if (!left && !right) x = c.x; if (!back && !front) z = c.z; }
  return { x, z, rotY };
}
