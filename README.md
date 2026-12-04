# Apartment 3D

Browser app: loads a Polycam scan of the room (`public/room/`), lets you add furniture by product link or manual size, place it with a short text note, and drag it around.

```
npm install
npm run dev
```

Netlify env vars: `FAL_KEY` (only for "generated 3D model"; ~$0.02/item). Without it, items are boxes with the product picture.

Layouts are saved in the browser (localStorage) and can be exported as JSON. Supabase saving is not wired yet.
