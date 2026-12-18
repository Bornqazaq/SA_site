import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../util';

// Background of the skill tree, drawn by a small WebGL shader:
// - slowly floating lava blobs (orange, red, lava, coral) on a dark base with a vignette;
// - water ripples: each drop sends out a wave packet that refracts the lava under it,
//   with a bright crest, a darker trough and a flash at the centre. Waves of several drops add up.
// Without WebGL it falls back to the CSS blobs (.cp-lava). The canvas never catches clicks.

export type Drop = { id: number; x: number; y: number }; // id = performance.now() of the click, x/y in px of the stage

const MAX_DROPS = 8;
const RESOLUTION = .6; // the picture is soft, so it is rendered at 60% size and scaled up

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAGMENT = `
precision highp float;
uniform vec2 uSize;            // stage size in CSS px
uniform float uScale;          // canvas px per CSS px
uniform float uTime;           // seconds
uniform vec3 uDrops[${MAX_DROPS}];  // x, y in CSS px, start time in seconds (negative = empty slot)

float blob(vec2 p, vec2 c, float r) {
  float d = length(p - c) / r;
  return exp(-d * d * 1.6);
}

// Lava blobs; p in CSS px.
vec3 lava(vec2 p) {
  float m = max(uSize.x, uSize.y);
  vec2 q = p / m, s = uSize / m;
  float t = uTime * 0.22;
  vec3 col = vec3(0.047, 0.035, 0.031);
  col += vec3(1.00, 0.33, 0.00) * 0.42 * blob(q, s * vec2(0.22 + 0.16 * sin(t * 1.1), 0.25 + 0.14 * cos(t * 0.9)), 0.36);
  col += vec3(0.80, 0.10, 0.10) * 0.36 * blob(q, s * vec2(0.80 + 0.14 * cos(t * 0.8), 0.20 + 0.16 * sin(t * 1.3)), 0.40);
  col += vec3(1.00, 0.45, 0.00) * 0.30 * blob(q, s * vec2(0.45 + 0.20 * sin(t * 0.7 + 2.0), 0.80 + 0.12 * cos(t * 1.2)), 0.34);
  col += vec3(1.00, 0.44, 0.38) * 0.28 * blob(q, s * vec2(0.82 + 0.12 * sin(t * 1.4 + 1.0), 0.70 + 0.16 * sin(t * 0.6)), 0.30);
  col += vec3(0.95, 0.20, 0.05) * 0.24 * blob(q, s * vec2(0.50 + 0.25 * cos(t * 0.5 + 4.0), 0.45 + 0.20 * sin(t * 0.75 + 1.0)), 0.30);
  // Vignette keeps the edges dark so the nodes stay readable.
  vec2 v = (p / uSize - vec2(0.5, 0.4)) * vec2(1.4, 1.2);
  return col * mix(1.0, 0.22, smoothstep(0.25, 1.0, length(v)));
}

// One wave packet: a few crests that travel outward at 'speed' and fade with time and distance.
float packet(float dist, float age, float speed, float width) {
  float x = dist - age * speed;
  return sin(x * 0.085) * exp(-x * x / (2.0 * width * width));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uScale - gl_FragCoord.y) / uScale;
  vec2 shift = vec2(0.0);
  float height = 0.0, flash = 0.0;
  for (int i = 0; i < ${MAX_DROPS}; i++) {
    vec3 d = uDrops[i];
    float age = uTime - d.z;
    if (d.z < 0.0 || age < 0.0 || age > 3.2) continue;
    vec2 dir = p - d.xy;
    float dist = length(dir);
    float fade = exp(-age * 1.15) / (1.0 + dist * 0.0035);
    // Main ring plus a slower, weaker echo, like a real drop.
    float h = (packet(dist, age, 300.0, 42.0) + 0.55 * packet(dist, age - 0.18, 190.0, 30.0)) * fade;
    height += h;
    shift += (dist > 0.5 ? dir / dist : vec2(0.0)) * h;
    flash += exp(-dist * dist / 300.0) * exp(-age * 9.0);
  }
  vec3 col = lava(p - shift * 22.0);                              // refraction
  col += vec3(1.0, 0.62, 0.42) * max(height, 0.0) * 0.32;         // bright crest
  col -= vec3(0.05, 0.035, 0.03) * max(-height, 0.0) * 1.4;       // darker trough
  col += vec3(1.0, 0.82, 0.68) * flash * 0.75;                    // splash at the centre
  gl_FragColor = vec4(col, 1.0);
}`;

export function LavaWater({ drops }: { drops: Drop[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(drops);
  const [failed, setFailed] = useState(false);
  latest.current = drops;

  useEffect(() => {
    const el = canvas.current!;
    const gl = el.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    const program = gl && buildProgram(gl);
    if (!gl || !program) { setFailed(true); return; }

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const uSize = gl.getUniformLocation(program, 'uSize'), uScale = gl.getUniformLocation(program, 'uScale');
    const uTime = gl.getUniformLocation(program, 'uTime'), uDrops = gl.getUniformLocation(program, 'uDrops');

    let width = 1, height = 1;
    const resize = () => {
      width = el.clientWidth || 1; height = el.clientHeight || 1;
      el.width = Math.ceil(width * RESOLUTION); el.height = Math.ceil(height * RESOLUTION);
      gl.viewport(0, 0, el.width, el.height);
      if (quiet) draw(performance.now());
    };
    const start = performance.now(), quiet = reducedMotion(), slots = new Float32Array(MAX_DROPS * 3);
    const draw = (now: number) => {
      slots.fill(-1);
      latest.current.slice(-MAX_DROPS).forEach((d, i) => slots.set([d.x, d.y, (d.id - start) / 1000], i * 3));
      gl.uniform2f(uSize, width, height); gl.uniform1f(uScale, RESOLUTION);
      gl.uniform1f(uTime, quiet ? 20 : (now - start) / 1000); gl.uniform3fv(uDrops, slots);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el); resize();
    let frame = 0;
    const loop = (now: number) => { draw(now); frame = requestAnimationFrame(loop); };
    if (!quiet) frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); ro.disconnect(); };
  }, []);

  if (failed) return <div className="cp-lava" aria-hidden="true"><i /><i /><i /><i /></div>;
  return <canvas ref={canvas} className="cp-water" aria-hidden="true" />;
}

function buildProgram(gl: WebGLRenderingContext) {
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    return s;
  };
  const vs = shader(gl.VERTEX_SHADER, VERTEX), fs = shader(gl.FRAGMENT_SHADER, FRAGMENT);
  if (!vs || !fs) return null;
  const program = gl.createProgram()!;
  gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  return program;
}
