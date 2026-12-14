import { bikePlate, sidePlate } from './data';
import { mix, reduced, SceneClock } from './motion';
import { build, carPaint, setBuild, type Model } from './state';
import { announce, garageContent, garageModel, get, message, modelName } from './views';

export class Garage {
  private readonly root: HTMLElement;
  private readonly hero: HTMLElement;
  private readonly clock: SceneClock;
  private moving = false;
  private queued?: Model;
  private rendered?: Model;
  private pointer = { x: 0, y: 0 };

  constructor(private signal: AbortSignal, intro: boolean) {
    garageContent();
    this.root = get('.garage');
    this.hero = get('.garage-hero');
    this.clock = new SceneClock(signal);
    garageModel(build.model, intro && !reduced());
    void this.draw(build.model, intro);
    if (build.model === 'car') void bikePlate(build.bike).catch(() => {});
    else void sidePlate(carPaint(), true).catch(() => {});
    this.root.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || reduced()) return;
      this.parallax(event.clientX / innerWidth * 2 - 1, event.clientY / innerHeight * 2 - 1);
    }, { signal });
    this.root.addEventListener('pointerleave', () => this.parallax(0, 0), { signal });
  }

  step() {
    const model = this.queued ?? build.model;
    this.select(model === 'car' ? 'bike' : 'car');
  }

  select(model: Model) {
    if (this.moving && !reduced()) {
      this.queued = model;
      return;
    }
    if (this.rendered !== model) void this.draw(model, false);
  }

  private async draw(model: Model, intro: boolean) {
    this.moving = true;
    const previous = this.rendered;
    setBuild({ model });
    const old = this.hero.lastElementChild;
    const transition = !!old && !reduced();
    try {
      const loaded = await (model === 'car' ? sidePlate(carPaint(), true) : bikePlate(build.bike));
      if (this.signal.aborted) return;
      const image = loaded.cloneNode() as HTMLImageElement;
      image.alt = modelName(model);
      image.draggable = false;
      image.className = model === 'car' ? 'garage-car' : 'garage-bike';
      if (model === 'car' && loaded.naturalWidth / loaded.naturalHeight < 2) image.classList.add('source-plate');
      if (!transition) {
        garageModel(model, intro && !reduced());
        this.hero.replaceChildren(image);
      } else {
        const title = get('#garage-title');
        this.root.classList.remove('is-intro');
        title.classList.add('title-exit');
        this.root.classList.add('model-changing');
        old.animate([{ opacity: 1, transform: 'scale(1) translateX(0)' }, { opacity: 0, transform: 'scale(.975) translateX(-1.2%)' }],
          { duration: 430, easing: 'cubic-bezier(.4,0,.25,1)', fill: 'forwards' });
        this.clock.run('model', (elapsed) => {
          if (elapsed >= 380 && image.parentElement !== this.hero) {
            title.classList.remove('title-exit');
            garageModel(model, false);
            this.hero.replaceChildren(image);
            image.animate([{ opacity: 0, transform: 'scale(1.04) translateX(2%)' }, { opacity: 1, transform: 'scale(1) translateX(0)' }],
              { duration: 700, easing: 'cubic-bezier(.22,1,.36,1)' });
            title.querySelectorAll<HTMLElement>('b').forEach((letter, i) => letter.animate(
              [{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }],
              { duration: 460, delay: i * 24, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }));
            this.root.classList.remove('model-changing');
          }
          if (elapsed < 1080) return true;
          this.settle(model);
          return false;
        });
        return;
      }
      this.settle(model);
    } catch {
      if (this.signal.aborted) return;
      if (previous) {
        setBuild({ model: previous });
        garageModel(previous, false);
      }
      message('This model’s photograph is unavailable.');
      this.moving = false;
      const pending = this.queued;
      this.queued = undefined;
      if (pending && pending !== model) this.select(pending);
    }
  }

  private settle(model: Model) {
    this.rendered = model;
    this.moving = false;
    announce(modelName(model) + ' selected');
    const pending = this.queued;
    this.queued = undefined;
    if (pending && pending !== model) this.select(pending);
  }

  private parallax(x: number, y: number) {
    this.clock.run('parallax', () => {
      this.pointer.x = mix(this.pointer.x, x, .07);
      this.pointer.y = mix(this.pointer.y, y, .07);
      this.root.style.setProperty('--parallax-x', String(this.pointer.x));
      this.root.style.setProperty('--parallax-y', String(this.pointer.y));
      return Math.hypot(this.pointer.x - x, this.pointer.y - y) > .02;
    });
  }
}
