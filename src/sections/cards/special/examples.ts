import type { LayerOf } from './design'

// Shaders to start from. `picture`: works on a picture chosen for it.
export interface Example { name: string; picture?: boolean; blend?: LayerOf<'shader'>['blend']; code: string }

// For frames: `around(at)` is the way along the frame, `edge(at)` how deep in it.
export const FRAME_EXAMPLES: Example[] = [
  {
    name: 'Tekanti energija',
    code: `// Rėmeliu tekanti energija, prie pelės ji šviesesnė.
vec4 card(vec2 at) {
  float way = around(at) * 6.2832;
  vec2 loop = vec2(cos(way), sin(way)); // kad pradžia ir pabaiga susijungtų
  float flow = noise(loop * 7.0 + time * 0.9) * 0.6 + noise(loop * 19.0 - time * 1.6) * 0.4;
  float middle = 1.0 - abs(edge(at) * 2.0 - 1.0);
  float light = pow(middle, 0.6) * smoothstep(0.25, 0.75, flow);
  light += hover * smoothstep(0.4, 0.0, distance(at, pointer)) * middle;
  vec3 colour = mix(colour1 * 0.35, mix(colour1, colour2, flow), light);
  return vec4(colour + colour2 * pow(light, 4.0) * 0.6, mix(alpha1, alpha2, flow * light));
}
`,
  },
  {
    name: 'Ugnis',
    code: `// Liepsnos nuo krašto į kortos vidurį. Kuo storesnis rėmelis, tuo jos ilgesnės.
vec4 card(vec2 at) {
  float way = around(at) * 6.2832;
  vec2 loop = vec2(cos(way), sin(way));
  float deep = edge(at);
  float flame = noise(loop * (14.0 - deep) - time * 1.3) * 0.6
              + noise(loop * (33.0 - deep * 3.0) + time * 2.1) * 0.4;
  float heat = smoothstep(deep - 0.15, deep + 0.35, flame);
  vec3 colour = mix(colour1, colour2, smoothstep(0.5, 1.0, heat) * (1.0 - deep));
  return vec4(colour * (0.8 + heat * 0.5), heat * mix(alpha1, alpha2, smoothstep(0.5, 1.0, heat) * (1.0 - deep)));
}
`,
  },
  {
    name: 'Neonas',
    code: `// Dvi neoninės linijos, kuriomis bėga šviesa.
vec4 card(vec2 at) {
  float deep = edge(at);
  float way = around(at);
  float outer = smoothstep(0.22, 0.0, abs(deep - 0.3));
  float inner = smoothstep(0.14, 0.0, abs(deep - 0.75));
  float run1 = pow(fract(way * 2.0 - time * 0.25), 6.0);
  float run2 = pow(fract(-way * 3.0 - time * 0.2), 6.0);
  vec3 colour = colour1 * outer * (0.6 + 1.4 * run1) + colour2 * inner * (0.6 + 1.4 * run2);
  float light = max(outer * alpha1, inner * alpha2);
  return vec4(colour + vec3(pow(light, 8.0) * 0.5), light);
}
`,
  },
  {
    name: 'Skystas metalas',
    code: `// Metalas, kurio atspindžiai slenka sukant kortą.
vec4 card(vec2 at) {
  float deep = edge(at);
  float bulge = sqrt(max(0.0, 1.0 - pow(deep * 2.0 - 1.0, 2.0)));
  float wave = noise(at * 6.0 + time * 0.25) * 0.8;
  float shine = sin((at.x * 5.0 - at.y * 7.0 + wave * 3.0 + (pointer.x - pointer.y) * 6.0) * 2.0 + deep * 3.0);
  vec3 colour = mix(colour1 * 0.25, colour1, 0.5 + 0.5 * shine);
  colour = mix(colour, colour2, pow(max(0.0, shine), 8.0));
  return vec4(colour * (0.45 + 0.75 * bulge), mix(alpha1, alpha2, pow(max(0.0, shine), 8.0)));
}
`,
  },
  {
    name: 'Pikseliai',
    code: `// Užsidegantys ir gęstantys langeliai.
vec4 card(vec2 at) {
  float cells = 44.0;
  vec2 grid = vec2(cells, floor(cells * size.y / size.x + 0.5));
  vec2 cell = floor(at * grid);
  vec2 inside = fract(at * grid);
  float speed = 0.4 + random(cell + 3.0);
  float light = 0.5 + 0.5 * sin(time * speed * 2.5 + random(cell + seed) * 6.2832);
  light = pow(light, 3.0) * step(0.1, inside.x) * step(0.1, inside.y);
  return vec4(mix(colour1 * 0.18, mix(colour1, colour2, random(cell)), light), mix(alpha1, alpha2, random(cell) * light));
}
`,
  },
]

export const EXAMPLES: Example[] = [
  {
    name: 'Bangos',
    picture: true,
    code: `// Paveikslėlis banguoja, o prie pelės bangos stipresnės.
vec4 card(vec2 at) {
  float near = hover * smoothstep(0.5, 0.0, distance(at, pointer));
  float strength = 0.008 + 0.03 * near;
  at.x += sin(at.y * 24.0 + time * 2.0) * strength;
  at.y += cos(at.x * 18.0 + time * 1.6) * strength;
  return picture(at);
}
`,
  },
  {
    name: 'Trikdžiai',
    picture: true,
    code: `// Trūkinėjantis vaizdas: juostos šokinėja, spalvos išsiskiria.
vec4 card(vec2 at) {
  float moment = floor(time * 8.0);
  float row = floor(at.y * 28.0);
  float jump = step(0.86, random(vec2(row, moment)));
  float shift = (random(vec2(moment, row)) - 0.5) * 0.16 * jump;
  float split = 0.004 + 0.02 * jump + 0.01 * hover;
  vec3 colour;
  colour.r = picture(vec2(at.x + shift + split, at.y)).r;
  colour.g = picture(vec2(at.x + shift, at.y)).g;
  colour.b = picture(vec2(at.x + shift - split, at.y)).b;
  colour *= 0.92 + 0.08 * sin(at.y * size.y * 1.5);
  return vec4(colour, 1.0);
}
`,
  },
  {
    name: 'Vaivorykštė',
    blend: 'color-dodge',
    code: `// Vaivorykštės atspindys, slystantis paskui pelę.
vec4 card(vec2 at) {
  float bend = noise(at * 4.0 + time * 0.2) * 0.6;
  float place = (at.x + at.y) * 1.4 + bend + (pointer.x + pointer.y) * 1.5 + time * 0.08;
  vec3 colour = 0.5 + 0.5 * cos(6.2832 * (place + vec3(0.0, 0.33, 0.67)));
  return vec4(colour, 0.45);
}
`,
  },
  {
    name: 'Kibirkštys',
    blend: 'screen',
    code: `// Kylančios kibirkštys retumo spalva.
vec4 card(vec2 at) {
  float light = 0.0;
  for (int i = 0; i < 3; i++) {
    float layer = float(i);
    vec2 grid = vec2(9.0 + layer * 5.0, 7.0 + layer * 4.0);
    vec2 p = at * grid + vec2(0.0, time * (0.9 + layer * 0.5));
    vec2 cell = floor(p);
    vec2 spot = vec2(random(cell), random(cell + 7.3)) * 0.7 + 0.15;
    spot.x += sin(time * 2.0 + random(cell) * 6.28) * 0.12;
    float on = step(0.55, random(cell + seed));
    light += on * smoothstep(0.13, 0.0, distance(fract(p), spot)) * (0.6 + 0.4 * sin(time * 5.0 + random(cell) * 30.0));
  }
  return vec4(mix(rarity, vec3(1.0), 0.4) * light, 1.0);
}
`,
  },
  {
    name: 'Energija',
    blend: 'screen',
    code: `// Energija, tekanti kortos kraštais.
vec4 card(vec2 at) {
  vec2 p = at * size;
  float edge = min(min(p.x, size.x - p.x), min(p.y, size.y - p.y)) / size.x;
  float flow = noise(vec2(atan(at.y - 0.5, at.x - 0.5) * 6.0, time * 1.5)) * 0.6
             + noise(at * 14.0 - time * 1.2) * 0.4;
  float light = smoothstep(0.02 + 0.13 * flow, 0.0, edge);
  return vec4(rarity * light * 1.6 + vec3(1.0) * pow(light, 6.0), 1.0);
}
`,
  },
  {
    name: 'Paveikslėlių keitimas',
    picture: true,
    code: `// Pasukus kortą, pirmas paveikslėlis pereina į antrą.
vec4 card(vec2 at) {
  float edge = noise(at * 9.0) * 0.35;
  float part = smoothstep(edge, edge + 0.25, pointer.x * 1.4 - 0.2);
  vec4 colour = mix(picture(at), picture2(at), part);
  float glow = part * (1.0 - part) * 4.0;
  return vec4(colour.rgb + rarity * glow * 0.5, 1.0);
}
`,
  },
]
