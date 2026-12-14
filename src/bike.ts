import { bikePlate, bikes } from './data';
import { bezier, clamp, mix, reduced, SceneClock } from './motion';
import { build, setBuild, wrap } from './state';
import { announce, bikeContent, bikeSelection, get, message } from './views';

interface Billboard {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  blur: number;
  opacity: number;
  distance: number;
}
const ease = bezier(.51, 0, 0, .98);
const shortDistance = (from: number, to: number) => wrap(to - from + 2, 4) - 2;

function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
  if (!gl) return;
  const context = gl;
  function shader(type: number, code: string) {
    const handle = context.createShader(type);
    if (!handle) throw new Error('Missing shader');
    context.shaderSource(handle, code);
    context.compileShader(handle);
    if (!context.getShaderParameter(handle, context.COMPILE_STATUS)) {
      context.deleteShader(handle);
      throw new Error('Unable to compile bike renderer');
    }
    return handle;
  }
  const vertex = shader(gl.VERTEX_SHADER, `
    attribute vec2 a_position;
    uniform vec4 rect;
    uniform vec2 viewSize;
    varying vec2 uv;
    void main() {
      uv = a_position;
      vec2 px = rect.xy + rect.zw * a_position;
      gl_Position = vec4(px / viewSize * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
    }`);
  const fragment = shader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform sampler2D paint;
    uniform vec2 blurStep;
    uniform float alpha;
    varying vec2 uv;
    void main() {
      vec4 value = texture2D(paint, uv) * 0.28;
      value += texture2D(paint, uv + vec2(blurStep.x, 0.0)) * 0.12;
      value += texture2D(paint, uv - vec2(blurStep.x, 0.0)) * 0.12;
      value += texture2D(paint, uv + vec2(0.0, blurStep.y)) * 0.12;
      value += texture2D(paint, uv - vec2(0.0, blurStep.y)) * 0.12;
      value += texture2D(paint, uv + blurStep) * 0.06;
      value += texture2D(paint, uv - blurStep) * 0.06;
      value += texture2D(paint, uv + vec2(blurStep.x, -blurStep.y)) * 0.06;
      value += texture2D(paint, uv + vec2(-blurStep.x, blurStep.y)) * 0.06;
      gl_FragColor = value * alpha;
    }`);
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  if (!program || !buffer) return;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0, 1,0, 0,1, 0,1, 1,0, 1,1]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, 'a_position');
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(pos);
  const rect = gl.getUniformLocation(program, 'rect');
  const viewport = gl.getUniformLocation(program, 'viewSize');
  const blur = gl.getUniformLocation(program, 'blurStep');
  const alpha = gl.getUniformLocation(program, 'alpha');
  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const textures = new Map<number, WebGLTexture>();
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;

  return {
    upload(index: number, image: HTMLImageElement) {
      const texture = gl.createTexture();
      if (!texture) return false;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      let source: HTMLImageElement | HTMLCanvasElement = image;
      if (Math.max(image.naturalWidth, image.naturalHeight) > limit) {
        const downscale = document.createElement('canvas');
        const ratio = limit / Math.max(image.naturalWidth, image.naturalHeight);
        downscale.width = image.naturalWidth * ratio;
        downscale.height = image.naturalHeight * ratio;
        downscale.getContext('2d')?.drawImage(image, 0, 0, downscale.width, downscale.height);
        source = downscale;
      }
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        if (gl.getError() !== gl.NO_ERROR) { gl.deleteTexture(texture); return false; }
        textures.set(index, texture);
        return true;
      } catch { gl.deleteTexture(texture); return false; }
    },
    render(width: number, height: number, entries: Billboard[]) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(viewport, width, height);
      for (const item of entries) {
        const texture = textures.get(item.index);
        if (!texture) continue;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform4f(rect, item.x, item.y, item.w, item.h);
        gl.uniform2f(blur, item.blur / item.w, item.blur / item.h);
        gl.uniform1f(alpha, item.opacity);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    },
    dispose() {
      textures.forEach((texture) => gl.deleteTexture(texture));
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

export class Bike {
  private readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly fallback: HTMLElement;
  private readonly clock: SceneClock;
  private renderer?: ReturnType<typeof createRenderer>;
  private assets = new Map<number, HTMLImageElement>();
  private copies = new Map<number, HTMLImageElement>();
  private width = 1;
  private height = 1;
  private p = build.bike;
  private moving = false;
  private queued?: { index: number; direction?: number };
  private revision = 0;
  private gesture?: { id: number; x: number; y: number; anchor: number; settled: number; lastX: number; lastTime: number; v: number; dragging: boolean };

  constructor(private signal: AbortSignal) {
    bikeContent();
    this.root = get('.bike-studio');
    this.canvas = get<HTMLCanvasElement>('canvas', this.root);
    this.fallback = get('.bike-fallback');
    this.clock = new SceneClock(signal);
    this.attachRenderer();
    bikeSelection(build.bike);
    const resize = new ResizeObserver(this.resize);
    resize.observe(this.root);
    this.resize();
    const focus = build.bike;
    void this.load(focus).then((ok) => {
      if (!ok && !this.signal.aborted) message('The selected superbike photo could not be loaded.');
    });
    for (const direction of [-1, 1, 2]) void this.load(wrap(focus + direction, 4));
    const interaction = get('.bike-render');
    interaction.addEventListener('pointerdown', this.down, { signal });
    interaction.addEventListener('pointermove', this.move, { signal });
    interaction.addEventListener('pointerup', this.up, { signal });
    interaction.addEventListener('pointercancel', this.cancel, { signal });
    interaction.addEventListener('lostpointercapture', this.cancel, { signal });
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.renderer = undefined;
      this.render();
    }, { signal });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.attachRenderer();
      this.render();
    }, { signal });
    signal.addEventListener('abort', () => {
      resize.disconnect();
      this.renderer?.dispose();
      this.assets.clear();
      this.copies.clear();
    }, { once: true });
  }

  private attachRenderer() {
    try {
      this.renderer = createRenderer(this.canvas);
      this.assets.forEach((asset, index) => {
        if (this.renderer && !this.renderer.upload(index, asset)) {
          this.renderer.dispose();
          this.renderer = undefined;
        }
      });
    } catch { this.renderer = undefined; }
  }

  private async load(index: number) {
    if (this.assets.has(index)) return true;
    try {
      const asset = await bikePlate(index);
      if (this.signal.aborted) return false;
      if (this.assets.has(index)) return true;
      this.assets.set(index, asset);
      if (this.renderer && !this.renderer.upload(index, asset)) {
        this.renderer.dispose();
        this.renderer = undefined;
      }
      this.render();
      return true;
    } catch { return false; }
  }

  private resize = () => {
    this.width = this.root.clientWidth;
    this.height = this.root.clientHeight;
    const dpr = Math.min(devicePixelRatio, this.width < 650 ? 1.5 : 2);
    this.canvas.width = Math.max(1, Math.round(this.width * dpr));
    this.canvas.height = Math.max(1, Math.round(this.height * dpr));
    this.render();
  };

  private geometry() {
    const portrait = this.width < 820;
    const u = Math.min(this.width / 1440, this.height / 810);
    return {
      center: this.width * (portrait ? .5 : .493),
      baseline: this.height * (portrait ? .59 : .7753),
      word: this.height * (portrait ? .27 : .1963),
      width: portrait ? Math.min(this.width * .89, this.height * .67) : 762 * u,
      step: portrait ? this.width * .94 : 776 * u,
      raise: portrait ? 32 : 79 * u,
    };
  }

  private render() {
    if (this.signal.aborted || !this.width || !this.height) return;
    const { center, baseline, width, step, word, raise } = this.geometry();
    const lower = Math.floor(this.p);
    const f = this.p - lower;
    const c0 = bikes[wrap(lower, 4)].rgb, c1 = bikes[wrap(lower + 1, 4)].rgb;
    this.root.style.setProperty('--paint-rgb', c0.map((channel, i) => Math.round(mix(channel, c1[i], f))).join(', '));
    this.root.style.setProperty('--word-y', word + 'px');
    this.root.style.setProperty('--bike-ground', baseline + 'px');
    const entries: Billboard[] = [];
    this.assets.forEach((asset, index) => {
      const d = shortDistance(this.p, index);
      const t = Math.min(1, Math.abs(d));
      const w = width * mix(1, .596774, t);
      const h = w * asset.naturalHeight / asset.naturalWidth;
      entries.push({
        index, x: center + d * step - w / 2, y: baseline - raise * t - h, w, h,
        blur: 4.5 * t, opacity: mix(1, .68, t) * (1 - clamp((Math.abs(d) - 1.35) / .65)), distance: t,
      });
    });
    entries.sort((a, b) => b.distance - a.distance);
    this.canvas.hidden = !this.renderer;
    this.fallback.hidden = !!this.renderer;
    if (this.renderer) this.renderer.render(this.width, this.height, entries);
    else {
      for (const item of entries) {
        let element = this.copies.get(item.index);
        if (!element) {
          element = this.assets.get(item.index)!.cloneNode() as HTMLImageElement;
          element.alt = '';
          this.fallback.append(element);
          this.copies.set(item.index, element);
        }
        element.style.cssText = 'width:' + item.w + 'px;height:' + item.h + 'px;transform:translate3d(' + item.x + 'px,' + item.y +
          'px,0);filter:blur(' + (item.blur * .72) + 'px);opacity:' + item.opacity + ';z-index:' + Math.round((1 - item.distance) * 10);
      }
    }
  }

  choose(index: number, direction?: number) {
    index = wrap(index, 4);
    if (this.moving && !reduced()) {
      this.queued = { index, direction };
      return;
    }
    this.start(index, direction);
  }

  selectedPaint() {
    return this.queued?.index ?? build.bike;
  }

  step(direction: number) {
    const anchor = this.queued?.index ?? build.bike;
    this.choose(anchor + direction, direction);
  }

  private start(index: number, direction?: number) {
    const revision = ++this.revision;
    const offset = shortDistance(this.p, index);
    const signed = Math.abs(offset) === 2 && direction ? 2 * Math.sign(direction) : offset;
    const target = this.p + signed;
    void this.load(index).then((ok) => {
      if (this.signal.aborted || revision !== this.revision) return;
      if (!ok) {
        message('This superbike photo is unavailable. The gallery kept the last loaded paint.');
        this.moving = false;
        this.queued = undefined;
        this.p = build.bike;
        this.render();
        return;
      }
      setBuild({ bike: index });
      const start = this.p;
      const settled = () => {
        this.p = index;
        this.render();
        bikeSelection(index);
        announce('Superbike paint: ' + bikes[index].name);
        this.moving = false;
        const next = this.queued;
        this.queued = undefined;
        if (next) this.start(next.index, next.direction);
      };
      if (reduced() || Math.abs(target - start) < .001) { settled(); return; }
      this.moving = true;
      this.clock.run('bike', (elapsed) => {
        const t = clamp(elapsed / 1400);
        if (t >= 1) { settled(); return false; }
        this.p = mix(start, target, ease(t));
        this.render();
        return true;
      });
    });
  }

  private down = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0) return;
    this.gesture = {
      id: event.pointerId, x: event.clientX, y: event.clientY, anchor: this.p,
      settled: Math.round(this.p), lastX: event.clientX, lastTime: event.timeStamp, v: 0, dragging: false,
    };
  };

  private move = (event: PointerEvent) => {
    const g = this.gesture;
    if (!g || g.id !== event.pointerId) return;
    const dx = event.clientX - g.x;
    if (!g.dragging) {
      if (Math.abs(dx) < 5 || Math.abs(dx) <= Math.abs(event.clientY - g.y)) return;
      this.clock.cancel('bike');
      this.revision++;
      this.moving = false;
      this.queued = undefined;
      g.anchor = this.p;
      g.settled = Math.round(this.p);
      g.dragging = true;
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      this.root.classList.add('dragging');
    }
    const dt = event.timeStamp - g.lastTime;
    if (dt > 0) g.v = (event.clientX - g.lastX) / dt;
    g.lastX = event.clientX;
    g.lastTime = event.timeStamp;
    if (!reduced()) {
      this.p = g.anchor - clamp(dx / this.geometry().step, -1.12, 1.12);
      this.render();
    }
  };

  private up = (event: PointerEvent) => {
    const g = this.gesture;
    if (!g || g.id !== event.pointerId) return;
    this.gesture = undefined;
    this.root.classList.remove('dragging');
    if (!g.dragging) return;
    const dx = event.clientX - g.x;
    const velocity = event.timeStamp - g.lastTime < 125 ? g.v : 0;
    const advance = Math.abs(dx) >= 42 && (Math.abs(dx) >= this.geometry().step * .16 || Math.abs(velocity) > .32);
    const direction = advance ? -Math.sign(dx) : 0;
    this.start(wrap(g.settled + direction, 4), direction);
  };

  private cancel = (event: PointerEvent) => {
    const g = this.gesture;
    if (!g || g.id !== event.pointerId) return;
    this.gesture = undefined;
    this.root.classList.remove('dragging');
    if (g.dragging) this.start(wrap(g.settled, 4));
  };
}
