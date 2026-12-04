// Picture -> GLB through fal.ai SAM 3D Objects (~$0.02 per call). Needs FAL_KEY in Netlify env vars.
export default async (req) => {
  const key = process.env.FAL_KEY;
  if (!key) return Response.json({ error: 'FAL_KEY not set' }, { status: 500 });
  const { imageUrl, prompt } = await req.json();
  const r = await fetch('https://fal.run/fal-ai/sam-3/3d-objects', {
    method: 'POST',
    headers: { Authorization: `Key ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ image_url: imageUrl, prompt: prompt || 'furniture' }),
  });
  const j = await r.json();
  if (!r.ok) return Response.json({ error: j.detail || 'fal error' }, { status: 502 });
  const glbUrl = j.model_glb?.url || j.glb?.url || j.mesh?.url || j.model_mesh?.url;
  if (!glbUrl) return Response.json({ error: 'no GLB in response', keys: Object.keys(j) }, { status: 502 });
  return Response.json({ glbUrl });
};
