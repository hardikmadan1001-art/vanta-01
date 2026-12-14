import './style.css';
import { Bike } from './bike';
import { Garage } from './garage';
import { bikePlate, bikes } from './data';
import { build, carPaint, carStudio, hashes, readRoute, setBuild, type Route } from './state';
import { announce, finishContent, get, message, shell, stage } from './views';

const app = document.querySelector<HTMLElement>('#app')!;
const dialog = document.querySelector<HTMLDialogElement>('#dialog')!;
const legacyCarHashes = new Map([
  ['#vanta/colours', '#colours'], ['#vanta/wheels', '#wheels'],
  ['#vanta/interior', '#interior'], ['#vanta/finish', '#finish'],
]);
const lastPaint = carPaint();
let session = new AbortController();
let route: Route | undefined;
let scene: Garage | Bike | undefined;
let intro = true;
let focusReturn: HTMLElement | undefined;

function sync(next: Route) {
  const old = route;
  route = next;
  app.dataset.route = next;
  session.abort();
  session = new AbortController();
  stage.replaceChildren();
  scene = undefined;
  if (next !== 'GARAGE') setBuild({ model: 'bike' });
  shell(next);
  if (next === 'GARAGE') {
    scene = new Garage(session.signal, intro);
    intro = false;
  } else if (next === 'BIKE_GALLERY') {
    scene = new Bike(session.signal);
  } else {
    stage.innerHTML = finishContent();
    const frame = get('.finish-photo');
    const index = build.bike;
    void bikePlate(index).then((loaded) => {
      if (!frame.isConnected) return;
      const img = loaded.cloneNode() as HTMLImageElement;
      img.alt = 'HalvenMotos in ' + bikes[index].name;
      frame.append(img);
    }).catch(() => {
      if (!frame.isConnected) return;
      frame.textContent = 'Superbike photo unavailable';
      message('The selected superbike photo could not be loaded.');
    });
  }
  if (old) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    announce(next === 'GARAGE' ? 'Digital Garage' : next === 'BIKE_GALLERY' ? 'Superbike paint studio' : 'Superbike build');
  }
}

function navigate(next: Route, focus = false) {
  if (next === route) return;
  if (dialog.open) dialog.close();
  history.pushState(null, '', hashes[next]);
  sync(next);
  if (focus) document.querySelector<HTMLElement>('.brand')?.focus();
}

function fromHistory() {
  const legacy = legacyCarHashes.get(location.hash);
  if (legacy) {
    location.replace('./car-configurator.html' + legacy);
    return;
  }
  if (dialog.open) dialog.close();
  const next = readRoute();
  if (next !== route) sync(next);
}

window.addEventListener('popstate', fromHistory);
window.addEventListener('hashchange', fromHistory);
window.addEventListener('pageshow', (event) => {
  if (event.persisted && route === 'GARAGE' && carPaint() !== lastPaint) sync('GARAGE');
});
if (!location.hash) history.replaceState(null, '', hashes.GARAGE);
fromHistory();

function openDialog(title: string, content: string) {
  if (!dialog.open && document.activeElement instanceof HTMLElement) focusReturn = document.activeElement;
  dialog.innerHTML = '<div class="dialog-head"><h2 id="dialog-title">' + title +
    '</h2><button type="button" class="arrow-button dialog-close" data-action="close" aria-label="Close dialog">×</button></div>' + content;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector<HTMLElement>('button')?.focus();
}

dialog.addEventListener('close', () => {
  if (focusReturn?.isConnected) focusReturn.focus();
  focusReturn = undefined;
});
dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });

function save() {
  const config = { model: 'HalvenMotos', paint: bikes[build.bike].name, estimatedRangeKm: 310, engine: '1200cc V4', cooling: 'Liquid', seats: 2, demo: true };
  const file = new Blob([JSON.stringify(config, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'halvenmotos-build.json';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  message('Configuration saved.');
}

function move(direction: number) {
  if (scene instanceof Garage) scene.step();
  else if (scene instanceof Bike) scene.step(direction);
}

function action(id: string) {
  switch (id) {
    case 'next-option': move(1); break;
    case 'prev-option': move(-1); break;
    case 'models':
      openDialog('Model index', '<div class="dialog-models"><button data-action="model-car"><span>01 / Track coupé</span><strong>VANTA R</strong></button>' +
        '<button data-action="model-bike"><span>02 / Superbike</span><strong>HalvenMotos</strong></button></div>');
      break;
    case 'specs':
      openDialog('HalvenMotos specs', '<p>Illustrative specifications for the fictional HalvenMotos superbike.</p>' +
        '<dl class="dialog-specs"><div><dt>Estimated range</dt><dd>310 km</dd></div><div><dt>Engine layout</dt><dd>1200cc V4</dd></div>' +
        '<div><dt>Cooling</dt><dd>Liquid</dd></div><div><dt>Seats</dt><dd>2</dd></div><div><dt>Selected paint</dt><dd>' +
        bikes[build.bike].name + '</dd></div></dl>');
      break;
    case 'save': save(); break;
    case 'close': dialog.close(); break;
    case 'reset':
      setBuild({ bike: 0 });
      sync('BIKE_FINISH');
      get('[data-action="reset"]').focus({ preventScroll: true });
      message('Paint reset to Magenta Satin.');
      break;
    case 'model-car':
    case 'model-bike': {
      const model = id === 'model-car' ? 'car' : 'bike';
      dialog.close();
      if (scene instanceof Garage) scene.select(model);
      else {
        setBuild({ model });
        navigate('GARAGE', true);
      }
      break;
    }
  }
}

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const routeControl = event.target.closest<HTMLAnchorElement>('a[data-route]');
  if (routeControl && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
    event.preventDefault();
    const next = routeControl.dataset.route as Route;
    if (next === 'BIKE_FINISH' && scene instanceof Bike) setBuild({ bike: scene.selectedPaint() });
    navigate(next, event.detail === 0);
    return;
  }
  const target = event.target.closest<HTMLElement>('[data-option]');
  if (target && scene instanceof Bike) {
    scene.choose(Number(target.dataset.option));
    return;
  }
  const trigger = event.target.closest<HTMLElement>('[data-action]');
  if (trigger) action(trigger.dataset.action!);
});

document.addEventListener('keydown', (event) => {
  if (dialog.open || event.altKey || event.metaKey || event.ctrlKey || !route || route === 'BIKE_FINISH') return;
  if (!(event.target instanceof HTMLElement) || event.target.closest('input,textarea,select,[contenteditable]')) return;
  if (route === 'GARAGE' && event.key === 'Enter' && !event.target.closest('button,a')) {
    event.preventDefault();
    if (build.model === 'car') location.assign(carStudio);
    else navigate('BIKE_GALLERY', true);
  }
  const left = ['ArrowLeft', 'ArrowUp', 'PageUp'];
  const right = ['ArrowRight', 'ArrowDown', 'PageDown'];
  if (left.includes(event.key) || right.includes(event.key)) {
    event.preventDefault();
    move(left.includes(event.key) ? -1 : 1);
  }
});
