import * as THREE from 'three';

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform float uTime;
  varying vec2 vUv;

  // 2D simplex noise function
  vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
  float snoise(vec2 v){
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy) );
    vec2 x0 = v -   i + dot(i, C.xx);
    vec2 i1;
    i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod(i, 289.0);
    vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 )) + i.x + vec3(0.0, i1.x, 1.0 ));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
    m = m*m ;
    m = m*m ;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
    vec3 g;
    g.x  = a0.x  * x0.x  + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  void main() {
      vec2 pos = vUv * 2.0 - 1.0;
      float noise = snoise(pos * 2.0 + uTime * 0.1);

      vec3 color1 = vec3(1.0, 0.7, 0.9); // Pink
      vec3 color2 = vec3(0.7, 0.9, 1.0); // Light Blue
      vec3 color3 = vec3(0.9, 1.0, 0.7); // Light Green/Yellow

      vec3 color = mix(color1, color2, smoothstep(-1.0, 1.0, sin(pos.x * 2.0 + uTime * 0.5)));
      color = mix(color, color3, smoothstep(-1.0, 1.0, cos(pos.y * 2.0 + uTime * 0.5)));

      color += (noise * 0.15);
      
      // Sparkle effect
      float sparkleNoise = snoise(vUv * 50.0 + sin(uTime * 5.0));
      if (sparkleNoise > 0.95) {
          color += vec3(0.5);
      }
      
      gl_FragColor = vec4(color, 1.0);
  }
`;

export const createNextLevelPortalMaterial = () => {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
};
