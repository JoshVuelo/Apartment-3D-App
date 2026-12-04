import { useEffect, useRef, useState } from 'react';
import { Viewer, Item } from './viewer';

const KEY = 'apartment3d.layout.v1';
const uid = () => Math.random().toString(36).slice(2, 9);

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const v = useRef<Viewer>();
  const [items, setItems] = useState<Item[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [msg, setMsg] = useState('Loading room…');
  const [link, setLink] = useState('');
  const [f, setF] = useState({ name: '', w: '', d: '', h: '', cm: true, imageUrl: '', note: '' });

  useEffect(() => {
    const viewer = new Viewer(host.current!); v.current = viewer;
    viewer.onSelect = setSel;
    viewer.onChange = () => setItems([...viewer.items.values()]);
    viewer.loadRoom().then(async () => {
      setMsg('');
      const saved = localStorage.getItem(KEY);
      if (saved) for (const it of JSON.parse(saved) as Item[]) await viewer.addItem(it);
      viewer.select(null);
    }).catch((e) => setMsg('Room failed to load: ' + e));
  }, []);

  const set = (k: string, val: string | boolean) => setF((p) => ({ ...p, [k]: val }));

  async function readLink() {
    setMsg('Reading product page…');
    try {
      const r = await fetch('/.netlify/functions/product?url=' + encodeURIComponent(link));
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || r.status);
      setF((p) => ({ ...p, name: j.title || p.name, imageUrl: j.image || p.imageUrl,
        w: j.w ?? p.w, d: j.d ?? p.d, h: j.h ?? p.h, cm: true }));
      setMsg(j.w ? 'Filled from link (cm). Check the sizes.' : 'Got picture/title, but no sizes found. Type them in.');
    } catch (e) { setMsg('Could not read link (' + e + '). Enter details manually.'); }
  }

  async function add(generate: boolean) {
    const k = f.cm ? 0.01 : 1;
    const w = +f.w * k, d = +f.d * k, h = +f.h * k;
    if (!(w > 0 && d > 0 && h > 0)) return setMsg('Enter width, depth and height.');
    const it: Item = { id: uid(), name: f.name || 'Item', w, d, h, imageUrl: f.imageUrl || undefined, x: 0, y: 0, z: 0, rotY: 0 };
    if (generate) {
      if (!f.imageUrl) return setMsg('Need a picture URL to generate 3D.');
      setMsg('Generating 3D model (can take ~30–60 s)…');
      try {
        const r = await fetch('/.netlify/functions/to3d', { method: 'POST', body: JSON.stringify({ imageUrl: f.imageUrl, prompt: f.name }) });
        const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status);
        it.glbUrl = j.glbUrl;
      } catch (e) { setMsg('3D generation failed (' + e + '); using a box with the picture instead.'); }
    }
    await v.current!.addItem(it, f.note);
    if (!it.glbUrl && generate) return; else setMsg('');
  }

  const save = () => { localStorage.setItem(KEY, JSON.stringify(items)); setMsg('Saved in this browser.'); };
  const exportJson = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' }));
    a.download = 'layout.json'; a.click();
  };

  return (
    <div className="app">
      <div className="side">
        <h2 style={{ margin: 0 }}>Apartment 3D</h2>
        {msg && <div className="msg">{msg}</div>}
        <h3>1 · Product</h3>
        <input placeholder="Product link (optional)" value={link} onChange={(e) => setLink(e.target.value)} />
        <button className="sec" onClick={readLink} disabled={!link}>Read link</button>
        <input placeholder="Name" value={f.name} onChange={(e) => set('name', e.target.value)} />
        <input placeholder="Picture URL" value={f.imageUrl} onChange={(e) => set('imageUrl', e.target.value)} />
        <div className="row">
          <input placeholder="W" value={f.w} onChange={(e) => set('w', e.target.value)} />
          <input placeholder="D" value={f.d} onChange={(e) => set('d', e.target.value)} />
          <input placeholder="H" value={f.h} onChange={(e) => set('h', e.target.value)} />
          <select value={f.cm ? 'cm' : 'm'} onChange={(e) => set('cm', e.target.value === 'cm')}><option>cm</option><option>m</option></select>
        </div>
        <h3>2 · Where</h3>
        <textarea rows={2} placeholder='e.g. "against the left wall, back corner"' value={f.note} onChange={(e) => set('note', e.target.value)} />
        <button onClick={() => add(false)}>Add as box</button>
        <button onClick={() => add(true)}>Add with generated 3D model</button>
        <h3>Items</h3>
        {items.map((it) => (
          <div key={it.id} className={'item' + (sel === it.id ? ' sel' : '')} onClick={() => v.current!.select(it.id)}>
            {it.name} · {(it.w * 100).toFixed(0)}×{(it.d * 100).toFixed(0)}×{(it.h * 100).toFixed(0)} cm
            {sel === it.id && (
              <div className="row">
                <button className="sec" onClick={() => v.current!.rotate(it.id, -45)}>⟲ 45°</button>
                <button className="sec" onClick={() => v.current!.rotate(it.id, 45)}>⟳ 45°</button>
                <button className="sec" onClick={() => v.current!.remove(it.id)}>Delete</button>
              </div>)}
          </div>))}
        <h3>Layout</h3>
        <div className="row"><button onClick={save}>Save</button><button className="sec" onClick={exportJson}>Export</button></div>
      </div>
      <div className="view" ref={host} />
    </div>
  );
}
