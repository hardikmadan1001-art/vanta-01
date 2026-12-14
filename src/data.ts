import sources from './sources.json';

export const media = (path: string) => import.meta.env.BASE_URL + 'media/' + path;
export const basePrice = 189_000;
export const paints = [
  { key: 'crimson', name: 'Crimson', color: '#c82230', tint: '#7c101b', price: 0 },
  { key: 'ember', name: 'Ember', color: '#e36736', tint: '#7c391d', price: 1800 },
  { key: 'carbon', name: 'Carbon', color: '#35373a', tint: '#434b54', price: 1200 },
  { key: 'bone', name: 'Bone', color: '#e0d8c8', tint: '#817560', price: 2100 },
] as const;
export const wheels = [
  { name: 'Aero Spoke', detail: 'Forged alloy', price: 0 },
  { name: 'Track Mesh', detail: 'Lightweight forged alloy', price: 3600 },
  { name: 'Turbine', detail: 'Directional forged alloy', price: 2900 },
] as const;
export const trims = [
  { key: 'carbon', name: 'Carbon Fibre Racing Buckets', price: 0 },
  { key: 'leather', name: 'Leather Sport Seats', price: 2700 },
  { key: 'alcantara', name: 'Alcantara Track Package', price: 4800 },
  { key: 'nappa', name: 'Nappa Leather Luxury Seats', price: 5400 },
  { key: 'mix', name: 'Leather + Alcantara Performance Trim', price: 4300 },
] as const;
export const bikes = [
  { name: 'Magenta Satin', color: '#782956', rgb: [120, 41, 86], crop: [92, 122, 1749, 992] },
  { name: 'Deep Sapphire', color: '#033878', rgb: [3, 56, 120], crop: [1972, 121, 3636, 996] },
  { name: 'Cocoa Copper', color: '#593429', rgb: [89, 52, 41], crop: [91, 1113, 1748, 1992] },
  { name: 'Violet Pearl', color: '#5b44a7', rgb: [91, 68, 167], crop: [1970, 1111, 3636, 1991] },
] as const;
export type Source = keyof typeof sources;

export function sourceUrls(key: Source) {
  const original = sources[key];
  return [
    'https://images.higgs.ai/?default=1&output=webp&url=' + encodeURIComponent(original.url) + '&w=' + original.width + '&q=85',
    original.url,
  ];
}

const images = new Map<string, Promise<HTMLImageElement>>();
function image(url: string) {
  const cached = images.get(url);
  if (cached) return cached;
  const loaded = new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    const timeout = window.setTimeout(() => fail(), 4000);
    function fail() {
      clearTimeout(timeout);
      reject(new Error('Image unavailable: ' + url));
    }
    element.crossOrigin = 'anonymous';
    element.decoding = 'async';
    element.onerror = fail;
    element.onload = async () => {
      try {
        if (element.decode) await element.decode();
        clearTimeout(timeout);
        resolve(element);
      } catch {
        fail();
      }
    };
    element.src = url;
  });
  images.set(url, loaded);
  void loaded.catch(() => images.delete(url));
  return loaded;
}

async function loadFrom(urls: string[]) {
  for (const url of urls) {
    try { return await image(url); } catch { /* Try the next source. */ }
  }
  throw new Error('The supplied artwork could not be loaded.');
}

export const plate = (local: string, source?: Source) =>
  loadFrom([media(local), ...(source ? sourceUrls(source) : [])]);

const croppedBikes = new Map<number, Promise<HTMLImageElement>>();
export function bikePlate(index: number) {
  const cached = croppedBikes.get(index);
  if (cached) return cached;
  const loaded = plate('bike-' + index + '.webp').catch(async () => {
    const sheet = await loadFrom(sourceUrls('four-paint-bike-sheet'));
    const [left, top, right, bottom] = bikes[index].crop;
    const scale = sheet.naturalWidth / 3840;
    const canvas = document.createElement('canvas');
    canvas.width = right - left;
    canvas.height = bottom - top;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to crop the bike photograph.');
    ctx.drawImage(sheet, left * scale, top * scale, canvas.width * scale, canvas.height * scale, 0, 0, canvas.width, canvas.height);
    return image(canvas.toDataURL('image/png'));
  });
  croppedBikes.set(index, loaded);
  void loaded.catch(() => croppedBikes.delete(index));
  return loaded;
}

export function sidePlate(index: number, garage = false) {
  const key = paints[index].key;
  return plate((garage ? 'garage-' : 'side-') + key + '.webp', `side-${key}`);
}
export const cabinPlate = (index: number) => plate('interior-' + trims[index].key + '.webp', `interior-${trims[index].key}`);
export const topPlate = (index: number) => plate('top-' + paints[index].key + '.webp', `top-${paints[index].key}`);
export const money = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(amount);
