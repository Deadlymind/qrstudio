import type { Picture } from "./raster";

/**
 * A phone camera on paper: a lens looks at a printed code, and what falls on each
 * pixel is worked out in linear light, with blur, shade and the noise of the few
 * photons that are left when it gets dark. No canvas and no chance: the same shot
 * always gives the same photograph.
 */
export type Shot = {
  /** Camera pixels per module where the code faces the lens. */
  pixels: number;
  /** Degrees the paper is turned away about its upright axis. */
  tilt?: number;
  /** Degrees the picture is rotated, as nobody holds a phone quite straight. */
  roll?: number;
  /** Degrees of a cylinder the code runs around; 0 is flat. */
  wrap?: number;
  /** Standard deviation of the blur, in modules. */
  blur?: number;
  /** Light on the paper in lux. */
  lux?: number;
  /** Share of the picture that is smeared or scratched off, 0 to 1. */
  dirt?: number;
  /** Width of the corners that stay clean, as a share of the picture. No decoder finds a code without them. */
  clean?: number;
  /** Where the pixel grid falls, 0 to 1, and which grains and scratches appear. */
  shiftX?: number;
  shiftY?: number;
  seed?: number;
};

/* ------------------------------ the phone ------------------------------ */

/** A main camera of 26 mm (full frame) filming 1920 pixels across: 67.3 degrees. */
export const filmed = { width: 1920, degrees: 67.3 } as const;
/** How far one pixel sees sideways at a distance of 1. */
export const pixelWidth = (2 * Math.tan((filmed.degrees / 2) * (Math.PI / 180))) / filmed.width;

/**
 * Electrons that white paper leaves in one pixel per lux: f/1.8, 1/30 s, a sensor
 * 7.6 mm wide, a third of the light surviving colour filter and silicon.
 */
const perLux = 100;
const readNoise = 3;

/* -------------------------------- light -------------------------------- */

const toLinear = new Float32Array(256).map((_, value) => {
  const share = value / 255;
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
});
const steps = 4096;
const toScreen = new Uint8ClampedArray(steps + 1).map((_, value) => {
  const share = value / steps;
  return Math.round(255 * (share <= 0.0031308 ? share * 12.92 : 1.055 * share ** (1 / 2.4) - 0.055));
});

/** A small generator with a seed (mulberry32). */
export function chance(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Normally spread random numbers, made once: a draw per colour and pixel would cost more than the photo. */
const grains = (() => {
  const random = chance(20270516);
  return Float32Array.from({ length: 4096 }, () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()));
})();

function blurred(plane: Float32Array, width: number, height: number, sigma: number): Float32Array {
  const reach = Math.ceil(sigma * 3);
  const weights = Float32Array.from({ length: reach * 2 + 1 }, (_, at) => Math.exp(-((at - reach) ** 2) / (2 * sigma * sigma)));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const pass = (from: Float32Array, step: number, count: number, lines: number, jump: number) => {
    const out = new Float32Array(from.length);
    for (let line = 0; line < lines; line += 1) {
      for (let at = 0; at < count; at += 1) {
        let sum = 0;
        for (let each = -reach; each <= reach; each += 1) sum += weights[each + reach] * from[line * jump + Math.min(count - 1, Math.max(0, at + each)) * step];
        out[line * jump + at * step] = sum / total;
      }
    }
    return out;
  };
  return pass(pass(plane, 1, width, height, width), width, height, width, 1);
}

/* -------------------------------- dirt --------------------------------- */

/** Thumb marks and scratches until the wanted share of the code is gone. */
function soil(picture: Picture, share: number, clean: number, seed: number): Picture {
  const { width, height } = picture;
  const data = picture.data.slice();
  const random = chance(seed * 7919 + 17);
  const gone = new Uint8Array(width * height);
  let left = share * width * height;
  const corner = clean * width;
  const spared = (x: number, y: number) => (x < corner && y < corner) || (x >= width - corner && y < corner) || (x < corner && y >= height - corner);
  const paint = (x: number, y: number, tone: number) => {
    const at = y * width + x;
    if (x < 0 || y < 0 || x >= width || y >= height || gone[at] || spared(x, y)) return;
    gone[at] = 1;
    left -= 1;
    for (let part = 0; part < 3; part += 1) data[at * 4 + part] = tone - part * 9;
  };
  for (let round = 0; left > 0 && round < 4000; round += 1) {
    const x0 = random() * width;
    const y0 = random() * height;
    if (round % 3 === 0) {
      // A scratch down to the white of the paper.
      const angle = random() * Math.PI;
      const length = (0.15 + random() * 0.35) * width;
      const thick = Math.max(1, width * 0.006);
      for (let step = 0; step < length && left > 0; step += 0.7) {
        const bend = Math.sin(step / width * 5) * width * 0.02;
        for (let side = -thick; side <= thick && left > 0; side += 0.7) {
          paint(Math.round(x0 + Math.cos(angle) * step - Math.sin(angle) * (side + bend)), Math.round(y0 + Math.sin(angle) * step + Math.cos(angle) * (side + bend)), 236);
        }
      }
    } else {
      // A blot of something from the kitchen.
      const r = (0.012 + random() * 0.035) * width;
      const [a, b, c] = [random() * 6, random() * 6, random() * 6];
      for (let y = Math.floor(y0 - r * 1.4); y <= y0 + r * 1.4 && left > 0; y += 1) {
        for (let x = Math.floor(x0 - r * 1.4); x <= x0 + r * 1.4 && left > 0; x += 1) {
          const angle = Math.atan2(y - y0, x - x0);
          if (Math.hypot(x - x0, y - y0) < r * (1 + 0.16 * Math.sin(angle * 2 + a) + 0.1 * Math.sin(angle * 3 + b) + 0.06 * Math.sin(angle * 5 + c))) paint(x, y, 112);
        }
      }
    }
  }
  return { width, height, data };
}

/* ------------------------------ the photo ------------------------------ */

const wall: readonly number[] = [0.2, 0.19, 0.17];

/**
 * Photographs a picture that is `modules` wide. The result is just big enough for
 * the code and a little of the wall behind it.
 */
export function photograph(source: Picture, modules: number, shot: Shot): Picture {
  const { pixels, tilt = 0, roll = 0, wrap = 0, blur = 0, lux = 1000, dirt = 0, clean = 0, shiftX = 0, shiftY = 0, seed = 1 } = shot;
  const picture = dirt > 0 ? soil(source, dirt, clean, seed) : source;
  const side = Math.max(40, Math.ceil(modules * pixels * 1.16) + 6);
  const width = side;
  const height = side;
  // The lens stands three and a half widths of the code away: near enough to see perspective.
  const distance = modules * 3.5;
  const focus = pixels * distance;
  const scale = picture.width / modules;
  const radians = Math.PI / 180;
  const cosT = Math.cos(tilt * radians);
  const sinT = Math.sin(tilt * radians);
  const cosR = Math.cos(roll * radians);
  const sinR = Math.sin(roll * radians);
  const radius = wrap > 0 ? modules / (wrap * radians) : 0;
  const axis = distance + radius;
  // Rays per pixel each way: many while a pixel is wide next to a module.
  const fine = pixels < 1.5 ? 4 : pixels < 3 ? 3 : 2;
  const planes = [0, 1, 2].map(() => new Float32Array(width * height));
  const across = picture.width;
  const paper = new Float32Array(across * across * 3);
  for (let at = 0, to = 0; to < paper.length; at += 4, to += 3) {
    paper[to] = toLinear[picture.data[at]];
    paper[to + 1] = toLinear[picture.data[at + 1]];
    paper[to + 2] = toLinear[picture.data[at + 2]];
  }

  for (let py = 0; py < height; py += 1) {
    for (let px = 0; px < width; px += 1) {
      let red = 0;
      let green = 0;
      let blue = 0;
      for (let sy = 0; sy < fine; sy += 1) {
        for (let sx = 0; sx < fine; sx += 1) {
          const u0 = (px + (sx + 0.5) / fine - width / 2 + shiftX) / focus;
          const v0 = (py + (sy + 0.5) / fine - height / 2 + shiftY) / focus;
          const u = u0 * cosR + v0 * sinR;
          const v = v0 * cosR - u0 * sinR;
          let x = 0;
          let y = 0;
          let shade = 1;
          let hit = true;
          if (radius) {
            // Where the ray meets the cylinder first.
            const a = 1 + u * u;
            const b = axis;
            const under = b * b - a * (b * b - radius * radius);
            if (under <= 0) hit = false;
            else {
              const t = (b - Math.sqrt(under)) / a;
              const angle = Math.atan2(t * u, axis - t);
              x = radius * angle;
              y = t * v;
              shade = 0.45 + 0.55 * Math.cos(angle);
            }
          } else {
            const t = (distance * cosT) / (cosT - u * sinT);
            x = t * u * cosT + (t - distance) * sinT;
            y = t * v;
            if (t <= 0) hit = false;
          }
          const col = (x + modules / 2) * scale;
          const row = (y + modules / 2) * scale;
          if (hit && col >= 0 && row >= 0 && col < across && row < across) {
            const at = (Math.floor(row) * across + Math.floor(col)) * 3;
            red += paper[at] * shade;
            green += paper[at + 1] * shade;
            blue += paper[at + 2] * shade;
          } else if (radius && hit && Math.abs(y) < modules * 0.56) {
            // Round a cup the glaze goes on.
            red += 0.62 * shade;
            green += 0.61 * shade;
            blue += 0.58 * shade;
          } else {
            red += wall[0];
            green += wall[1];
            blue += wall[2];
          }
        }
      }
      const at = py * width + px;
      const share = 1 / (fine * fine);
      planes[0][at] = red * share;
      planes[1][at] = green * share;
      planes[2][at] = blue * share;
    }
  }

  const sigma = Math.hypot(0.45, blur * pixels);
  const soft = planes.map((plane) => blurred(plane, width, height, sigma));

  const electrons = perLux * lux;
  // Below about one lux the phone cannot lift the picture any further, and it stays dark.
  const gain = Math.min(1, 0.35 + 0.65 * Math.min(1, lux));
  const random = chance(seed * 104729 + 7);
  const out = new Uint8ClampedArray(width * height * 4);
  for (let at = 0; at < width * height; at += 1) {
    for (let part = 0; part < 3; part += 1) {
      const light = soft[part][at] * 0.92;
      const noise = Math.sqrt(light * electrons + readNoise * readNoise) / electrons;
      const grain = grains[Math.floor(random() * grains.length)];
      const value = (light + noise * grain) * gain;
      out[at * 4 + part] = toScreen[Math.min(steps, Math.max(0, Math.round(value * steps)))];
    }
    out[at * 4 + 3] = 255;
  }
  return { width, height, data: out };
}
