import { newEffect, type Effect, type EffectKind, type Layer } from './design'

// The ready effects. Each is a shader with a function `vec4 effect(vec2 at)`, where
// `element(at)` is the layer it is put on: a text, a picture or anything else. To add one, add
// its name to EFFECTS in functions/src/cards/design.ts and its code here.

interface Ready {
  name: string
  colours?: [string] | [string, string] // what it can be coloured with, at first
  power?: number
  slider?: number // where its slider ends, if not at SLIDER
  code: string
}

// Around the edges of a layer there is this much room, in card pixels, for an effect to spill.
// Effects stronger than usual reach further, so they get as many times more, but not without
// end: the more room, the less sharp the layer is drawn.
const ROOM = 48
const ROOM_TIMES = 6
export const roomFor = (effects: Effect[]) =>
  ROOM * Math.min(ROOM_TIMES, Math.max(1, ...effects.map((e) => (e.kind === 'gradient' || e.kind === 'rainbow' ? 1 : e.power))))

// The slider of the strength ends here; up to POWER_MAX can be typed.
const SLIDER = 3
export const sliderOf = (kind: EffectKind) => (kind === 'own' ? SLIDER : READY[kind].slider ?? SLIDER)

const over = `
vec4 over(vec4 top, vec4 under) {
  float a = top.a + under.a * (1.0 - top.a);
  return vec4((top.rgb * top.a + under.rgb * under.a * (1.0 - top.a)) / max(a, 0.001), a);
}
`

// At its usual full strength such an effect hides the colours under it; past that its own get brighter.
const vivid = `
vec3 vivid(vec3 c) {
  return clamp(mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, max(power, 1.0)), 0.0, 1.0);
}
`

export const READY: Record<Exclude<EffectKind, 'own'>, Ready> = {
  glitch: {
    name: 'Trikdžiai (glitch)',
    colours: ['#ff2a6d', '#05d9e8'],
    code: `// Juostos šokinėja, spalvos išsiskiria.
vec4 effect(vec2 at) {
  float moment = floor(time * 10.0);
  float burst = random(vec2(floor(time * 2.5), seed)) > 0.45 ? 1.0 : 0.25;
  float block = floor(at.y / px.y / 30.0);
  float row = floor(at.y / px.y / 7.0);
  float jump = step(1.0 - 0.4 * burst, random(vec2(block, moment))) * (random(vec2(moment, block)) - 0.5) * 80.0;
  jump += step(0.9, random(vec2(row, moment + 5.0))) * (random(vec2(moment, row)) - 0.5) * 50.0;
  at.x += jump * power * burst * px.x;
  vec2 split = vec2((1.0 + 14.0 * power * burst) * px.x, 0.0);
  vec4 middle = element(at), left = element(at - split), right = element(at + split);
  float both = left.a * right.a;
  middle.rgb = mix(middle.rgb, vec3(left.r, middle.g, right.b), both);
  vec3 ghost = (colour1 * left.a * alpha1 + colour2 * right.a * alpha2) / max(left.a * alpha1 + right.a * alpha2, 0.001);
  return vec4(mix(ghost, middle.rgb, middle.a), max(middle.a, max(left.a * alpha1, right.a * alpha2) * 0.85));
}
`,
  },
  gradient: {
    name: 'Judantis gradientas',
    colours: ['#ff5fa2', '#7c3aed'],
    power: 1,
    slider: 1,
    code: `// Dviejų spalvų perėjimas, slenkantis per elementą.
${vivid}vec4 effect(vec2 at) {
  vec4 c = element(at);
  float way = at.x + at.y * 0.3 - time * 0.25;
  float k = 0.5 + 0.5 * cos(6.2832 * way);
  float alpha = mix(alpha1, alpha2, k);
  vec3 colour = mix(colour1 * alpha1, colour2 * alpha2, k) / max(alpha, 0.001);
  return vec4(mix(c.rgb, vivid(colour), min(power, 1.0)), c.a * mix(1.0, alpha, min(power, 1.0)));
}
`,
  },
  rainbow: {
    name: 'Vaivorykštė',
    power: 1,
    slider: 1,
    code: `// Slenkančios vaivorykštės spalvos.
${vivid}vec4 effect(vec2 at) {
  vec4 c = element(at);
  float way = at.x + at.y * 0.3 - time * 0.2;
  vec3 colour = 0.55 + 0.45 * cos(6.2832 * (way + vec3(0.0, 0.33, 0.67)));
  return vec4(mix(c.rgb, vivid(colour), min(power, 1.0)), c.a);
}
`,
  },
  shine: {
    name: 'Blizgesys',
    colours: ['#ffffff'],
    code: `// Šviesos ruožas, kartkartėmis perbėgantis per elementą.
vec4 effect(vec2 at) {
  vec4 c = element(at);
  float place = fract(time * 0.35) * 2.6 - 0.6;
  float away = abs(at.x * 0.85 + at.y * 0.35 - place);
  float light = smoothstep(0.2, 0.0, away) * 0.5 + smoothstep(0.05, 0.0, away) * 0.5;
  return vec4(c.rgb + colour1 * light * alpha1 * power * 2.0, c.a);
}
`,
  },
  glow: {
    name: 'Pulsuojantis švytėjimas',
    colours: ['#a855f7'],
    code: `// Švytėjimas aplink elementą, kuris stiprėja ir silpnėja.
${over}
vec4 effect(vec2 at) {
  float light = 0.0;
  float reach = min(38.0 * sqrt(max(power, 1.0)), 280.0);
  float start = random(at / px) * 6.2832; // kitoks kiekviename taške, kad nesimatytų kopijų
  for (int i = 0; i < 20; i++) {
    float far = sqrt((float(i) + 0.5) / 20.0);
    float turn = start + float(i) * 2.39996;
    light += element(at + vec2(cos(turn), sin(turn)) * far * reach * px).a * (1.0 - far);
  }
  float pulse = 0.6 + 0.4 * sin(time * 2.5);
  light = clamp(light / 6.7 * pulse * power * 3.0, 0.0, 1.0);
  return over(element(at), vec4(colour1, light * alpha1));
}
`,
  },
  wave: {
    name: 'Bangavimas',
    power: 0.3,
    code: `// Elementas banguoja lyg vandenyje.
vec4 effect(vec2 at) {
  vec2 p = at / px;
  p.x += sin(p.y * 0.045 + time * 2.5) * 24.0 * power;
  p.y += cos(p.x * 0.035 + time * 2.0) * 18.0 * power;
  return element(p * px);
}
`,
  },
  fire: {
    name: 'Ugnis',
    colours: ['#ff3b00', '#ffd23f'],
    power: 0.7,
    code: `// Iš elemento kylančios liepsnos.
${over}
vec4 effect(vec2 at) {
  vec2 p = at / px;
  float heat = 0.0;
  float tall = min(62.0 * power, 280.0);
  float steps = min(ceil(16.0 * max(power, 1.0)), 72.0); // aukštesnei liepsnai daugiau, kad nesimatytų kopijų
  for (int i = 1; i <= 72; i++) {
    if (float(i) > steps) break;
    float up = float(i) / steps;
    float sway = (noise(vec2(p.x * 0.03, p.y * 0.03 + time * 2.4)) - 0.5) * 40.0 * up;
    heat = max(heat, element((p + vec2(sway, up * tall)) * px).a * (1.0 - up));
  }
  float tongues = noise(vec2(p.x * 0.09, p.y * 0.05 + time * 3.6)) * 0.65 + noise(vec2(p.x * 0.2, p.y * 0.1 + time * 6.0)) * 0.35;
  float flame = smoothstep(0.35, 0.75, heat * 0.75 + tongues * 0.6 - 0.1) * step(0.01, heat);
  float hot = smoothstep(0.3, 1.0, heat * tongues * 1.8);
  return over(element(at), vec4(mix(colour1, colour2, hot), flame * mix(alpha1, alpha2, hot)));
}
`,
  },
  hologram: {
    name: 'Holograma',
    colours: ['#4de8ff'],
    power: 0.7,
    code: `// Mirganti projekcija su eilutėmis.
vec4 effect(vec2 at) {
  float row = floor(at.y / px.y / 5.0);
  float slip = step(0.985, random(vec2(row, floor(time * 9.0)))) * 16.0;
  vec4 c = element(at + vec2(slip * power * px.x, 0.0));
  float light = dot(c.rgb, vec3(0.3, 0.59, 0.11));
  float lines = 0.72 + 0.28 * sin(at.y / px.y * 1.5 - time * 7.0);
  float flicker = 0.88 + 0.12 * random(vec2(floor(time * 14.0), 1.0));
  float seen = max(1.0 - (1.0 - lines * flicker) * clamp(power, 1.0, 4.0), 0.0);
  c.rgb = mix(c.rgb, colour1 * (0.35 + light), min(power, 1.0));
  c.a *= mix(1.0, seen * alpha1, min(power, 1.0));
  return c;
}
`,
  },
  dissolve: {
    name: 'Išnykimas',
    colours: ['#ff8a1f'],
    power: 0.7,
    code: `// Elementas išdega ir vėl atsiranda.
vec4 effect(vec2 at) {
  vec4 c = element(at);
  vec2 p = at / px;
  float grain = noise(p * 0.035 + seed) * 0.6 + noise(p * 0.11) * 0.3 + random(floor(p * 0.5)) * 0.1;
  float gone = (0.5 - 0.5 * cos(time * 0.9)) * power * 1.1 - 0.05;
  float left = smoothstep(gone, gone + 0.03, grain);
  float ember = smoothstep(gone + 0.12, gone + 0.02, grain) * step(0.0, gone);
  return vec4(mix(c.rgb, colour1 * 1.5, ember), c.a * left * mix(1.0, alpha1, ember));
}
`,
  },
  pixels: {
    name: 'Pikseliai',
    code: `// Elementas subyra į kvadratėlius ir vėl susideda.
vec4 effect(vec2 at) {
  float side = 1.0 + floor((0.5 + 0.5 * sin(time * 1.3)) * 28.0 * power);
  vec2 cell = side * px;
  return element((floor(at / cell) + 0.5) * cell);
}
`,
  },
  split: {
    name: 'Spalvų išsiskyrimas',
    code: `// Spalvos atsiskiria į tą pusę, į kurią pasukta korta.
vec4 effect(vec2 at) {
  vec2 way = (pointer - 0.5) * 50.0 + vec2(sin(time * 1.4), cos(time * 1.1)) * 6.0;
  way *= power * px;
  vec4 r = element(at - way), g = element(at), b = element(at + way);
  float a = max(g.a, max(r.a, b.a));
  return vec4(vec3(r.r * r.a, g.g * g.a, b.b * b.a) / max(a, 0.001), a);
}
`,
  },
  shake: {
    name: 'Drebėjimas',
    power: 0.3,
    code: `// Elementas dreba.
vec4 effect(vec2 at) {
  float moment = floor(time * 20.0);
  vec2 way = vec2(random(vec2(moment, 1.0)), random(vec2(moment, 2.0))) - 0.5;
  return element(at + way * 30.0 * power * px);
}
`,
  },
}

export const OWN_NAME = 'Savo shaderis'
export const EFFECT_EXAMPLES = Object.values(READY).map(({ name, code }) => ({ name, code }))
export const nameOf = (kind: EffectKind) => (kind === 'own' ? OWN_NAME : READY[kind].name)

// How an effect begins on a layer. On pictures the ones that recolour everything are weaker,
// so that the picture is still seen.
export function firstEffect(kind: EffectKind, layer: Layer): Effect {
  if (kind === 'own') return newEffect({ kind, code: READY.gradient.code, power: 1, colour: '#ff5fa2', colour2: '#7c3aed' })
  const { colours = [], power = 0.5 } = READY[kind]
  const recolours = (kind === 'gradient' || kind === 'rainbow') && (layer.kind === 'picture' || layer.kind === 'shader')
  return newEffect({ kind, power: recolours ? 0.4 : power, colour: colours[0], colour2: colours[1] })
}
