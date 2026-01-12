import * as THREE from 'three';

const vertexShader = `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 pos = position;
    pos.y += sin(pos.x * 2.0 + uTime * 2.0) * 0.1;
    pos.y += cos(pos.z * 2.0 + uTime * 2.0) * 0.1;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const fragmentShader = `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float strength = step(0.1, abs(distance(vUv, vec2(0.5)) - 0.35));
    strength = 1.0 - strength;
    strength *= (sin(uTime * 2.0 + vUv.x * 10.0) + 1.0) / 2.0 * 0.5 + 0.5;

    gl_FragColor = vec4(uColor, strength * 0.7);
  }
`;

export const createTeleporterMaterial = (color: THREE.Color) => {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: color },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
};
