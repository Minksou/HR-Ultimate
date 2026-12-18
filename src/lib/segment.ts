/**
 * Détection de la personne sur une photo (pour flouter le fond).
 * Tout tourne sur l'appareil : le moteur MediaPipe (WebAssembly) et le
 * modèle sont livrés avec l'application, rien n'est envoyé sur internet.
 */
import loaderUrl from '@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';
import wasmUrl from '@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';
import modelUrl from '../assets/models/selfie_segmenter.tflite?url';
import type { ImageSegmenter } from '@mediapipe/tasks-vision';

// Version d'essai en ligne uniquement (VITE_REMOTE_ML=1) : le moteur est
// téléchargé depuis les serveurs publics de MediaPipe. L'application de bureau
// utilise toujours les fichiers livrés avec elle. Les photos ne sont jamais envoyées.
const REMOTE = import.meta.env.VITE_REMOTE_ML === '1';
const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm/';
const files = REMOTE
  ? {
      loader: CDN + 'vision_wasm_internal.js',
      wasm: CDN + 'vision_wasm_internal.wasm',
      model: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
    }
  : { loader: loaderUrl, wasm: wasmUrl, model: modelUrl };

let segmenter: Promise<ImageSegmenter> | null = null;
/** Masques déjà calculés, par fichier : l'aperçu reste fluide quand on change un réglage. */
const cache = new WeakMap<object, OffscreenCanvas>();

function getSegmenter() {
  segmenter ??= (async () => {
    const { ImageSegmenter } = await import('@mediapipe/tasks-vision');
    return ImageSegmenter.createFromOptions(
      { wasmLoaderPath: files.loader, wasmBinaryPath: files.wasm },
      {
        baseOptions: { modelAssetPath: files.model, delegate: 'CPU' },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      },
    );
  })().catch((e) => {
    segmenter = null;
    throw e;
  });
  return segmenter;
}

/**
 * Renvoie un masque (canvas) de la taille de l'image : opaque sur la personne,
 * transparent sur le fond, avec un léger fondu sur les bords.
 */
export async function personMask(img: ImageBitmap): Promise<OffscreenCanvas> {
  const seg = await getSegmenter();
  // Le modèle travaille en 256×256 : inutile de lui donner une image énorme.
  const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  small.getContext('2d')!.drawImage(img, 0, 0, w, h);

  const res = seg.segment(small);
  const masks = res.confidenceMasks ?? [];
  if (!masks.length) throw new Error('Personne non détectée');
  const mw = masks[0].width;
  const mh = masks[0].height;
  // Un seul masque = probabilité « personne » ; s'il y en a plusieurs, le 0 est le fond.
  const bg = masks[0].getAsFloat32Array();
  const data = new ImageData(mw, mh);
  for (let i = 0; i < bg.length; i++) {
    const p = masks.length > 1 ? 1 - bg[i] : bg[i];
    // Contraste léger pour des bords nets sans effet d'escalier
    const a = Math.min(1, Math.max(0, (p - 0.25) / 0.5));
    data.data[i * 4 + 3] = Math.round(a * 255);
  }
  res.close();

  const m = new OffscreenCanvas(mw, mh);
  m.getContext('2d')!.putImageData(data, 0, 0);
  const out = new OffscreenCanvas(img.width, img.height);
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = `blur(${Math.max(1, Math.round(Math.max(img.width, img.height) / 600))}px)`;
  ctx.drawImage(m, 0, 0, img.width, img.height);
  return out;
}

/** Floute le fond derrière la personne. strength : 0 à 1. */
export async function blurBackground(img: ImageBitmap, strength: number, key?: object): Promise<ImageBitmap> {
  let mask = key ? cache.get(key) : undefined;
  if (!mask || mask.width !== img.width || mask.height !== img.height) {
    mask = await personMask(img);
    if (key) cache.set(key, mask);
  }
  const W = img.width;
  const H = img.height;
  const radius = Math.max(2, Math.round((Math.max(W, H) / 100) * (0.6 + strength * 2.4)));
  const m = radius * 3; // marge pour que le flou ne fonce pas les bords

  // 1. Le fond seul (personne retirée), flouté. Les couleurs sont ensuite
  //    « normalisées » : la silhouette ne déteint pas en halo sur le fond.
  const cut = new OffscreenCanvas(W, H);
  const c = cut.getContext('2d')!;
  c.drawImage(img, 0, 0);
  c.globalCompositeOperation = 'destination-out';
  c.drawImage(mask, 0, 0);
  const bg = new OffscreenCanvas(W, H);
  const b = bg.getContext('2d', { willReadFrequently: true })!;
  b.filter = `blur(${radius}px)`;
  b.drawImage(cut, -m, -m, W + 2 * m, H + 2 * m);
  b.filter = 'none';
  const px = b.getImageData(0, 0, W, H);
  const d = px.data;
  for (let i = 3; i < d.length; i += 4) d[i] = Math.min(255, d[i] * 6);
  b.putImageData(px, 0, 0);

  // 2. Base : flou très fort de toute la photo, pour les zones du fond
  //    entièrement cachées par la personne.
  const out = new OffscreenCanvas(W, H);
  const ctx = out.getContext('2d')!;
  ctx.filter = `blur(${radius * 3}px)`;
  ctx.drawImage(cut, -m, -m, W + 2 * m, H + 2 * m);
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'destination-over';
  ctx.filter = `blur(${radius * 3}px)`;
  ctx.drawImage(img, -m, -m, W + 2 * m, H + 2 * m);
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(bg, 0, 0);

  // 3. La personne, nette, par-dessus
  const fg = new OffscreenCanvas(W, H);
  const f = fg.getContext('2d')!;
  f.drawImage(img, 0, 0);
  f.globalCompositeOperation = 'destination-in';
  f.drawImage(mask, 0, 0);
  ctx.drawImage(fg, 0, 0);
  return out.transferToImageBitmap();
}
