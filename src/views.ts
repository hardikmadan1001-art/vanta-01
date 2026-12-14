import { bikes, media, paints } from './data';
import { build, carPaint, carStudio, hashes, type Model, type Route } from './state';

export const stage = document.querySelector<HTMLElement>('#stage')!;
const header = document.querySelector<HTMLElement>('#header')!;
const live = document.querySelector<HTMLElement>('#live')!;
const notice = document.querySelector<HTMLElement>('#notice')!;
let noticeTimer = 0;

export const get = <T extends HTMLElement = HTMLElement>(selector: string, from: ParentNode = stage) =>
  from.querySelector<T>(selector)!;

export function announce(text: string) { live.textContent = text; }
export function message(text: string) {
  clearTimeout(noticeTimer);
  notice.textContent = text;
  notice.hidden = false;
  noticeTimer = window.setTimeout(() => { notice.hidden = true; }, 5200);
}

export const arrow = (direction: 'left' | 'right' = 'right') =>
  '<span aria-hidden="true" class="icon-arrow ' + direction + '"></span>';
const diagonal = '<span aria-hidden="true" class="icon-diagonal">↗</span>';
const routeLink = (route: Route, text: string, classes = '', label = '') =>
  '<a class="' + classes + '" href="' + hashes[route] + '" data-route="' + route + '"' +
  (label ? ' aria-label="' + label + '"' : '') + '>' + text + '</a>';
const action = (id: string, text: string, classes = '', label = '') =>
  '<button type="button" class="' + classes + '" data-action="' + id + '"' +
  (label ? ' aria-label="' + label + '"' : '') + '>' + text + '</button>';
const image = (file: string, alt = '') => '<img src="' + media(file) + '" alt="' + alt + '" draggable="false">';
const brand = '<span class="brand-mark" aria-hidden="true"></span><span>VANTA</span>';
export const arrows = (label: string) =>
  '<div class="arrows">' + action('prev-option', arrow('left'), 'arrow-button', 'Previous ' + label) +
  action('next-option', arrow(), 'arrow-button', 'Next ' + label) + '</div>';
export const number = (i: number) => String(i + 1).padStart(2, '0');
export const modelName = (model: Model) => model === 'car' ? 'VANTA R' : 'HalvenMotos';

function configureLink(text: string, classes = '') {
  return build.model === 'car'
    ? '<a class="' + classes + '" href="' + carStudio + '">' + text + '</a>'
    : routeLink('BIKE_GALLERY', text, classes);
}

export function shell(route: Route) {
  const garage = route === 'GARAGE';
  const middle = '<nav class="global-nav" aria-label="Main navigation">' +
    routeLink('GARAGE', 'Garage', garage ? 'active' : '') +
    configureLink('Configure', garage ? '' : 'active') +
    action('models', 'Model index') + '</nav>';
  const controls = garage ? configureLink('Configure' + diagonal, 'button outline header-cta')
    : route === 'BIKE_GALLERY' ? routeLink('BIKE_FINISH', 'Select paint' + diagonal, 'button outline header-cta')
      : routeLink('BIKE_GALLERY', 'Edit paint' + diagonal, 'button outline header-cta');
  header.innerHTML = routeLink('GARAGE', brand, 'brand', 'VANTA Digital Garage') + middle +
    '<div class="header-actions">' + controls + '</div>';
}

export function garageContent() {
  stage.innerHTML = '<section class="garage" aria-labelledby="garage-title">' +
    '<div class="garage-field"><div class="garage-wash"></div><div class="field-horizon"></div>' +
    '<div class="field-mark field-left" aria-hidden="true"></div><div class="field-mark field-right" aria-hidden="true"></div>' +
    '<div class="garage-eyebrow micro"><span></span>The Digital Garage<span></span></div>' +
    '<h1 class="garage-title" id="garage-title"></h1><div class="garage-hero" aria-hidden="true"></div>' +
    '<div class="garage-selection"><div class="model-count mono"><strong id="model-number">01</strong><i></i><span>02</span></div>' +
      arrows('model') + '</div>' +
    '<div class="garage-caption"><p class="micro" id="model-type"></p><p id="model-caption"></p></div>' +
    '<div class="garage-action"><a class="button primary" id="garage-config"></a></div></div>' +
    '<div class="garage-footer"><div class="garage-foot-info"><span class="micro">Selected model</span><strong id="foot-model"></strong></div>' +
    '<dl class="garage-facts" id="garage-facts"></dl>' + action('next-option', '<span class="preview-model-photo"></span><span><small>Explore model</small><strong id="next-model"></strong></span>' + arrow(), 'preview-model') +
    '</div></section>';
}

export function garageModel(model: Model, intro: boolean) {
  const car = model === 'car';
  const title = car ? 'VANTA R' : 'HALVEN';
  const tag = get('#garage-title');
  tag.setAttribute('aria-label', modelName(model));
  tag.innerHTML = [...title].map((char, i) => char === ' ' ? '<i></i>' :
    '<span aria-hidden="true"><b style="--letter:' + i + '">' + char + '</b></span>').join('');
  get('.garage').classList.toggle('is-bike', !car);
  get('.garage').classList.toggle('is-intro', intro);
  get('#model-number').textContent = car ? '01' : '02';
  get('#model-type').textContent = car ? '01 / Track coupé' : '02 / Superbike';
  get('#model-caption').textContent = car ? 'Built for the apex.' : 'Four paints. One unmistakable silhouette.';
  get('#foot-model').textContent = modelName(model);
  get('#next-model').textContent = car ? 'HalvenMotos' : 'VANTA R';
  const facts = car ? [['Configuration', 'Track coupé'], ['Est. range', '620 km'], ['Demo price from', '$189,000']]
    : [['Engine layout', '1200cc V4'], ['Est. range', '310 km'], ['Cooling', 'Liquid']];
  get('#garage-facts').innerHTML = facts.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>').join('');
  const cta = get<HTMLAnchorElement>('#garage-config');
  const targets = [cta, get<HTMLAnchorElement>('.header-cta', header), header.querySelectorAll<HTMLAnchorElement>('.global-nav a')[1]];
  targets.forEach((link) => {
    link.href = car ? carStudio : hashes.BIKE_GALLERY;
    if (car) delete link.dataset.route;
    else link.dataset.route = 'BIKE_GALLERY';
  });
  cta.innerHTML = (car ? 'Configure VANTA R' : 'Explore HalvenMotos') + diagonal;
  get('.preview-model-photo').innerHTML = image(car ? 'bike-thumb-' + build.bike + '.webp' : 'garage-' + paints[carPaint()].key + '.webp');
}

export function finishContent() {
  const paint = bikes[build.bike];
  return '<section class="finish bike-finish" aria-labelledby="finish-title">' +
    '<div class="finish-visual"><p class="micro">02 / Paint selection</p>' +
    '<p class="finish-model" aria-hidden="true">HALVEN</p><div class="finish-photo"></div>' +
    '<p class="micro finish-caption">' + paint.name + '</p></div>' +
    '<div class="finish-summary"><p class="micro">HalvenMotos superbike</p>' +
    '<h1 id="finish-title">Your build</h1><div class="finish-specs"><div><strong>310 km</strong><span>Est. range</span></div>' +
    '<div><strong>1200cc V4</strong><span>Engine layout</span></div></div>' +
    '<div class="build-options"><div class="build-option"><span class="finish-swatch" style="background:' + paint.color + '"></span>' +
    '<div><span>Paint</span><strong>' + paint.name + '</strong></div>' +
    routeLink('BIKE_GALLERY', 'Edit' + diagonal, 'text-button', 'Edit selected paint') + '</div></div>' +
    '<div class="finish-actions">' + action('save', 'Save configuration' + diagonal, 'button primary') +
    '</div>' + action('reset', 'Reset paint', 'text-button reset-link') + '</div></section>';
}

export function bikeContent() {
  stage.innerHTML = '<section class="bike-studio" aria-labelledby="bike-title"><div class="bike-background"><div class="bike-grid"></div></div>' +
    '<div class="bike-label micro"><span></span>HalvenMotos / Paint studio</div><h1 class="bike-title" id="bike-title">RIDE OUT</h1>' +
    '<div class="bike-render" aria-label="HalvenMotos superbike in four selectable paint finishes" role="img">' +
    '<canvas aria-hidden="true"></canvas><div class="bike-fallback" aria-hidden="true"></div></div>' +
    '<div class="bike-picker">' + arrows('bike paint') + '<div class="bike-current"><span class="micro" id="bike-count"></span><strong id="bike-paint"></strong></div>' +
    '<div class="bike-swatches" role="group" aria-label="Superbike paint">' +
    bikes.map((bike, index) => '<button type="button" data-option="' + index + '" style="--swatch:' + bike.color +
      '" aria-label="' + bike.name + '">' + image('bike-thumb-' + index + '.webp') + '</button>').join('') + '</div></div>' +
    '<div class="bike-footer"><dl class="garage-facts"><div><dt>Est. range</dt><dd>310 km</dd></div><div><dt>Engine layout</dt><dd>1200cc V4</dd></div>' +
    '<div><dt>Cooling</dt><dd>Liquid</dd></div><div><dt>Seats</dt><dd>2</dd></div></dl>' +
    action('specs', 'View full specs ' + diagonal, 'button outline') + '</div></section>';
}

export function bikeSelection(index: number) {
  get('#bike-count').textContent = number(index) + ' / 04';
  get('#bike-paint').textContent = bikes[index].name;
  stage.querySelectorAll<HTMLButtonElement>('.bike-swatches button').forEach((button, i) =>
    button.setAttribute('aria-pressed', String(i === index)));
}
