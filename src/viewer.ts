import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { parsePlacement } from './placement';

export interface Item {
  id: string; name: string;
  w: number; d: number; h: number; // metres
  imageUrl?: string; glbUrl?: string;
  x: number; y: number; z: number; rotY: number;
}

export class Viewer {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100);
  renderer: THREE.WebGLRenderer;
  orbit: OrbitControls;
  tc: TransformControls;
  room?: THREE.Object3D;
  box = new THREE.Box3();
  nodes = new Map<string, THREE.Object3D>();
  items = new Map<string, Item>();
  onSelect: (id: string | null) => void = () => {};
  onChange: () => void = () => {};
  private ray = new THREE.Raycaster();
  private ptr = new THREE.Vector2();
  private dragging = false;

  constructor(private el: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    el.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color(0x202228);
    this.scene.add(new THREE.AmbientLight(0xffffff, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(3, 6, 2); this.scene.add(sun);
    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.tc = new TransformControls(this.camera, this.renderer.domElement);
    this.tc.setMode('translate');
    this.tc.showY = false; // keep on floor: move in X/Z only
    this.scene.add(this.tc.getHelper());
    this.tc.addEventListener('dragging-changed', (e) => { this.dragging = !!e.value; this.orbit.enabled = !e.value; });
    this.tc.addEventListener('objectChange', () => this.syncFromNode());
    this.renderer.domElement.addEventListener('pointerup', (e) => this.pick(e));
    new ResizeObserver(() => this.resize()).observe(el);
    this.resize();
    this.renderer.setAnimationLoop(() => { this.orbit.update(); this.renderer.render(this.scene, this.camera); });
  }

  private resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  async loadRoom(base = '/room/') {
    const mtl = await new MTLLoader().setPath(base).loadAsync('room.mtl');
    mtl.preload();
    const obj = await new OBJLoader().setMaterials(mtl).setPath(base).loadAsync('room.obj');
    obj.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) (m.material as THREE.Material).side = THREE.FrontSide; });
    this.room = obj; this.scene.add(obj);
    this.box.setFromObject(obj);
    const c = this.box.getCenter(new THREE.Vector3());
    this.orbit.target.copy(c);
    this.camera.position.set(c.x, this.box.max.y + 4, c.z + 6);
    this.orbit.update();
  }

  floorAt(x: number, z: number): number {
    if (!this.room) return this.box.min.y;
    this.ray.set(new THREE.Vector3(x, this.box.min.y + 1.2, z), new THREE.Vector3(0, -1, 0));
    const hit = this.ray.intersectObject(this.room, true)[0];
    return hit ? hit.point.y : this.box.min.y;
  }

  private async buildNode(it: Item): Promise<THREE.Object3D> {
    const g = new THREE.Group();
    if (it.glbUrl) {
      const gltf = await new GLTFLoader().loadAsync(it.glbUrl);
      const m = gltf.scene;
      const b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3());
      const k = Math.min(it.w / s.x, it.h / s.y, it.d / s.z);
      m.scale.setScalar(k);
      const b2 = new THREE.Box3().setFromObject(m), c = b2.getCenter(new THREE.Vector3());
      m.position.set(-c.x, -b2.min.y, -c.z);
      g.add(m);
    } else {
      const mats: THREE.Material[] = Array(6).fill(0).map(() => new THREE.MeshStandardMaterial({ color: 0xc8b89a }));
      if (it.imageUrl) {
        const tex = await new THREE.TextureLoader().loadAsync(it.imageUrl).catch(() => null);
        if (tex) { tex.colorSpace = THREE.SRGBColorSpace; mats[4] = new THREE.MeshStandardMaterial({ map: tex }); }
      }
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(it.w, it.h, it.d), mats);
      mesh.position.y = it.h / 2; // origin at floor
      g.add(mesh);
    }
    g.userData.id = it.id;
    return g;
  }

  async addItem(it: Item, note = '') {
    if (note) {
      const p = parsePlacement(note, this.box, new THREE.Vector3(it.w, it.h, it.d));
      it.x = p.x; it.z = p.z; it.rotY = p.rotY;
    } else if (it.x === 0 && it.z === 0) {
      const c = this.box.getCenter(new THREE.Vector3()); it.x = c.x; it.z = c.z;
    }
    it.y = this.floorAt(it.x, it.z);
    const node = await this.buildNode(it);
    node.position.set(it.x, it.y, it.z); node.rotation.y = it.rotY;
    this.scene.add(node); this.nodes.set(it.id, node); this.items.set(it.id, it);
    this.select(it.id); this.onChange();
  }

  select(id: string | null) {
    if (id && this.nodes.has(id)) this.tc.attach(this.nodes.get(id)!); else this.tc.detach();
    this.onSelect(id);
  }
  get selected() { return (this.tc.object?.userData.id as string) ?? null; }

  private syncFromNode() {
    const n = this.tc.object; if (!n) return;
    const it = this.items.get(n.userData.id)!;
    it.x = n.position.x; it.z = n.position.z;
    it.y = this.floorAt(it.x, it.z); n.position.y = it.y; // snap to floor while dragging
    this.onChange();
  }

  rotate(id: string, deg: number) {
    const n = this.nodes.get(id), it = this.items.get(id); if (!n || !it) return;
    it.rotY += THREE.MathUtils.degToRad(deg); n.rotation.y = it.rotY; this.onChange();
  }
  remove(id: string) {
    const n = this.nodes.get(id); if (!n) return;
    if (this.selected === id) this.select(null);
    this.scene.remove(n); this.nodes.delete(id); this.items.delete(id); this.onChange();
  }

  private pick(e: PointerEvent) {
    if (this.dragging) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ptr, this.camera);
    const hit = this.ray.intersectObjects([...this.nodes.values()], true)[0];
    if (hit) { let o: THREE.Object3D | null = hit.object; while (o && !o.userData.id) o = o.parent; if (o) this.select(o.userData.id); }
  }
}
