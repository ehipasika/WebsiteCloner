"use client";

import { useEffect, useRef } from "react";

import styles from "./Homunculus.module.css";

const VERTEX_SHADER = `
  attribute vec2 aPosition;
  void main() {
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  uniform vec2 uResolution;
  uniform float uTime;

  float angularDistance(float a, float b) {
    return abs(atan(sin(a - b), cos(a - b)));
  }

  float arcWindow(float angle, float center, float width) {
    float distanceToCenter = angularDistance(angle, center) / width;
    return exp(-distanceToCenter * distanceToCenter * 2.15);
  }

  float ellipse(vec2 point, vec2 center, vec2 scale, float rotation) {
    float cosine = cos(rotation);
    float sine = sin(rotation);
    vec2 delta = point - center;
    vec2 rotated = vec2(
      cosine * delta.x - sine * delta.y,
      sine * delta.x + cosine * delta.y
    ) / scale;
    return exp(-dot(rotated, rotated) * 1.35);
  }

  float hash(vec2 point) {
    return fract(sin(dot(point, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    vec2 point = (gl_FragCoord.xy * 2.0 - uResolution.xy) / min(uResolution.x, uResolution.y);
    float time = uTime;

    float atmosphere = 0.0;
    atmosphere += ellipse(point, vec2(-0.82 + sin(time * 0.115) * 0.18, 0.52 + cos(time * 0.073) * 0.08), vec2(1.55, 0.34), -0.31 + sin(time * 0.052) * 0.08) * 0.038;
    atmosphere += ellipse(point, vec2(0.72 + cos(time * 0.092) * 0.21, 0.17 + sin(time * 0.064) * 0.10), vec2(1.34, 0.46), 0.18 + cos(time * 0.047) * 0.09) * 0.032;
    atmosphere += ellipse(point, vec2(-0.10 + cos(time * 0.078) * 0.20, -0.62 + sin(time * 0.084) * 0.15), vec2(1.62, 0.30), 0.24) * 0.027;
    atmosphere += ellipse(point, vec2(sin(time * 0.087) * 0.34, 0.03 + cos(time * 0.059) * 0.12), vec2(0.88, 0.78), -0.10) * 0.016;

    float portraitLayout = step(1.0, uResolution.x / uResolution.y);
    float radius = mix(1.77, 0.755, portraitLayout);
    float ringDistance = abs(length(point) - radius);
    float angle = atan(point.y, point.x);
    float hairline = exp(-pow(ringDistance / 0.0023, 2.0));
    float halo = exp(-pow(ringDistance / 0.0125, 2.0));

    float upperLeft = arcWindow(angle, 2.73 - time * 0.150 + sin(time * 0.31) * 0.035, 0.30);
    float upperRight = arcWindow(angle, 0.66 - time * 0.108 + sin(time * 0.27 + 2.1) * 0.025, 0.19);
    float lower = arcWindow(angle, -1.56 - time * 0.074 + sin(time * 0.19 + 0.8) * 0.045, 0.73);
    float upperLeftPulse = 0.90 + sin(time * 0.74) * 0.10;
    float upperRightPulse = 0.86 + sin(time * 0.61 + 1.7) * 0.14;
    float lowerPulse = 0.92 + sin(time * 0.49 + 3.0) * 0.08;
    float arcLight = upperLeft * upperLeftPulse * 0.46
      + upperRight * upperRightPulse * 0.24
      + lower * lowerPulse * 0.62;
    float ringLight = arcLight * (hairline * 0.47 + halo * 0.16);

    float subtleRing = hairline * 0.010;
    float dither = (hash(gl_FragCoord.xy + floor(time * 12.0)) - 0.5) * 0.0014;
    vec3 colour = vec3(0.0105, 0.0115, 0.0125) + vec3(atmosphere + ringLight + subtleRing + dither);
    gl_FragColor = vec4(colour, 1.0);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function EntryAtmosphere() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: "high-performance",
    });
    if (!gl) return;

    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vertexShader || !fragmentShader) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    const buffer = gl.createBuffer();
    const positionLocation = gl.getAttribLocation(program, "aPosition");
    const resolutionLocation = gl.getUniformLocation(program, "uResolution");
    const timeLocation = gl.getUniformLocation(program, "uTime");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    gl.useProgram(program);
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    const resize = () => {
      const density = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.max(1, Math.round(canvas.clientWidth * density));
      const height = Math.max(1, Math.round(canvas.clientHeight * density));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
    };

    const startedAt = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      resize();
      gl.uniform2f(resolutionLocation, canvas.width, canvas.height);
      gl.uniform1f(timeLocation, (now - startedAt) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(frame);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
    };
  }, []);

  return <canvas ref={canvasRef} className={styles.entryAtmosphere} aria-hidden="true" />;
}
