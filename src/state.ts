import { bikes, paints } from './data';

export type Route = 'GARAGE' | 'BIKE_GALLERY' | 'BIKE_FINISH';
export type Model = 'car' | 'bike';
export const hashes: Record<Route, string> = {
  GARAGE: '#garage', BIKE_GALLERY: '#halven/paint', BIKE_FINISH: '#halven/finish',
};
export const carStudio = './car-configurator.html#colours';
export const readRoute = (): Route =>
  (Object.keys(hashes) as Route[]).find((route) => hashes[route] === location.hash) ?? 'GARAGE';

interface Build { model: Model; bike: number }
const key = 'vanta-garage-v1';

function readGarage(): Build {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') ?? {};
    return {
      model: saved.model === 'bike' ? 'bike' : 'car',
      bike: Number.isInteger(saved.bike) && saved.bike >= 0 && saved.bike < bikes.length ? saved.bike : 0,
    };
  } catch { return { model: 'car', bike: 0 }; }
}
export function carPaint() {
  try {
    const saved = JSON.parse(localStorage.getItem('vanta-r-config-v1') ?? '{}') ?? {};
    const index = saved.colour;
    return Number.isInteger(index) && index >= 0 && index < paints.length ? Number(index) : 0;
  } catch { return 0; }
}

export const build = readGarage();
export function setBuild(next: Partial<Build>) {
  Object.assign(build, next);
  try { localStorage.setItem(key, JSON.stringify(build)); } catch { /* The session still works. */ }
}
export const wrap = (value: number, size: number) => ((value % size) + size) % size;
