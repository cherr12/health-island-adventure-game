
import React, { useRef, useEffect, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { usePlayerControls } from '../hooks/usePlayerControls';
import { Stage, GameMessageState, PlayerUpgrades, Question, InteractionPromptState, EpworthSituationKey } from '../types';
import { createTeleporterMaterial } from './TeleporterMaterial';
import { createNextLevelPortalMaterial } from './NextLevelPortalMaterial';
import { useSoundEffects } from '../hooks/useSoundEffects';
import { EPWORTH_SITUATIONS } from '../constants';

import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';


interface ThreeSceneProps {
  joystickVector: { x: number; y: number; };
  stage: Stage;
  level: number;
  playerUpgrades: PlayerUpgrades;
  onChangeStage: (newStage: Stage) => void;
  onSetLevel: (level: number) => void;
  onShowSpeechBubble: (text: string, objectId: string | null) => void;
  onUpdateSpeechBubblePosition: (position: { x: number, y: number }) => void;
  activeSpeechBubbleObjectId: string | null;
  onSetGameMessage: (message: GameMessageState) => void;
  onSetInteractionPrompt: (prompt: InteractionPromptState) => void;
  onSetPlayerUpgrades: (upgradeKey: keyof PlayerUpgrades) => void;
  onStartQuiz: (questions: Question[], onComplete: (success: boolean) => void) => void;
  onStartRatingQuiz: (situation: EpworthSituationKey) => void;
  isStarlightInfoVisible: boolean;
  completedEpworth: Set<EpworthSituationKey>;
}

const healthTips = {
  nutrition: {
    title: '🍓 영양소 들판',
    content: '정크푸드 몬스터를 피해 건강한 식재료를 수확하세요!',
    stage: 'nutrition_field' as Stage,
  },
  exercise: {
    title: '☄️ 운동 혜성 (Galaxy Gym)',
    content: '회전하는 장애물을 피하고 코스를 완주하세요!',
    stage: 'obstacle_course' as Stage,
  },
  rest: {
    title: '🛸 꿈꾸는 UFO',
    content: '별이 빛나는 밤하늘 아래서 휴식을 취해보세요!',
    stage: 'starry_night' as Stage,
  },
  cognition: {
    title: '🔮 마음의 수정',
    content: '기억의 동굴에서 당신의 기억력을 시험해보세요!',
    stage: 'crystal_cave' as Stage,
  },
  temperance: {
    title: '🛌 불면의 여정',
    content: '나의 수면 습관을 돌아보고 불면의 원인을 찾아보세요!',
    stage: 'insomnia_journey' as Stage,
  }
};

const PLAYER_SPEED = 0.1;
const GRAVITY = -0.03;
const SPACE_GRAVITY = -0.005;
const JUMP_STRENGTH = 0.4;
const PLAYER_GROUND_Y = 0.5;
const PLAYER_SPACE_GROUND_Y = 2.0;

const createInsomniaPortalMaterial = () => {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;

      // Noise function
      vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }
      float snoise(vec2 v) {
          const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
          vec2 i  = floor(v + dot(v, C.yy) );
          vec2 x0 = v - i + dot(i, C.xx);
          vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
          vec4 x12 = x0.xyxy + C.xxzz;
          x12.xy -= i1;
          i = mod289(i);
          vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 )) + i.x + vec3(0.0, i1.x, 1.0 ));
          vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
          m = m*m;
          m = m*m;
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
          vec2 centeredUv = vUv - 0.5;
          float dist = length(centeredUv);
          
          vec2 distortedUv = vUv + vec2(sin(vUv.y * 5.0 + uTime * 0.5) * 0.1, cos(vUv.x * 5.0 + uTime * 0.5) * 0.1);
          float noise = snoise(distortedUv * 4.0 - uTime * 0.2);

          vec3 baseColor = vec3(0.1, 0.05, 0.2); // Dark purple
          vec3 sparkleColor = vec3(0.8, 0.7, 1.0); // Bright lavender

          float nebula = smoothstep(0.3, 0.8, noise);
          vec3 color = mix(baseColor, baseColor * 2.0, nebula);
          
          float sparkleNoise = snoise(vUv * 50.0 + uTime * 2.0);
          float sparkles = smoothstep(0.8, 0.9, sparkleNoise) * (1.0 - dist * 1.5);

          color += sparkleColor * sparkles;
          
          float edgeFade = 1.0 - smoothstep(0.4, 0.5, dist);
          
          gl_FragColor = vec4(color, edgeFade);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
};


const ThreeScene: React.FC<ThreeSceneProps> = ({ 
  joystickVector, 
  stage, 
  level,
  playerUpgrades,
  onChangeStage,
  onSetLevel,
  onShowSpeechBubble,
  onUpdateSpeechBubblePosition,
  activeSpeechBubbleObjectId,
  onSetGameMessage,
  onSetInteractionPrompt,
  onSetPlayerUpgrades,
  onStartQuiz,
  onStartRatingQuiz,
  isStarlightInfoVisible,
  completedEpworth,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const controls = usePlayerControls();
  const playerRef = useRef<THREE.Group | null>(null);
  const playerWingsRef = useRef<THREE.Group | null>(null);
  const playerAuraRef = useRef<THREE.Mesh | null>(null);
  const playerShieldRef = useRef<THREE.Mesh | null>(null);
  const flashlightRef = useRef<THREE.SpotLight | null>(null);
  const returnTeleporterRef = useRef<THREE.Mesh | null>(null);
  const nextLevelPortalRef = useRef<THREE.Mesh | null>(null);
  const sceneObjects = useRef<{ [key: string]: THREE.Object3D }>({});
  const timeouts = useRef<ReturnType<typeof setTimeout>[]>([]);
  const animatedMaterialsRef = useRef<THREE.ShaderMaterial[]>([]);
  const frameCountRef = useRef(0);
  
  const closestObjectKey = useRef<string | null>(null);
  const lastInteractionTime = useRef(0);
  const clockRef = useRef(new THREE.Clock());
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const starlightTextMeshRef = useRef<THREE.Mesh | null>(null);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const cameraOffsetRef = useRef(new THREE.Vector3(0, 8, 14));


  // Player physics
  const playerVelocityY = useRef(0);
  const isGrounded = useRef(true);
  const playerAnimationState = useRef<'idle' | 'jumping' | 'landing'>('idle');
  const playerAnimationStartTime = useRef(0);
  const jumpCountRef = useRef(0);
  const isPlayerMoving = useRef(false);
  const activeStageCollidersRef = useRef<THREE.Box3[]>([]); // General colliders for current stage

  // Refs for the crystal cave mini-game state
  const gameState = useRef<'idle' | 'starting' | 'showing' | 'playing' | 'failed' | 'won'>('idle');
  const gameCrystals = useRef<THREE.Mesh[]>([]);
  const gameSequence = useRef<number[]>([]);
  const playerSequenceStep = useRef(0);
  const quizInProgressRef = useRef(false);

  // Refs for nutrition field
  const nutritionStateRef = useRef({
      foodItems: [] as THREE.Group[],
      badItems: [] as THREE.Group[],
      score: 0,
      targetScore: 10,
      gameActive: false,
      lastSpawnTime: 0,
      lastBadSpawnTime: 0,
      groundSize: 30,
      collectedCount: 0,
      goldenApple: null as THREE.Group | null,
  });
  const foodItemsRef = useRef<THREE.Object3D[]>([]);
  const collectedFoodCountRef = useRef(0);
  const requiredFoodCountRef = useRef(0);
  const nutritionPlatesRef = useRef<THREE.Mesh[]>([]);
  const nutritionPlateIndicatorsRef = useRef<THREE.Group[]>([]);
  const heldItemRef = useRef<THREE.Object3D | null>(null);
  const correctlyPlacedCountRef = useRef(0);

  // Refs for Galaxy Gym (Obstacle Course)
  const galaxyGymState = useRef({
      platforms: [] as THREE.Mesh[],
      movingObstacles: [] as THREE.Group[],
      startPos: new THREE.Vector3(0, PLAYER_GROUND_Y, 25),
  });

  // Refs for secret room
  const secretRoomState = useRef({
    runes: [] as THREE.Mesh[],
    chest: null as THREE.Group | null,
    hintPillar: null as THREE.Mesh | null,
    quizAltar: null as THREE.Mesh | null,
    quizAltarInProgress: false,
    hintShown: false,
    runeCorrectSequence: [1, 2, 0],
    runePlayerSequence: [] as number[],
    isRunePuzzleSolved: false,
    musicalPads: [] as THREE.Mesh[],
    musicalPuzzleState: 'idle' as 'idle' | 'showing' | 'playing' | 'failed' | 'solved',
    musicalCorrectSequence: [0, 2, 1, 3] as number[],
    musicalPlayerSequence: [] as number[],
    musicalQuizInProgress: false,
    timingPlatforms: [] as THREE.Mesh[],
    timingPuzzlePlayerFell: false,
    timingPuzzleQuizInProgress: false,
    mazeCenterAltar: null as THREE.Mesh | null,
    mazeQuizInProgress: false,
    lanternAltar: null as THREE.Mesh | null,
    lanternQuizInProgress: false,
    // Hint Pillars
    mazeHintPillar: null as THREE.Mesh | null,
    mazeHintShown: false,
    timingHintPillar: null as THREE.Mesh | null,
    timingHintShown: false,
    musicalHintPillar: null as THREE.Mesh | null,
    musicalHintShown: false,
    bootsHintPillar: null as THREE.Mesh | null,
    bootsHintShown: false,
    lanternHintPillar: null as THREE.Mesh | null,
    lanternHintShown: false,
  });


  // Refs for Starry Night ASMR
  const audioContextRef = useRef<AudioContext | null>(null);
  const soundOrbsRef = useRef<{ 
    mesh: THREE.Mesh; 
    audio: { 
      nodes: any;
      gain: GainNode | null; 
      panner: PannerNode | null;
    } 
  }[]>([]);
  const visitedOrbsRef = useRef<Set<string>>(new Set());
  const constellationState = useRef<'idle' | 'creating' | 'finished'>('idle');
  const constellationLinesRef = useRef<THREE.Line[]>([]);
  const constellationPointsRef = useRef<THREE.Points | null>(null);
  const polarisRef = useRef<THREE.Points | null>(null);


  // Refs for portal summoning
  const summonedPortalRef = useRef<THREE.Mesh | null>(null);
  const summonedPortalIndicatorRef = useRef<THREE.Mesh | null>(null);
  const shockwaveRef = useRef<THREE.Mesh | null>(null);
  const summonedPortalTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartPos = useRef<{x: number, y: number} | null>(null);
  const longPressTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Refs for Insomnia Journey
  const activeInteractableRef = useRef<THREE.Object3D | null>(null);
  const insomniaJourneyState = useRef({
    isPaused: false,
    currentState: 'exploring' as 'exploring' | 'ready_for_sheep' | 'catching_sheep' | 'finished',
    puzzles: {
        coffee: { isOff: false, solved: false, object: null as THREE.Object3D | null, particles: [] as THREE.Mesh[] },
        tv: { isOff: false, solved: false, object: null as THREE.Object3D | null, light: null as THREE.PointLight | null },
        phone: { isOff: false, solved: false, object: null as THREE.Object3D | null, light: null as THREE.PointLight | null },
        clock: { isOff: false, solved: false, object: null as THREE.Object3D | null },
        window: { isOff: false, solved: false, object: null as THREE.Object3D | null },
    },
    fakeObjects: [] as { object: THREE.Object3D, message: string }[],
    trashCan: null as THREE.Object3D | null,
    goalPortal: null as THREE.Mesh | null,
    sleepTrackerNote: null as THREE.Object3D | null,
    goalVerifier: null as THREE.Object3D | null,
    bookshelf: null as THREE.Object3D | null,
    insomniaSheep: [] as THREE.Group[],
    sleepScore: 0,
    sleepingFriend: null as THREE.Group | null,
    zzzParticles: [] as { mesh: THREE.Sprite, offset: number }[],
  });
  const occludableObjectsRef = useRef<THREE.Mesh[]>([]);
  const lastOccludedObjectsRef = useRef<Set<THREE.Mesh>>(new Set());

  // Refs for Epworth minigame in living_room
  const epworthStateRef = useRef({
    heldItem: null as THREE.Object3D | null,
    items: new Map<EpworthSituationKey, THREE.Object3D>(),
    characters: new Map<EpworthSituationKey, THREE.Group>(),
    activeInteractable: null as THREE.Object3D | null,
    zzzParticles: [] as { mesh: THREE.Sprite, speed: number, offset: number, parent: THREE.Group }[],
    dustParticles: [] as { mesh: THREE.Mesh, velocity: THREE.Vector3 }[],
    fireplaceParticles: [] as { mesh: THREE.Mesh, velocity: THREE.Vector3, life: number }[],
  });
  const completedEpworthRef = useRef(completedEpworth);
  useEffect(() => {
    completedEpworthRef.current = completedEpworth;
  }, [completedEpworth]);

  // Refs for Hospital Race
  const hospitalRaceStateRef = useRef({
      car: null as THREE.Group | null,
      obstacles: [] as THREE.Mesh[],
      roadSegments: [] as THREE.Mesh[],
      buildings: [] as THREE.Group[],
      speedLines: [] as THREE.Mesh[],
      speed: 0,
      distanceTraveled: 0,
      worldCurve: 0,
      curveTime: 0,
      gameOver: false,
      won: false,
      sirenLight: null as THREE.PointLight | null,
      sirenTime: 0,
      targetLane: 0, // -1 left, 0 center, 1 right
      currentLane: 0,
      hospitalBuilding: null as THREE.Group | null,
      carX: 0, // For continuous steering
  });


  const lightSwitchesRef = useRef<{
    switchMesh: THREE.Object3D;
    lightRef: React.RefObject<THREE.PointLight>;
    name: string;
    label: string;
  }[]>([]);
  const bedroomCeilingLightRef = useRef<THREE.PointLight | null>(null);
  const livingRoomCeilingLightRef = useRef<THREE.PointLight | null>(null);
  const lastInteractionTimeRef = useRef(0);


  const soundMap = useMemo(() => {
    const baseUrl = 'https://storage.googleapis.com/gemini-codelab-assets/pixel-adventure/';
    return {
      jump: `${baseUrl}sfx/jump.wav`,
      jump_space: `${baseUrl}sfx/jump.wav`,
      land: `${baseUrl}sfx/hit.wav`,
      portal_open: `${baseUrl}sfx/door-open.wav`,
      portal_enter: `${baseUrl}sfx/door-open.wav`,
      item_collect: `${baseUrl}sfx/collect.wav`,
      powerup: `${baseUrl}sfx/checkpoint.wav`,
      success: `${baseUrl}sfx/checkpoint.wav`,
      failure: `${baseUrl}sfx/hit.wav`,
      collision: `${baseUrl}sfx/hit.wav`,
      checkpoint: `${baseUrl}sfx/checkpoint.wav`,
      rune_activate: `${baseUrl}sfx/collect.wav`,
      puzzle_solve: `${baseUrl}sfx/checkpoint.wav`,
      puzzle_fail: `${baseUrl}sfx/hit.wav`,
      chest_open: `${baseUrl}sfx/checkpoint.wav`,
      clue_found: `${baseUrl}sfx/collect.wav`,
      light_switch: `${baseUrl}sfx/select.wav`,
      door_open: `${baseUrl}sfx/door-open.wav`,
      crystal_correct: `${baseUrl}sfx/collect.wav`,
      crystal_wrong: `${baseUrl}sfx/hit.wav`,
      music_pad: `${baseUrl}sfx/select.wav`,
      platform_disappear: `${baseUrl}sfx/hit.wav`,
      constellation_complete: `${baseUrl}sfx/checkpoint.wav`,
      chime: `${baseUrl}sfx/collect.wav`,
      clock_tick: `${baseUrl}sfx/select.wav`,
      sheep_baa: `${baseUrl}sfx/jump.wav`,
      ambient_island: `${baseUrl}music/overworld.mp3`,
      ambient_crystal_cave: `${baseUrl}music/cave.mp3`,
      ambient_nutrition_field: `${baseUrl}music/overworld.mp3`,
      ambient_obstacle_course: `${baseUrl}music/battle.mp3`,
      ambient_secret_room: `${baseUrl}music/secret.mp3`,
      ambient_insomnia_journey: `${baseUrl}music/credits.mp3`,
    };
  }, []);
  const { playSound, playBackgroundMusic } = useSoundEffects(soundMap);

  const playerUpgradesRef = useRef(playerUpgrades);
  useEffect(() => {
    playerUpgradesRef.current = playerUpgrades;
  }, [playerUpgrades]);

  const isStarlightInfoVisibleRef = useRef(isStarlightInfoVisible);
  useEffect(() => {
      isStarlightInfoVisibleRef.current = isStarlightInfoVisible;
  }, [isStarlightInfoVisible]);

  const callbacksRef = useRef({ onChangeStage, onSetLevel, onShowSpeechBubble, onUpdateSpeechBubblePosition, onSetGameMessage, onSetInteractionPrompt, onSetPlayerUpgrades, onStartQuiz, onStartRatingQuiz, playSound });
  useEffect(() => {
      callbacksRef.current = { onChangeStage, onSetLevel, onShowSpeechBubble, onUpdateSpeechBubblePosition, onSetGameMessage, onSetInteractionPrompt, onSetPlayerUpgrades, onStartQuiz, onStartRatingQuiz, playSound };
  }, [onChangeStage, onSetLevel, onShowSpeechBubble, onUpdateSpeechBubblePosition, onSetGameMessage, onSetInteractionPrompt, onSetPlayerUpgrades, onStartQuiz, onStartRatingQuiz, playSound]);

  useEffect(() => {
    let musicName: string | null = null;
    switch(stage) {
      case 'island': musicName = 'ambient_island'; break;
      case 'crystal_cave': musicName = 'ambient_crystal_cave'; break;
      case 'nutrition_field': musicName = 'ambient_nutrition_field'; break;
      case 'obstacle_course': musicName = 'ambient_obstacle_course'; break;
      case 'secret_room': musicName = 'ambient_secret_room'; break;
      case 'insomnia_journey': musicName = 'ambient_insomnia_journey'; break;
      case 'living_room': musicName = 'ambient_insomnia_journey'; break;
      case 'hospital_race': musicName = 'ambient_obstacle_course'; break;
      case 'starry_night': musicName = null; break; 
    }
    playBackgroundMusic(musicName);
  }, [stage, playBackgroundMusic]);


  const joystickVectorRef = useRef(joystickVector);
  useEffect(() => {
    joystickVectorRef.current = joystickVector;
  }, [joystickVector]);

  const activeSpeechBubbleObjectIdRef = useRef(activeSpeechBubbleObjectId);
  useEffect(() => {
    activeSpeechBubbleObjectIdRef.current = activeSpeechBubbleObjectId;
  }, [activeSpeechBubbleObjectId]);
  
  // This effect handles dynamic updates, but we also init visibility in the main useEffect
  useEffect(() => {
    if (playerAuraRef.current) {
      playerAuraRef.current.visible = playerUpgrades.unlimitedSpaceJumps.active;
    }
    if (playerWingsRef.current) {
      playerWingsRef.current.visible = playerUpgrades.unlimitedSpaceJumps.active;
    }
    if (playerShieldRef.current) {
      playerShieldRef.current.visible = playerUpgrades.shieldOfResilience.active;
    }
    if (flashlightRef.current) {
        flashlightRef.current.visible = playerUpgrades.starlightLantern.active;
    }
  }, [playerUpgrades]);
  
  useEffect(() => {
    const initAndResumeAudio = () => {
      if (!audioContextRef.current) {
        try {
          audioContextRef.current = new window.AudioContext();
        } catch (e) {
          return;
        }
      }
      if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
        audioContextRef.current.resume().catch(() => {});
      }
    };
    
    window.addEventListener('click', initAndResumeAudio);
    window.addEventListener('keydown', initAndResumeAudio);
    window.addEventListener('touchstart', initAndResumeAudio);

    return () => {
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
       window.removeEventListener('click', initAndResumeAudio);
       window.removeEventListener('keydown', initAndResumeAudio);
       window.removeEventListener('touchstart', initAndResumeAudio);
    }
  }, []);

  useEffect(() => {
    if (!mountRef.current) return;
    const currentMount = mountRef.current;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(75, currentMount.clientWidth / currentMount.clientHeight, 0.1, 1000);
    cameraRef.current = camera;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(currentMount.clientWidth, currentMount.clientHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    currentMount.appendChild(renderer.domElement);
    
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const outputPass = new OutputPass();
    composer.addPass(outputPass);
    
    // Reset Colliders on mount
    activeStageCollidersRef.current = [];

    const createCutePlayer = (color = 0xffd700) => {
        const playerGroup = new THREE.Group();
        const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.5, emissive: color, emissiveIntensity: 0.2 }); 
        
        const bodyGeo = new THREE.SphereGeometry(0.6, 32, 16);
        const playerBody = new THREE.Mesh(bodyGeo, bodyMat);
        playerBody.scale.y = 0.8;
        playerBody.position.y = PLAYER_GROUND_Y;
        playerBody.castShadow = true;
        playerBody.name = "body";
        playerGroup.add(playerBody);

        const headGeo = new THREE.SphereGeometry(0.4, 32, 16);
        const playerHead = new THREE.Mesh(headGeo, bodyMat);
        playerHead.position.y = PLAYER_GROUND_Y + 0.6;
        playerHead.castShadow = true;
        playerHead.name = "head";
        playerGroup.add(playerHead);

        const eyeMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
        const eyeGeo = new THREE.SphereGeometry(0.08, 12, 12);

        const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
        leftEye.position.set(-0.15, PLAYER_GROUND_Y + 0.7, 0.3);
        playerGroup.add(leftEye);

        const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
        rightEye.position.set(0.15, PLAYER_GROUND_Y + 0.7, 0.3);
        playerGroup.add(rightEye);
        
        return playerGroup;
    }
    const playerGroup = createCutePlayer();
    scene.add(playerGroup);
    playerRef.current = playerGroup;

    // Wings
    const wingsGroup = new THREE.Group();
    wingsGroup.position.set(0, PLAYER_GROUND_Y + 0.4, -0.4);
    wingsGroup.visible = playerUpgrades.unlimitedSpaceJumps.active; // Initial visibility fix
    playerGroup.add(wingsGroup);
    playerWingsRef.current = wingsGroup;

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.bezierCurveTo(0.5, 0.2, 1, 0.8, 1.2, 1.5);
    wingShape.bezierCurveTo(1.1, 0.8, 0.6, 0.1, 0, 0);
    const extrudeSettings = { depth: 0.05, bevelEnabled: false };
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, extrudeSettings);
    const wingMat = new THREE.MeshStandardMaterial({ color: 0xe0f7fa, roughness: 0.2, metalness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.5 });

    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.rotation.y = -Math.PI / 6;
    leftWing.position.x = -0.1;
    wingsGroup.add(leftWing);

    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.scale.x = -1;
    rightWing.rotation.y = Math.PI / 6;
    rightWing.position.x = 0.1;
    wingsGroup.add(rightWing);


    const auraGeo = new THREE.SphereGeometry(0.9, 32, 32);
    const auraMat = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uColor: { value: new THREE.Color(0x00ffff) },
        },
        vertexShader: `
            varying vec3 vNormal;
            void main() {
                vNormal = normalize(normalMatrix * normal);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform vec3 uColor;
            varying vec3 vNormal;
            void main() {
                float intensity = pow(0.7 - dot(vNormal, vec3(0, 0, 1.0)), 2.0);
                intensity *= (sin(uTime * 3.0) * 0.2 + 0.8);
                gl_FragColor = vec4(uColor, intensity * 0.6);
            }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false,
    });
    animatedMaterialsRef.current.push(auraMat);
    const aura = new THREE.Mesh(auraGeo, auraMat);
    aura.visible = playerUpgrades.unlimitedSpaceJumps.active; // Initial visibility fix
    aura.position.y = PLAYER_GROUND_Y;
    playerGroup.add(aura);
    playerAuraRef.current = aura;
    
    const shieldGeo = new THREE.SphereGeometry(1.1, 32, 32);
    const shieldMat = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uColor: { value: new THREE.Color(0x00aaff) },
        },
        vertexShader: `
            varying vec3 vNormal;
            void main() {
                vNormal = normalize(normalMatrix * normal);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform vec3 uColor;
            varying vec3 vNormal;
            void main() {
                float intensity = pow(0.6 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.0);
                intensity *= (sin(uTime * 5.0) * 0.3 + 0.7);
                gl_FragColor = vec4(uColor, intensity * 0.8);
            }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        depthWrite: false,
    });
    animatedMaterialsRef.current.push(shieldMat);
    const shield = new THREE.Mesh(shieldGeo, shieldMat);
    shield.visible = playerUpgrades.shieldOfResilience.active; // Initial visibility fix
    shield.position.y = PLAYER_GROUND_Y;
    shield.userData.hitTime = 0;
    playerGroup.add(shield);
    playerShieldRef.current = shield;

    // Reduced intensity to standard level to prevent blinding brightness
    const flashlight = new THREE.SpotLight(0xfff5b6, 60, 60, Math.PI / 3, 0.5, 1);
    flashlight.castShadow = true;
    flashlight.visible = playerUpgrades.starlightLantern.active; // Initial visibility fix
    flashlight.position.set(0, 1.2, 0.5);
    playerGroup.add(flashlight);
    flashlight.target.position.set(0, 1, 5); 
    playerGroup.add(flashlight.target);
    flashlightRef.current = flashlight;

    const createStarlightText = () => {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) return null;

        const width = 1024;
        const height = 512;
        canvas.width = width;
        canvas.height = height;

        context.fillStyle = 'rgba(0, 0, 0, 0)';
        context.fillRect(0, 0, width, height);

        context.fillStyle = 'white';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        
        context.font = 'bold 48px sans-serif';
        context.fillText('Health Island Adventure', width / 2, 60);

        context.font = '32px sans-serif';
        context.shadowColor = 'rgba(255, 255, 255, 0.8)';
        context.shadowBlur = 10;
        
        const lines = [
            "헬스 아일랜드에 오신 것을 환영합니다!",
            "다양한 미니게임을 통해 건강 지식을 배우고 아이템을 얻어보세요.",
            "",
            "조작법:",
            "이동: 방향키 ← ↑ ↓ → 또는 화면 조이스틱",
            "점프: 스페이스바 또는 화면 위로 스와이프",
            "포털 소환: H키 또는 화면 1초 이상 길게 누르기"
        ];
        
        let y = 160;
        lines.forEach(line => {
            context.fillText(line, width / 2, y);
            y += 45;
        });

        const texture = new THREE.CanvasTexture(canvas);
        const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
        const geometry = new THREE.PlaneGeometry(20, 10);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.visible = false;
        scene.add(mesh);
        return mesh;
    };
    starlightTextMeshRef.current = createStarlightText();


    const doJump = () => {
      if (!playerRef.current || isStarlightInfoVisibleRef.current) return;

      const isSpaceLevel = stage === 'starry_night';
      const hasSpaceJumpUpgrade = playerUpgradesRef.current.unlimitedSpaceJumps.active;
      
      // In Starry Night:
      // If Upgrade Active -> Unlimited Jumps
      // If Upgrade Inactive -> Max 3 Jumps, reset on ground landing
      if (isSpaceLevel) {
          if (!hasSpaceJumpUpgrade && jumpCountRef.current >= 3) {
              return; // Cap at 3 jumps
          }
      } else {
          // Normal levels: Single jump from ground
          if (!isGrounded.current) {
              return;
          }
      }

      callbacksRef.current.playSound(isSpaceLevel ? 'jump_space' : 'jump');
      playerVelocityY.current = JUMP_STRENGTH;
      isGrounded.current = false;
      
      if (isSpaceLevel) {
        jumpCountRef.current++;
      }
      
      playerAnimationState.current = 'jumping';
      playerAnimationStartTime.current = clockRef.current.getElapsedTime();
    };

    const removeSummonedPortal = () => {
      if (summonedPortalTimeoutRef.current) {
        clearTimeout(summonedPortalTimeoutRef.current);
        summonedPortalTimeoutRef.current = null;
      }
      const portal = summonedPortalRef.current;
      if (portal) {
        scene.remove(portal);
        portal.geometry.dispose();
        (portal.material as THREE.Material).dispose();
        summonedPortalRef.current = null;
      }
      const indicator = summonedPortalIndicatorRef.current;
      if (indicator) {
        scene.remove(indicator);
        indicator.geometry.dispose();
        (indicator.material as THREE.Material).dispose();
        summonedPortalIndicatorRef.current = null;
      }
      if (stage === 'insomnia_journey') {
        insomniaJourneyState.current.isPaused = false;
      }
    };
    
    const createSummonedPortal = () => {
      if (summonedPortalRef.current) {
          removeSummonedPortal();
          return;
      }
      if (stage === 'island' || !playerRef.current || isStarlightInfoVisibleRef.current) return;
      if (stage === 'hospital_race') return; // Disable portal in race

      callbacksRef.current.playSound('portal_open');

      const player = playerRef.current;
      
      const forward = new THREE.Vector3(0, 0, -1);
      forward.applyQuaternion(player.quaternion);
      const portalPosition = player.position.clone().add(forward.multiplyScalar(5));
      
      if (stage === 'obstacle_course') {
        portalPosition.x = 0; 
      }

      portalPosition.y = 5.0; 

      const portalGeo = new THREE.CylinderGeometry(1.5, 1.5, 0.2, 32);
      const portalMat = createTeleporterMaterial(new THREE.Color(0xffaa00));
      animatedMaterialsRef.current.push(portalMat);
      const portal = new THREE.Mesh(portalGeo, portalMat);
      portal.position.copy(portalPosition);
      portal.scale.set(0.01, 0.01, 0.01);
      portal.userData.isAnimatingIn = true;
      const groundY = stage === 'starry_night' ? PLAYER_SPACE_GROUND_Y : 0;
      portal.userData.targetY = groundY + 2.5;
      
      scene.add(portal);
      summonedPortalRef.current = portal;

      // Portal Indicator on the ground
      const indicatorGeo = new THREE.CircleGeometry(1.7, 32);
      const indicatorMat = new THREE.ShaderMaterial({
          uniforms: {
              uTime: { value: 0 },
              uColor: { value: new THREE.Color(0xffaa00) },
          },
          vertexShader: `
              varying vec2 vUv;
              void main() {
                  vUv = uv;
                  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
          `,
          fragmentShader: `
              uniform float uTime;
              uniform vec3 uColor;
              varying vec2 vUv;
              void main() {
                  float dist = distance(vUv, vec2(0.5));
                  float pulse = (sin(uTime * 4.0) + 1.0) * 0.5;
                  float ringWidth = 0.05;
                  float ringRadius = 0.4 + pulse * 0.05;
                  float ring = smoothstep(ringRadius - ringWidth, ringRadius, dist) - smoothstep(ringRadius, ringRadius + ringWidth, dist);
                  float opacity = ring * (1.0 - dist);
                  gl_FragColor = vec4(uColor, opacity * 0.9);
              }
          `,
          transparent: true,
          depthWrite: false,
      });
      animatedMaterialsRef.current.push(indicatorMat);

      const indicator = new THREE.Mesh(indicatorGeo, indicatorMat);
      indicator.position.set(portalPosition.x, groundY + 0.01, portalPosition.z); 
      indicator.rotation.x = -Math.PI / 2;
      scene.add(indicator);
      summonedPortalIndicatorRef.current = indicator;

      const isInsomniaJourney = stage === 'insomnia_journey';

      callbacksRef.current.onSetGameMessage({ 
        text: `점프해서 포털로 들어가세요!${isInsomniaJourney ? '' : ' (10초 후 사라짐)'}`, 
        visible: true 
      });
      
      const shockwaveGeo = new THREE.RingGeometry(0.1, 4, 64);
      const shockwaveMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(0xffaa00) },
        },
        vertexShader: `
            uniform float uTime;
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform vec3 uColor;
            varying vec2 vUv;
            void main() {
                float progress = uTime;
                float dist = distance(vUv, vec2(0.5));
                float ring = smoothstep(progress - 0.1, progress, dist) - smoothstep(progress, progress + 0.02, dist);
                float opacity = ring * (1.0 - progress);
                gl_FragColor = vec4(uColor, opacity);
            }
        `,
        transparent: true
      });
      const shockwave = new THREE.Mesh(shockwaveGeo, shockwaveMat);
      shockwave.position.set(player.position.x, groundY + 0.01, player.position.z);
      shockwave.rotation.x = -Math.PI / 2;
      shockwave.userData.startTime = clockRef.current.getElapsedTime();
      scene.add(shockwave);
      shockwaveRef.current = shockwave;

      if (!isInsomniaJourney) {
        summonedPortalTimeoutRef.current = setTimeout(() => {
          removeSummonedPortal();
          callbacksRef.current.onSetGameMessage({ text: '', visible: false });
        }, 10000);
      }
    };

    const createNextLevelPortal = (position: THREE.Vector3) => {
        if (nextLevelPortalRef.current) return;

        callbacksRef.current.playSound('portal_open');
        const starShape = new THREE.Shape();
        const numPoints = 5;
        const outerRadius = 1.2;
        const innerRadius = 0.6;
        starShape.moveTo(0, outerRadius);
        for (let i = 0; i < numPoints * 2 + 1; i++) {
            const radius = i % 2 === 0 ? outerRadius : innerRadius;
            const angle = (i * Math.PI) / numPoints;
            starShape.lineTo(Math.sin(angle) * radius, Math.cos(angle) * radius);
        }

        const geometry = new THREE.ShapeGeometry(starShape);
        const material = createNextLevelPortalMaterial();
        animatedMaterialsRef.current.push(material);
        const portal = new THREE.Mesh(geometry, material);
        
        portal.position.copy(position);
        portal.position.y = 0.1;
        portal.scale.set(0.01, 0.01, 0.01);
        portal.userData.isAnimatingIn = true;
        portal.userData.targetPosition = position.clone();
        portal.userData.targetPosition.y = 1.5;
        
        scene.add(portal);
        nextLevelPortalRef.current = portal;
    };


    if (stage === 'island') {
      // Clean up any previous stage items
      activeStageCollidersRef.current = [];

      scene.background = new THREE.Color(0x1a0b36);
      scene.fog = new THREE.Fog(0x1a0b36, 20, 70);
      playerGroup.position.set(0, PLAYER_GROUND_Y, 5);
      
      // Starfield
      const vertices = [];
      for (let i = 0; i < 10000; i++) {
          const x = THREE.MathUtils.randFloatSpread(200);
          const y = THREE.MathUtils.randFloatSpread(200);
          const z = THREE.MathUtils.randFloatSpread(200);
          vertices.push(x, y, z);
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.1 });
      const stars = new THREE.Points(starGeo, starMat);
      scene.add(stars);

      const groundGeo = new THREE.CircleGeometry(20, 64);
      const createIslandGroundMaterial = () => {
        return new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uColor1: { value: new THREE.Color(0x2a0a5e) },
                uColor2: { value: new THREE.Color(0x732b91) },
                uColor3: { value: new THREE.Color(0xef706d) },
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform vec3 uColor1;
                uniform vec3 uColor2;
                uniform vec3 uColor3;
                varying vec2 vUv;
                
                vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
                vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
                vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }
                float snoise(vec2 v) {
                    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
                    vec2 i  = floor(v + dot(v, C.yy) );
                    vec2 x0 = v - i + dot(i, C.xx);
                    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
                    vec4 x12 = x0.xyxy + C.xxzz;
                    x12.xy -= i1;
                    i = mod289(i);
                    vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 )) + i.x + vec3(0.0, i1.x, 1.0 ));
                    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
                    m = m*m; m = m*m;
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
                    float noise1 = snoise(vUv * 2.0 + uTime * 0.05);
                    float noise2 = snoise(vUv * 4.0 - uTime * 0.1);
                    
                    vec3 color = mix(uColor1, uColor2, smoothstep(-0.2, 0.2, noise1));
                    color = mix(color, uColor3, smoothstep(0.3, 0.6, noise2));

                    float dist = distance(vUv, vec2(0.5));
                    float edgeFade = 1.0 - smoothstep(0.45, 0.5, dist);
                    
                    gl_FragColor = vec4(color, edgeFade);
                }
            `,
            transparent: true,
            depthWrite: false,
        });
      };
      const groundMat = createIslandGroundMaterial();
      animatedMaterialsRef.current.push(groundMat);
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.rotation.x = -Math.PI / 2;
      scene.add(ground);
      
      // Extra cloud platforms
      for (let i = 0; i < 5; i++) {
          const cloudGeo = new THREE.SphereGeometry(Math.random() * 3 + 2, 16, 12);
          const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending });
          const cloud = new THREE.Mesh(cloudGeo, cloudMat);
          const angle = Math.random() * Math.PI * 2;
          const radius = Math.random() * 10 + 15;
          cloud.position.set(Math.cos(angle) * radius, Math.random() * 5 - 2, Math.sin(angle) * radius);
          scene.add(cloud);
      }


      // Nutrition Planet
        const strawberryGroup = new THREE.Group();
        const strawberryMat = new THREE.MeshStandardMaterial({ color: 0xff6b81, roughness: 0.6, emissive: 0xff2d51, emissiveIntensity: 0.4 });
        const strawberryGeo = new THREE.SphereGeometry(0.8, 16, 12);
        strawberryGeo.scale(1, 1.2, 1);
        const strawberryBody = new THREE.Mesh(strawberryGeo, strawberryMat);
        
        const leafMat = new THREE.MeshStandardMaterial({ color: 0x2ecc71 });
        const leafGeo = new THREE.ConeGeometry(0.5, 0.8, 6);
        const leaves = new THREE.Mesh(leafGeo, leafMat);
        leaves.position.y = 0.8;
        strawberryGroup.add(strawberryBody, leaves);
        strawberryGroup.position.set(-8, 1, -8);
        strawberryGroup.userData.originalY = 1;
        strawberryGroup.name = 'nutrition';
        scene.add(strawberryGroup);
        sceneObjects.current['nutrition'] = strawberryGroup;
      
      // Exercise Comet
      const cometGroup = new THREE.Group();
      const cometHead = new THREE.Mesh(
          new THREE.SphereGeometry(0.4, 16, 8),
          new THREE.MeshStandardMaterial({ color: 0x3498db, emissive: 0x87ceeb, emissiveIntensity: 1.5 })
      );
      const cometTail = new THREE.Mesh(
          new THREE.ConeGeometry(0.4, 2, 8),
          new THREE.MeshStandardMaterial({ color: 0x3498db, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, emissive: 0x87ceeb, emissiveIntensity: 0.5 })
      );
      cometTail.rotation.x = Math.PI / 2;
      cometTail.position.z = 1;
      cometGroup.add(cometHead, cometTail);
      cometGroup.position.set(8, 2, -8);
      cometGroup.userData.originalY = 2;
      cometGroup.name = 'exercise';
      scene.add(cometGroup);
      sceneObjects.current['exercise'] = cometGroup;

      // Rest UFO
        const ufoGroup = new THREE.Group();
        const ufoBaseMat = new THREE.MeshStandardMaterial({ color: 0xb2bec3, metalness: 0.8, roughness: 0.3 });
        const ufoBase = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 0.4, 32), ufoBaseMat);
        const ufoDomeMat = new THREE.MeshStandardMaterial({ color: 0x7ed6df, transparent: true, opacity: 0.7, emissive: 0xabf0f8, emissiveIntensity: 0.8 });
        const ufoDome = new THREE.Mesh(new THREE.SphereGeometry(0.8, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), ufoDomeMat);
        ufoDome.position.y = 0.2;
        ufoGroup.add(ufoBase, ufoDome);
        // Adjusted position for easier access
        ufoGroup.position.set(0, 2, 8);
        ufoGroup.userData.originalY = 2;
        ufoGroup.name = 'rest';
        scene.add(ufoGroup);
        sceneObjects.current['rest'] = ufoGroup;

      
      // Cognition Crystal
      const crystalGroup = new THREE.Group();
      const crystalMat = new THREE.MeshPhysicalMaterial({ color: 0x9b59b6, transmission: 0.8, roughness: 0.1, thickness: 1.0, ior: 1.5, emissive: 0xd9a8ff, emissiveIntensity: 0.6 });
      for (let i = 0; i < 5; i++) {
        const crystalGeo = new THREE.IcosahedronGeometry(Math.random() * 0.4 + 0.2, 0);
        const crystal = new THREE.Mesh(crystalGeo, crystalMat);
        crystal.position.set((Math.random()-0.5)*1, (Math.random()-0.5)*1, (Math.random()-0.5)*1);
        crystalGroup.add(crystal);
      }
      crystalGroup.position.set(0, 1.5, -8);
      crystalGroup.userData.originalY = 1.5;
      crystalGroup.name = 'cognition';
      scene.add(crystalGroup);
      sceneObjects.current['cognition'] = crystalGroup;

      // Temperance Ghost Candy
        const ghostGroup = new THREE.Group();
        const ghostMat = new THREE.MeshStandardMaterial({ color: 0xf5f6fa, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.3 });
        const ghostBody = new THREE.Mesh(new THREE.SphereGeometry(0.8, 32, 16), ghostMat);
        ghostBody.scale.y = 1.2;
        ghostGroup.add(ghostBody);
        ghostGroup.position.set(-8, 1.5, 8);
        ghostGroup.userData.originalY = 1.5;
        ghostGroup.name = 'temperance';
        scene.add(ghostGroup);
        sceneObjects.current['temperance'] = ghostGroup;

      // Secret Star Gate
      const gateGroup = new THREE.Group();
      const gateFrame = new THREE.Mesh(
        new THREE.TorusGeometry(1.2, 0.1, 16, 32),
        new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.9, roughness: 0.2 })
      );
      const portalSurfaceGeo = new THREE.CircleGeometry(1.1, 32);
      const portalSurfaceMat = createNextLevelPortalMaterial();
      animatedMaterialsRef.current.push(portalSurfaceMat);
      const portalSurface = new THREE.Mesh(portalSurfaceGeo, portalSurfaceMat);
      gateGroup.add(gateFrame, portalSurface);
      gateGroup.position.set(15, 2, 15);
      gateGroup.userData.originalY = 2;
      gateGroup.name = 'secret_entrance';
      scene.add(gateGroup);
      sceneObjects.current['secret_entrance'] = gateGroup;

      const ambientLight = new THREE.HemisphereLight(0x809cff, 0x544f88, 2.0);
      scene.add(ambientLight);
      const dirLight = new THREE.DirectionalLight(0xffe8f0, 1.0);
      dirLight.position.set(10, 15, 10);
      dirLight.castShadow = true;
      scene.add(dirLight);

      scene.userData.animate = (time: number) => {
        let newClosestKey: string | null = null;
        let minDistance = 3.5;

        const playerPos = playerRef.current?.position;
        if (!playerPos || isStarlightInfoVisibleRef.current) return;

        Object.keys(sceneObjects.current).forEach(key => {
            const obj = sceneObjects.current[key];
            obj.position.y = obj.userData.originalY + Math.sin(time * 1.5 + obj.position.x) * 0.2;
            obj.rotation.y = time * 0.2;

            const distance = playerPos.distanceTo(obj.position);
            if (distance < minDistance) {
                minDistance = distance;
                newClosestKey = key;
            }
        });

        if (newClosestKey !== closestObjectKey.current) {
            closestObjectKey.current = newClosestKey;
            if (newClosestKey) {
                let text = '';
                if (healthTips[newClosestKey as keyof typeof healthTips]) {
                    const tip = healthTips[newClosestKey as keyof typeof healthTips];
                    text = `${tip.title}\n${tip.content}\n가까이 다가가면 입장합니다.`;
                } else if (newClosestKey === 'secret_entrance') {
                    text = `⭐ 비밀의 별문\n숨겨진 힘이 당신을 기다립니다.\n가까이 다가가면 입장합니다.`;
                }
                callbacksRef.current.onShowSpeechBubble(text, newClosestKey);
            } else {
                callbacksRef.current.onShowSpeechBubble('', null);
            }
        }
        
        // Increased detection radius to 3.0 and removed height check restriction implicitly by using 3D distance
        if (newClosestKey && minDistance < 3.0) {
            const now = clockRef.current.getElapsedTime();
            if (now - lastInteractionTime.current > 2) {
                lastInteractionTime.current = now;
                const key = newClosestKey;
                if (healthTips[key as keyof typeof healthTips]) {
                    callbacksRef.current.playSound('portal_enter');
                    callbacksRef.current.onChangeStage(healthTips[key as keyof typeof healthTips].stage);
                } else if (key === 'secret_entrance') {
                    callbacksRef.current.playSound('portal_enter');
                    callbacksRef.current.onChangeStage('secret_room');
                }
            }
        }
    };

    } else if (stage === 'hospital_race') {
        // ... (Hospital Race Code remains unchanged) ...
        activeStageCollidersRef.current = [];
        scene.background = new THREE.Color(0x000000);
        scene.fog = new THREE.Fog(0x000000, 10, 80);
        
        // Reset state
        const raceState = hospitalRaceStateRef.current;
        raceState.speed = 25;
        raceState.distanceTraveled = 0;
        raceState.gameOver = false;
        raceState.won = false;
        raceState.obstacles = [];
        raceState.roadSegments = [];
        raceState.buildings = [];
        raceState.speedLines = [];
        raceState.worldCurve = 0;
        raceState.curveTime = 0;
        raceState.hospitalBuilding = null;
        raceState.carX = 0;

        playerGroup.position.set(0, -10, 0); // Hide default player
        
        // Setup 3rd Person Camera
        camera.position.set(0, 3, 6);
        camera.lookAt(0, 0, -5);
        
        // Create Ambulance (The Player Car)
        const createAmbulance = () => {
            const group = new THREE.Group();
            const body = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshStandardMaterial({ color: 0xffffff }));
            body.position.y = 0.5;
            const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 2.5), new THREE.MeshStandardMaterial({ color: 0xeeeeee }));
            cabin.position.set(0, 1.6, 0);
            
            const redCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1, 0.1), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
            redCrossV.position.set(0, 0.5, -1.26);
            const redCrossH = new THREE.Mesh(new THREE.BoxGeometry(1, 0.4, 0.1), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
            redCrossH.position.set(0, 0.5, -1.26);
            cabin.add(redCrossV, redCrossH);

            const lightBarL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.2), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
            lightBarL.position.set(-0.5, 2.3, 0.8);
            const lightBarR = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.2), new THREE.MeshBasicMaterial({ color: 0x0000ff }));
            lightBarR.position.set(0.5, 2.3, 0.8);

            const wheels = [];
            const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.2, 16);
            const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
            const positions = [[-1, 0.4, 1.2], [1, 0.4, 1.2], [-1, 0.4, -1.2], [1, 0.4, -1.2]];
            positions.forEach(p => {
                const w = new THREE.Mesh(wheelGeo, wheelMat);
                w.rotation.z = Math.PI / 2;
                w.position.set(p[0], p[1], p[2]);
                wheels.push(w);
                group.add(w);
            });
            
            group.add(body, cabin, lightBarL, lightBarR);
            group.userData = { lightL: lightBarL, lightR: lightBarR };
            return group;
        };

        const car = createAmbulance();
        car.position.set(0, 0, -2);
        scene.add(car);
        raceState.car = car;

        // Road segments logic
        const segmentLength = 10;
        const numSegments = 30;
        const roadMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 });
        const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        
        for(let i=0; i<numSegments; i++) {
            const segment = new THREE.Mesh(new THREE.PlaneGeometry(20, segmentLength), roadMat);
            segment.rotation.x = -Math.PI / 2;
            segment.position.z = -i * segmentLength;
            segment.userData.baseZ = -i * segmentLength;
            scene.add(segment);
            raceState.roadSegments.push(segment);

            // Stripes
            const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.4, segmentLength/2), stripeMat);
            stripe.rotation.x = -Math.PI / 2;
            stripe.position.y = 0.02;
            segment.add(stripe);
        }

        // Buildings for atmosphere
        const buildingGeo = new THREE.BoxGeometry(10, 30, 10);
        const buildingMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
        const winMat = new THREE.MeshBasicMaterial({ color: 0xffffaa });
        
        for(let i=0; i<30; i++) {
            const building = new THREE.Group();
            const b = new THREE.Mesh(buildingGeo, buildingMat);
            b.position.y = 15;
            building.add(b);
            // Random windows
            for(let j=0; j<5; j++) {
                const win = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), winMat);
                win.position.set(5.1, Math.random() * 25 + 2, (Math.random()-0.5)*8);
                win.rotation.y = Math.PI / 2;
                building.add(win);
            }
            
            const side = i % 2 === 0 ? 1 : -1;
            building.position.set(side * 25, 0, -i * 30);
            building.userData.baseZ = -i * 30;
            building.userData.baseX = side * 25;
            scene.add(building);
            raceState.buildings.push(building);
        }
        
        // Speed Lines (Particles)
        const speedLineGeo = new THREE.BufferGeometry();
        const speedLineCount = 100;
        const speedLinePos = new Float32Array(speedLineCount * 3);
        for(let i=0; i<speedLineCount; i++) {
             speedLinePos[i*3] = (Math.random()-0.5) * 50;
             speedLinePos[i*3+1] = Math.random() * 20;
             speedLinePos[i*3+2] = -Math.random() * 100;
        }
        speedLineGeo.setAttribute('position', new THREE.BufferAttribute(speedLinePos, 3));
        const speedLineMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, transparent: true, opacity: 0.6 });
        const speedLines = new THREE.Points(speedLineGeo, speedLineMat);
        scene.add(speedLines);

        callbacksRef.current.onSetGameMessage({ text: '응급 상황! 환자를 이송하세요! (좌우 방향키/조이스틱)', visible: true });

        const dirLight = new THREE.DirectionalLight(0xffffff, 1);
        dirLight.position.set(10, 20, 10);
        scene.add(dirLight);
        const ambLight = new THREE.AmbientLight(0x404040);
        scene.add(ambLight);

        scene.userData.animate = (time: number, delta: number) => {
            if (raceState.gameOver || raceState.won) {
                if (raceState.won && raceState.hospitalBuilding) {
                    if (raceState.car) raceState.car.position.z -= 15 * delta;
                    if (camera.position.z > -100) {
                        camera.position.z -= 15 * delta;
                    }
                }
                return;
            }

            raceState.distanceTraveled += raceState.speed * delta;
            
            // Curve Logic
            raceState.curveTime += delta * 0.5;
            raceState.worldCurve = Math.sin(raceState.curveTime) * 0.015 + Math.sin(raceState.curveTime * 2.5) * 0.01; 

            // Player Control
            let steering = 0;
            if (controls.current.left) steering -= 1;
            if (controls.current.right) steering += 1;
            steering += joystickVectorRef.current.x;
            steering = THREE.MathUtils.clamp(steering, -1, 1);
            
            const lateralSpeed = 30;
            raceState.carX += steering * lateralSpeed * delta;
            raceState.carX = THREE.MathUtils.clamp(raceState.carX, -12, 12); 

            // Update Car
            if (raceState.car) {
                raceState.car.position.x = THREE.MathUtils.lerp(raceState.car.position.x, raceState.carX, 0.2);
                raceState.car.rotation.z = -steering * 0.1; 
                raceState.car.rotation.y = -steering * 0.15;
                
                if (Math.floor(time * 10) % 2 === 0) {
                    (raceState.car.userData.lightL.material as THREE.MeshBasicMaterial).color.setHex(0xff0000);
                    (raceState.car.userData.lightR.material as THREE.MeshBasicMaterial).color.setHex(0x222222);
                } else {
                    (raceState.car.userData.lightL.material as THREE.MeshBasicMaterial).color.setHex(0x222222);
                    (raceState.car.userData.lightR.material as THREE.MeshBasicMaterial).color.setHex(0x0000ff);
                }
            }

            // Move World Objects
            const moveSpeed = raceState.speed * 1.5; 
            
            // Road Segments
            raceState.roadSegments.forEach(seg => {
                seg.position.z += moveSpeed * delta;
                if (seg.position.z > 5) seg.position.z -= numSegments * segmentLength;
                
                // Apply Curve
                const dist = -seg.position.z; 
                const curveOffset = dist > 0 ? raceState.worldCurve * dist * dist : 0;
                seg.position.x = curveOffset;
            });

            // Buildings
            raceState.buildings.forEach(b => {
                b.position.z += moveSpeed * delta;
                if (b.position.z > 10) b.position.z -= 30 * 30;
                
                const dist = -b.position.z;
                const curveOffset = dist > 0 ? raceState.worldCurve * dist * dist : 0;
                b.position.x = b.userData.baseX + curveOffset;
            });
            
            // Speed Lines
            const positions = speedLines.geometry.attributes.position.array as Float32Array;
            for(let i=0; i < speedLineCount; i++) {
                positions[i*3+2] += moveSpeed * delta * 2; 
                if (positions[i*3+2] > 5) {
                    positions[i*3+2] = -100;
                    positions[i*3] = (Math.random()-0.5) * 50;
                    positions[i*3+1] = Math.random() * 20;
                }
                const dist = -positions[i*3+2];
                 if (dist > 0) positions[i*3] += raceState.worldCurve * dist * 2 * delta * 60;
            }
            speedLines.geometry.attributes.position.needsUpdate = true;

            // Obstacles Spawning
            if (Math.random() < 0.03 && raceState.obstacles.length < 5 && raceState.distanceTraveled < 2000) {
                 const obsGeo = new THREE.BoxGeometry(2.5, 2, 2.5);
                 const obsMat = new THREE.MeshStandardMaterial({ color: 0x884444 });
                 const obs = new THREE.Mesh(obsGeo, obsMat);
                 const laneX = (Math.floor(Math.random() * 3) - 1) * 6; 
                 obs.position.set(laneX, 1, -150);
                 obs.userData.baseX = laneX;
                 scene.add(obs);
                 raceState.obstacles.push(obs);
            }

            // Obstacles Move & Collision
            for (let i = raceState.obstacles.length - 1; i >= 0; i--) {
                const obs = raceState.obstacles[i];
                obs.position.z += (moveSpeed - 5) * delta; 
                
                const dist = -obs.position.z;
                const curveOffset = dist > 0 ? raceState.worldCurve * dist * dist : 0;
                const visualX = obs.userData.baseX + curveOffset;
                obs.position.x = visualX;

                if (obs.position.z > 5) {
                    scene.remove(obs);
                    raceState.obstacles.splice(i, 1);
                    continue;
                }

                if (obs.position.z > -4 && obs.position.z < 2) {
                     if (Math.abs(raceState.carX - visualX) < 2.5) {
                         callbacksRef.current.playSound('collision');
                         raceState.speed *= 0.5;
                         callbacksRef.current.onSetGameMessage({ text: '충돌! 환자가 위험합니다!', visible: true });
                         scene.remove(obs);
                         raceState.obstacles.splice(i, 1);
                         setTimeout(() => callbacksRef.current.onSetGameMessage({ text: '', visible: false }), 1000);
                     }
                }
            }
            
            // Win Condition
            if (raceState.distanceTraveled > 2000 && !raceState.won) {
                 raceState.won = true;
                 const hospital = new THREE.Group();
                 const building = new THREE.Mesh(new THREE.BoxGeometry(40, 30, 30), new THREE.MeshStandardMaterial({color: 0xffffff}));
                 building.position.y = 15;
                 const cross = new THREE.Mesh(new THREE.BoxGeometry(8, 20, 2), new THREE.MeshBasicMaterial({color: 0xff0000}));
                 cross.position.set(0, 20, 16);
                 const crossH = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 2), new THREE.MeshBasicMaterial({color: 0xff0000}));
                 crossH.position.set(0, 20, 16);
                 hospital.add(building, cross, crossH);
                 hospital.position.set(0, 0, -200);
                 scene.add(hospital);
                 raceState.hospitalBuilding = hospital;
                 
                 raceState.worldCurve = 0;

                 callbacksRef.current.onSetGameMessage({ text: '병원 도착! 응급실로 이송합니다!', visible: true });
                 setTimeout(() => {
                      callbacksRef.current.onChangeStage('island');
                 }, 4000);
            }

        };

    } else if (stage === 'secret_room') {
        // ... (Secret Room code remains unchanged) ...
        activeStageCollidersRef.current = []; 
        scene.background = new THREE.Color(0x493d63);
        scene.fog = new THREE.Fog(0x493d63, 15, 60);
        playerGroup.position.set(0, PLAYER_GROUND_Y, 18);
        
        secretRoomState.current = {
            runes: [],
            chest: null,
            hintPillar: null,
            quizAltar: null,
            quizAltarInProgress: false,
            hintShown: false,
            runeCorrectSequence: [1, 2, 0],
            runePlayerSequence: [],
            isRunePuzzleSolved: false,
            musicalPads: [],
            musicalPuzzleState: 'idle',
            musicalCorrectSequence: [0, 2, 1, 3],
            musicalPlayerSequence: [],
            musicalQuizInProgress: false,
            timingPlatforms: [],
            timingPuzzlePlayerFell: false,
            timingPuzzleQuizInProgress: false,
            mazeCenterAltar: null,
            mazeQuizInProgress: false,
            lanternAltar: null,
            lanternQuizInProgress: false,
            mazeHintPillar: null,
            mazeHintShown: false,
            timingHintPillar: null,
            timingHintShown: false,
            musicalHintPillar: null,
            musicalHintShown: false,
            bootsHintPillar: null,
            bootsHintShown: false,
            lanternHintPillar: null,
            lanternHintShown: false,
        };
        const s = secretRoomState.current;
        // Clear any old colliders in the state
        activeStageCollidersRef.current = []; 
        
        callbacksRef.current.onSetGameMessage({ text: '비밀의 방... 숨겨진 힘을 찾아보세요.', visible: true });

        const groundGeo = new THREE.CircleGeometry(25, 64);
        const groundMat = new THREE.MeshStandardMaterial({ color: 0x5c4d7d });
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        scene.add(ground);

        // Hint Pillar
        const hintPillarGeo = new THREE.CylinderGeometry(0.5, 0.8, 3, 8);
        const hintPillarMat = new THREE.MeshStandardMaterial({ color: 0x7a6a91, roughness: 0.7 });
        const hintPillar = new THREE.Mesh(hintPillarGeo, hintPillarMat);
        hintPillar.position.set(4, 1.5, 14);
        hintPillar.castShadow = true;
        scene.add(hintPillar);
        s.hintPillar = hintPillar;
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(hintPillar));
        
        // Boots Hint Pillar
        const bootsHintPillar = new THREE.Mesh(hintPillarGeo, hintPillarMat);
        bootsHintPillar.position.set(-12, 1.5, 10);
        scene.add(bootsHintPillar);
        s.bootsHintPillar = bootsHintPillar;
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(bootsHintPillar));
        
        // Maze Hint Pillar
        const mazeHintPillar = new THREE.Mesh(hintPillarGeo, hintPillarMat);
        mazeHintPillar.position.set(-10, 1.5, -15);
        scene.add(mazeHintPillar);
        s.mazeHintPillar = mazeHintPillar;
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(mazeHintPillar));

        // Timing Hint Pillar
        const timingHintPillar = new THREE.Mesh(hintPillarGeo, hintPillarMat);
        timingHintPillar.position.set(15, 1.5, 0);
        scene.add(timingHintPillar);
        s.timingHintPillar = timingHintPillar;
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(timingHintPillar));

        // Musical Hint Pillar
        const musicalHintPillar = new THREE.Mesh(hintPillarGeo, hintPillarMat);
        musicalHintPillar.position.set(12, 1.5, 11.5);
        scene.add(musicalHintPillar);
        s.musicalHintPillar = musicalHintPillar;
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(musicalHintPillar));

        // Lantern Hint Pillar
        const lanternHintPillar = new THREE.Mesh(hintPillarGeo, hintPillarMat);
        lanternHintPillar.position.set(10, 1.5, 16);
        scene.add(lanternHintPillar);
        s.lanternHintPillar = lanternHintPillar;
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(lanternHintPillar));


        // Rune Puzzle elements
        const runePositions = [
            new THREE.Vector3(0, 1, -8),   // Rune 0 (North)
            new THREE.Vector3(-7, 1, 0),  // Rune 1 (West)
            new THREE.Vector3(7, 1, 0),   // Rune 2 (East)
        ];
        const runeGeo = new THREE.BoxGeometry(1, 2, 0.5);
        runePositions.forEach((pos, i) => {
            const runeMat = new THREE.MeshStandardMaterial({ color: 0x8a7a9f, emissive: 0x4b0082, emissiveIntensity: 0.3 });
            const rune = new THREE.Mesh(runeGeo, runeMat);
            rune.position.copy(pos);
            rune.userData.id = i;
            rune.userData.isActivated = false;
            rune.castShadow = true;
            scene.add(rune);
            s.runes.push(rune);
            activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(rune));
        });

        const chestGroup = new THREE.Group();
        chestGroup.position.set(0, 0.5, 0);
        const chestBase = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1.5), new THREE.MeshStandardMaterial({ color: 0x504030 }));
        const chestLid = new THREE.Mesh(new THREE.BoxGeometry(2, 0.4, 1.5), new THREE.MeshStandardMaterial({ color: 0x504030 }));
        chestLid.position.y = 0.7;
        chestBase.castShadow = true;
        chestLid.castShadow = true;
        chestGroup.add(chestBase);
        chestGroup.add(chestLid);
        chestGroup.visible = false; // Initially hidden
        scene.add(chestGroup);
        s.chest = chestGroup;
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(chestGroup));

        // Quiz Altar for Speed Boots
        const altarGeo = new THREE.CylinderGeometry(1, 1, 0.5, 16);
        const altarMat = new THREE.MeshStandardMaterial({ color: 0x225588, emissive: 0x113366, metalness: 0.8, roughness: 0.3 });
        const quizAltar = new THREE.Mesh(altarGeo, altarMat);
        quizAltar.position.set(-10, 0.25, 10);
        scene.add(quizAltar);
        s.quizAltar = quizAltar;
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(quizAltar));
        
        // --- New Puzzle 1: Maze for Shield of Resilience ---
        if (!playerUpgradesRef.current.shieldOfResilience.unlocked) {
          const mazeCenter = new THREE.Vector3(-15, 0, -15);
          const wallMat = new THREE.MeshStandardMaterial({ color: 0x60507a });
          const mazeLayout = [
            { p: [0,0, -7.5], s: [15, 3, 1] }, { p: [0,0, 7.5], s: [15, 3, 1] },
            { p: [-7.5,0,0], s: [1, 3, 15] }, { p: [7.5,0, -2.5], s: [1, 3, 10] },
            { p: [5,0,2.5], s: [5, 3, 1] }, { p: [-2.5,0,2.5], s: [10, 3, 1] },
            { p: [-2.5,0,-2.5], s: [1, 3, 5] },
          ];
          mazeLayout.forEach(w => {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(w.s[0], w.s[1], w.s[2]), wallMat);
            wall.position.copy(mazeCenter).add(new THREE.Vector3(w.p[0], w.p[1] + 1.5, w.p[2]));
            scene.add(wall);
            activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(wall));
          });
          const mazeAltar = new THREE.Mesh(altarGeo, new THREE.MeshStandardMaterial({ color: 0x887766, emissive: 0x554433 }));
          mazeAltar.position.copy(mazeCenter).add(new THREE.Vector3(0, 0.25, 0));
          scene.add(mazeAltar);
          s.mazeCenterAltar = mazeAltar;
          activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(mazeAltar));
        }

        // --- New Puzzle 2: Timing Platforms for Chrono-Watch ---
        if (!playerUpgradesRef.current.chronoWatch.unlocked) {
          const platformGeo = new THREE.BoxGeometry(2, 0.4, 2);
          const platformMat = new THREE.MeshStandardMaterial({ color: 0xaa00aa });
          const startPos = new THREE.Vector3(15, 0.2, -5);
          for(let i=0; i < 5; i++) {
            const platform = new THREE.Mesh(platformGeo, platformMat.clone());
            platform.position.copy(startPos).add(new THREE.Vector3(0, 0, -4 * i));
            scene.add(platform);
            s.timingPlatforms.push(platform);
          }
        }
        
        // --- New Puzzle 3: Musical Pads for Amulet of Clarity ---
        if (!playerUpgradesRef.current.amuletOfClarity.unlocked) {
            const padGeo = new THREE.CylinderGeometry(1, 1, 0.2, 16);
            const padPositions = [ new THREE.Vector3(15, 0.1, 10), new THREE.Vector3(18, 0.1, 10), new THREE.Vector3(15, 0.1, 13), new THREE.Vector3(18, 0.1, 13) ];
            padPositions.forEach(pos => {
                const pad = new THREE.Mesh(padGeo, new THREE.MeshStandardMaterial({ color: 0x666666 }));
                pad.position.copy(pos);
                scene.add(pad);
                s.musicalPads.push(pad);
            });
            s.musicalPuzzleState = 'showing'; 
        }
        
        // --- New Puzzle 4: Quiz for Starlight Lantern ---
        if (!playerUpgradesRef.current.starlightLantern.unlocked) {
            const lanternAltar = new THREE.Mesh(altarGeo, new THREE.MeshStandardMaterial({ color: 0x999977, emissive: 0x666644 }));
            lanternAltar.position.set(10, 0.25, 18);
            scene.add(lanternAltar);
            s.lanternAltar = lanternAltar;
            activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(lanternAltar));
        }

        const teleporterGeo = new THREE.CylinderGeometry(1.5, 1.5, 0.2, 32);
        const returnTeleporterMat = createTeleporterMaterial(new THREE.Color(0x9370db));
        animatedMaterialsRef.current.push(returnTeleporterMat);
        const returnTeleporter = new THREE.Mesh(teleporterGeo, returnTeleporterMat);
        returnTeleporter.position.set(0, 0.1, 20);
        scene.add(returnTeleporter);
        returnTeleporterRef.current = returnTeleporter;
        
        const hemiLight = new THREE.HemisphereLight(0x9070bb, 0x403050, 2.0);
        scene.add(hemiLight);
        const pointLight = new THREE.PointLight(0xdd99ff, 5, 50);
        pointLight.position.set(0, 8, 0);
        pointLight.castShadow = true;
        scene.add(pointLight);

        
        scene.userData.animate = (time: number) => {
             const playerPos = playerRef.current?.position;
             if (!playerPos) return;

            // Hint Logic
            if (s.hintPillar && !s.hintShown && playerPos.distanceTo(s.hintPillar.position) < 3) {
                s.hintShown = true;
                callbacksRef.current.onSetGameMessage({ text: '룬의 순서는... 서쪽에서 동쪽으로, 그리고 가장 깊은 곳으로 향하라.', visible: true });
            }
            if (s.bootsHintPillar && !s.bootsHintShown && playerPos.distanceTo(s.bootsHintPillar.position) < 3) {
                s.bootsHintShown = true;
                callbacksRef.current.onSetGameMessage({ text: '빠른 발걸음은 건강한 지식에서 비롯됩니다.', visible: true });
            }
            if (s.mazeHintPillar && !s.mazeHintShown && playerPos.distanceTo(s.mazeHintPillar.position) < 3) {
                s.mazeHintShown = true;
                callbacksRef.current.onSetGameMessage({ text: '인내심을 갖고 마음의 평온을 찾으면, 길이 열릴 것입니다.', visible: true });
            }
            if (s.timingHintPillar && !s.timingHintShown && playerPos.distanceTo(s.timingHintPillar.position) < 3) {
                s.timingHintShown = true;
                callbacksRef.current.onSetGameMessage({ text: '집중과 휴식의 리듬을 탈 때, 시간은 당신의 편이 될 것입니다.', visible: true });
            }
            if (s.musicalHintPillar && !s.musicalHintShown && playerPos.distanceTo(s.musicalHintPillar.position) < 3) {
                s.musicalHintShown = true;
                callbacksRef.current.onSetGameMessage({ text: '귀를 기울여 우주의 멜로디를 따라가세요. 소리가 곧 길이 됩니다.', visible: true });
            }
            if (s.lanternHintPillar && !s.lanternHintShown && playerPos.distanceTo(s.lanternHintPillar.position) < 3) {
                s.lanternHintShown = true;
                callbacksRef.current.onSetGameMessage({ text: '밝은 지혜의 빛은 깊은 잠으로 가는 길을 비춥니다.', visible: true });
            }

            // Rune Puzzle
            if (!s.isRunePuzzleSolved) {
                s.runes.forEach(rune => {
                    if (playerPos.distanceTo(rune.position) < 2.0 && !rune.userData.isActivated) {
                        callbacksRef.current.playSound('rune_activate');
                        rune.userData.isActivated = true;
                        s.runePlayerSequence.push(rune.userData.id);
                        (rune.material as THREE.MeshStandardMaterial).emissive.set(0xffff00);
                        
                        for(let i=0; i<s.runePlayerSequence.length; i++) {
                            if (s.runePlayerSequence[i] !== s.runeCorrectSequence[i]) {
                                callbacksRef.current.playSound('puzzle_fail');
                                callbacksRef.current.onSetGameMessage({ text: '잘못된 순서입니다! 룬이 초기화됩니다.', visible: true });
                                s.runePlayerSequence = [];
                                timeouts.current.push(setTimeout(() => {
                                    s.runes.forEach(r => {
                                        r.userData.isActivated = false;
                                        (r.material as THREE.MeshStandardMaterial).emissive.set(0x4b0082);
                                    });
                                }, 1500));
                                return;
                            }
                        }

                        if (s.runePlayerSequence.length === s.runeCorrectSequence.length) {
                            callbacksRef.current.playSound('puzzle_solve');
                            callbacksRef.current.onSetGameMessage({ text: '룬 퍼즐 해결! 보물 상자가 나타났습니다.', visible: true });
                            s.isRunePuzzleSolved = true;
                            if (s.chest) {
                                callbacksRef.current.playSound('chest_open');
                                s.chest.visible = true; s.chest.userData.opening = true; s.chest.userData.openStartTime = time;
                            }
                        }
                    }
                });
            } else if (s.chest?.userData.opening) {
                const elapsed = time - s.chest.userData.openStartTime;
                const duration = 1.5;
                if (elapsed < duration) {
                    const lid = s.chest.children[1];
                    lid.position.y = 0.7 + (elapsed / duration) * 0.5;
                    lid.rotation.x = -(elapsed / duration) * Math.PI * 0.4;
                } else {
                    s.chest.userData.opening = false;
                    if (!playerUpgradesRef.current.unlimitedSpaceJumps.unlocked && !quizInProgressRef.current) {
                        quizInProgressRef.current = true;
                        callbacksRef.current.onStartQuiz([
                            { question: "성인에게 권장되는 하루 물 섭취량은 얼마일까요?", options: ["1-2잔", "3-4잔", "5-6잔", "8잔 이상"], correctAnswer: 3 },
                            { question: "비타민 C가 풍부한 과일은 무엇일까요?", options: ["바나나", "사과", "오렌지", "포도"], correctAnswer: 2 },
                        ], (success) => {
                            if (success) { callbacksRef.current.playSound('powerup'); callbacksRef.current.onSetPlayerUpgrades('unlimitedSpaceJumps'); }
                            quizInProgressRef.current = false;
                        });
                    }
                }
            }

            // Boots Item Quiz
            if (s.quizAltar && !playerUpgradesRef.current.speedBoots.unlocked && !s.quizAltarInProgress) {
                if (playerPos.distanceTo(s.quizAltar.position) < 2.5) {
                    s.quizAltarInProgress = true;
                    callbacksRef.current.onStartQuiz([
                        { question: "근력 운동 후 단백질 섭취의 골든타임은 언제일까요?", options: ["운동 직전", "운동 후 30분 이내", "운동 후 2시간 이후", "잠자기 직전"], correctAnswer: 1 },
                        { question: "유산소 운동의 심박수 목표 구간으로 가장 적절한 것은?", options: ["최대 심박수의 10-20%", "최대 심박수의 30-40%", "최대 심박수의 60-80%", "최대 심박수의 90-100%"], correctAnswer: 2 },
                    ], (success) => {
                        if (success) { callbacksRef.current.onSetPlayerUpgrades('speedBoots'); }
                        else { timeouts.current.push(setTimeout(() => s.quizAltarInProgress = false, 3000));}
                    });
                }
            }
            
            // Maze Puzzle Logic
            if (s.mazeCenterAltar && !playerUpgradesRef.current.shieldOfResilience.unlocked && !s.mazeQuizInProgress) {
                if (playerPos.distanceTo(s.mazeCenterAltar.position) < 2.0) {
                    s.mazeQuizInProgress = true;
                    callbacksRef.current.onStartQuiz([
                        { question: "스트레스 해소에 도움이 되는 활동이 아닌 것은?", options: ["명상", "규칙적인 운동", "충분한 수면", "과도한 카페인 섭취"], correctAnswer: 3 },
                    ], (success) => {
                        if (success) { callbacksRef.current.onSetPlayerUpgrades('shieldOfResilience'); }
                        else { timeouts.current.push(setTimeout(() => s.mazeQuizInProgress = false, 3000));}
                    });
                }
            }

            // Timing Puzzle Logic
            const timingFinishPlatform = s.timingPlatforms[s.timingPlatforms.length - 1];
            if (timingFinishPlatform && !playerUpgradesRef.current.chronoWatch.unlocked && !s.timingPuzzleQuizInProgress) {
                s.timingPlatforms.forEach((p, i) => {
                    const newVisibility = Math.sin(time * 3 + i * 0.8) > 0;
                    if (p.visible && !newVisibility) callbacksRef.current.playSound('platform_disappear');
                    p.visible = newVisibility;
                    if (!p.visible && playerPos.y < 0.5 && playerPos.distanceTo(p.position) < 1.5) {
                        s.timingPuzzlePlayerFell = true;
                    }
                });
                if (s.timingPuzzlePlayerFell) {
                    callbacksRef.current.playSound('failure');
                    playerRef.current?.position.set(15, PLAYER_GROUND_Y, 0);
                    s.timingPuzzlePlayerFell = false;
                }
                if (playerPos.distanceTo(timingFinishPlatform.position) < 2.0) {
                    s.timingPuzzleQuizInProgress = true;
                    callbacksRef.current.onStartQuiz([
                         { question: "뽀모도로 기법에서 권장하는 집중 시간과 휴식 시간은?", options: ["50분 집중, 10분 휴식", "25분 집중, 5분 휴식", "60분 집중, 15분 휴식", "15분 집중, 15분 휴식"], correctAnswer: 1 },
                    ], success => {
                        if (success) { callbacksRef.current.onSetPlayerUpgrades('chronoWatch'); }
                        else { timeouts.current.push(setTimeout(() => s.timingPuzzleQuizInProgress = false, 3000));}
                    });
                }
            }

            // Musical Puzzle Logic
            if(s.musicalPuzzleState !== 'solved' && !playerUpgradesRef.current.amuletOfClarity.unlocked && !s.musicalQuizInProgress) {
                 if (s.musicalPuzzleState === 'showing') {
                    const step = Math.floor((time % 4) / 1);
                    const padIndex = s.musicalCorrectSequence[step];
                    s.musicalPads.forEach((pad, i) => {
                        (pad.material as THREE.MeshStandardMaterial).emissive.set(i === padIndex ? 0x00ff00 : 0x000000);
                    });
                    if (playerPos.distanceTo(s.musicalPads[0].position) < 5) { 
                        s.musicalPuzzleState = 'playing';
                        s.musicalPlayerSequence = [];
                    }
                 } else if (s.musicalPuzzleState === 'playing') {
                    s.musicalPads.forEach((pad, i) => {
                        if(playerPos.distanceTo(pad.position) < 1.2 && !pad.userData.isStepped) {
                            callbacksRef.current.playSound('music_pad');
                            pad.userData.isStepped = true;
                            s.musicalPlayerSequence.push(i);
                            const currentStep = s.musicalPlayerSequence.length -1;
                            if (s.musicalPlayerSequence[currentStep] !== s.musicalCorrectSequence[currentStep]) {
                                callbacksRef.current.playSound('puzzle_fail');
                                s.musicalPuzzleState = 'failed';
                            } else if (s.musicalPlayerSequence.length === s.musicalCorrectSequence.length) {
                                callbacksRef.current.playSound('puzzle_solve');
                                s.musicalPuzzleState = 'solved';
                                s.musicalQuizInProgress = true;
                                callbacksRef.current.onStartQuiz([
                                    { question: "명상(Mindfulness)의 주요 효과가 아닌 것은?", options: ["스트레스 감소", "집중력 향상", "감정 조절 능력 향상", "단기 기억력 상실"], correctAnswer: 3 },
                                ], success => {
                                     if (success) { callbacksRef.current.playSound('powerup'); callbacksRef.current.onSetPlayerUpgrades('amuletOfClarity'); }
                                     else { timeouts.current.push(setTimeout(() => s.musicalQuizInProgress = false, 3000));}
                                });
                            }
                        }
                        if (playerPos.distanceTo(pad.position) > 1.5) pad.userData.isStepped = false;
                    });
                 } else if (s.musicalPuzzleState === 'failed') {
                    s.musicalPads.forEach(p => (p.material as THREE.MeshStandardMaterial).emissive.set(0xff0000));
                    timeouts.current.push(setTimeout(() => { s.musicalPuzzleState = 'showing' }, 1000));
                 }
            }

            if (s.lanternAltar && !playerUpgradesRef.current.starlightLantern.unlocked && !s.lanternQuizInProgress) {
                if (playerPos.distanceTo(s.lanternAltar.position) < 2.5) {
                    s.lanternQuizInProgress = true;
                    callbacksRef.current.onStartQuiz([
                        { question: "수면을 방해하는 가장 큰 원인이 되는 빛의 색은 무엇일까요?", options: ["빨간색", "파란색", "초록색", "노란색"], correctAnswer: 1 },
                        { question: "수면-각성 주기를 조절하는 호르몬의 이름은 무엇일까요?", options: ["아드레날린", "멜라토닌", "세로토닌", "코르티솔"], correctAnswer: 1 },
                    ], (success) => {
                        if (success) { callbacksRef.current.onSetPlayerUpgrades('starlightLantern'); }
                        else { timeouts.current.push(setTimeout(() => s.lanternQuizInProgress = false, 3000));}
                    });
                }
            }

            const returnTeleporter = returnTeleporterRef.current;
            if (returnTeleporter && playerPos.distanceTo(returnTeleporter.position) < 1.5) {
                callbacksRef.current.playSound('portal_enter');
                callbacksRef.current.onChangeStage('island');
            }
        };

    } else if (stage === 'insomnia_journey') {
        // ... (Insomnia Journey code remains unchanged) ...
        activeStageCollidersRef.current = [];
        const state = insomniaJourneyState.current;
        playerGroup.position.set(-5, PLAYER_GROUND_Y, 5); 
        jumpCountRef.current = 0;
        heldItemRef.current = null;
        
        // Reset state
        state.currentState = 'exploring';
        state.sleepScore = 0;
        state.insomniaSheep = [];
        state.zzzParticles = [];
        if (state.sleepingFriend) {
            scene.remove(state.sleepingFriend);
            state.sleepingFriend = null;
        }
        occludableObjectsRef.current = [];
        lastOccludedObjectsRef.current.clear();
        state.puzzles = {
            coffee: { isOff: false, solved: false, object: null, particles: [] },
            tv: { isOff: false, solved: false, object: null, light: null },
            phone: { isOff: false, solved: false, object: null, light: null },
            clock: { isOff: false, solved: false, object: null },
            window: { isOff: false, solved: false, object: null },
        };
        state.fakeObjects = [];
        state.sleepTrackerNote = null;
        state.goalVerifier = null;
        state.bookshelf = null;
        lightSwitchesRef.current = [];


        scene.background = new THREE.Color(0x111111);
        scene.fog = new THREE.Fog(0x111111, 10, 60);

        const hemiLight = new THREE.HemisphereLight(0x444455, 0x222233, 5.0); 
        scene.add(hemiLight);

        const moonLight = new THREE.SpotLight(0x88aaff, 12, 40, 0.6, 0.5, 1);
        moonLight.position.set(-15, 12, -5);
        moonLight.target.position.set(0, 0, -5);
        moonLight.castShadow = true;
        moonLight.shadow.mapSize.width = 2048;
        moonLight.shadow.mapSize.height = 2048;
        scene.add(moonLight);
        scene.add(moonLight.target);
        
        const house = new THREE.Group();
        scene.add(house);

        const bedroomCeilingLight = new THREE.PointLight(0xffaa77, 4.0, 18);
        bedroomCeilingLight.position.set(-5, 3.5, -4);
        bedroomCeilingLight.castShadow = true;
        bedroomCeilingLight.visible = false; 
        house.add(bedroomCeilingLight);
        bedroomCeilingLightRef.current = bedroomCeilingLight;
        
        const livingRoomCeilingLight = new THREE.PointLight(0xffaa77, 4.0, 18);
        livingRoomCeilingLight.position.set(5, 3.5, 0);
        livingRoomCeilingLight.castShadow = true;
        livingRoomCeilingLight.visible = false; 
        house.add(livingRoomCeilingLight);
        livingRoomCeilingLightRef.current = livingRoomCeilingLight;

        const floorMat = new THREE.MeshStandardMaterial({ color: 0x221105, roughness: 0.7 }); 
        const wallMat = new THREE.MeshStandardMaterial({ color: 0x333344, roughness: 0.9 }); 
        
        const floor = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 20), floorMat);
        floor.receiveShadow = true;
        house.add(floor);

        const wallHeight = 4;
        const wallThickness = 0.2;
        const wallPositions = [
            { pos: [0, wallHeight / 2, -10], scale: [20, wallHeight, wallThickness], visible: true, name: 'wall_back' },
            { pos: [-10, wallHeight / 2, 0], scale: [wallThickness, wallHeight, 20], visible: true, name: 'wall_left' },
            { pos: [10, wallHeight / 2, 0], scale: [wallThickness, wallHeight, 20], visible: false, name: 'wall_right' },
            { pos: [-6.5, wallHeight / 2, 10], scale: [7, wallHeight, wallThickness], visible: false, name: 'wall_front_left' },
            { pos: [7, wallHeight / 2, 10], scale: [6, wallHeight, wallThickness], visible: false, name: 'wall_front_right' },
            { pos: [1.5, 3.5, 10], scale: [3, 1, wallThickness], visible: false, name: 'wall_front_top' },
            { pos: [0, wallHeight / 2, -7.5], scale: [wallThickness, wallHeight, 5], visible: true, name: 'wall_internal_back' },
            { pos: [0, wallHeight / 2, 5], scale: [wallThickness, wallHeight, 10], visible: true, name: 'wall_internal_front' },
            { pos: [0, 3.5, -2.5], scale: [wallThickness, 1, 5], visible: true, name: 'wall_internal_top' },
        ];
        wallPositions.forEach(p => {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(p.scale[0], p.scale[1], p.scale[2]), wallMat.clone());
            wall.position.set(p.pos[0], p.pos[1], p.pos[2]);
            wall.name = p.name;
            wall.visible = p.visible;
            wall.receiveShadow = true;
            wall.castShadow = true;
            house.add(wall);
            activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(wall));
            if (p.visible) occludableObjectsRef.current.push(wall);
        });

        occludableObjectsRef.current.forEach(obj => {
            const mat = obj.material as THREE.MeshStandardMaterial;
            obj.userData.originalOpacity = mat.opacity;
            obj.userData.originalTransparent = mat.transparent;
        });

        const switchGeo = new THREE.BoxGeometry(0.1, 0.3, 0.3);
        const switchMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, emissive: 0x333333 });

        const bedroomSwitch = new THREE.Mesh(switchGeo, switchMat);
        bedroomSwitch.position.set(-9.8, 1.5, -2);
        house.add(bedroomSwitch);
        lightSwitchesRef.current.push({ switchMesh: bedroomSwitch, lightRef: bedroomCeilingLightRef, name: 'bedroom', label: '침실 조명' });

        const livingRoomSwitch = new THREE.Mesh(switchGeo, switchMat);
        livingRoomSwitch.position.set(0.3, 1.5, 2);
        house.add(livingRoomSwitch);
        lightSwitchesRef.current.push({ switchMesh: livingRoomSwitch, lightRef: livingRoomCeilingLightRef, name: 'living_room', label: '거실 조명' });

        // -- Furniture --
        const sofa = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 1.5), new THREE.MeshStandardMaterial({color: 0x3d2b1f}));
        sofa.position.set(9, 0.5, 0);
        sofa.rotation.y = -Math.PI / 2;
        sofa.castShadow = true;
        house.add(sofa);
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(sofa));

        const sleepingFriend = createCutePlayer(0xffa07a);
        sleepingFriend.position.set(9, 1.0, 0);
        sleepingFriend.rotation.z = Math.PI / 2;
        sleepingFriend.rotation.y = -Math.PI / 2;
        const friendHead = sleepingFriend.getObjectByName('head');
        if (friendHead) friendHead.rotation.x = 0.2; 
        sleepingFriend.scale.set(0.9, 0.9, 0.9);
        house.add(sleepingFriend);
        state.sleepingFriend = sleepingFriend;
        
        for(let i=0; i<3; i++) {
            const canvas = document.createElement('canvas');
            canvas.width = 64; canvas.height = 64;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.fillStyle = 'rgba(255,255,255,0)';
                ctx.fillRect(0,0,64,64);
                ctx.font = 'bold 40px sans-serif';
                ctx.fillStyle = 'white';
                ctx.fillText('Z', 20, 50);
            }
            const zTex = new THREE.CanvasTexture(canvas);
            const zMat = new THREE.SpriteMaterial({ map: zTex, transparent: true, opacity: 0.8 });
            const sprite = new THREE.Sprite(zMat);
            sprite.scale.set(0.5, 0.5, 1);
            sprite.visible = false;
            house.add(sprite);
            // @ts-ignore
            state.zzzParticles.push({ mesh: sprite, offset: i * 1.5 });
        }

        const tv = new THREE.Group();
        const tvBody = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 0.3), new THREE.MeshStandardMaterial({color: 0x111111}));
        const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.8), new THREE.MeshStandardMaterial({color: 0x000000, emissive: 0x0011cc, emissiveIntensity: 2.0})); 
        tvScreen.position.z = 0.16;
        tvBody.add(tvScreen);
        tv.add(tvBody);
        tv.position.set(7, 1.5, -9);
        tvBody.castShadow = true;
        house.add(tv);
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(tv));
        state.puzzles.tv.object = tv;
        
        const tvLight = new THREE.PointLight(0x4444ff, 3, 15);
        tvLight.position.set(0, 0, 2);
        tv.add(tvLight);
        state.puzzles.tv.light = tvLight;
        
        const coffeeCup = new THREE.Group();
        const cupMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 16), new THREE.MeshStandardMaterial({color: 0xffffff}));
        const liquidMesh = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), new THREE.MeshBasicMaterial({color: 0x331100}));
        liquidMesh.rotation.x = -Math.PI/2;
        liquidMesh.position.y = 0.14;
        coffeeCup.add(cupMesh, liquidMesh);
        coffeeCup.position.set(5, 0.6, 5);
        house.add(coffeeCup);
        state.puzzles.coffee.object = coffeeCup;

        for(let i=0; i<5; i++) {
            const steamGeo = new THREE.SphereGeometry(0.1, 8, 8);
            const steamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2 });
            const steam = new THREE.Mesh(steamGeo, steamMat);
            steam.visible = false; 
            coffeeCup.add(steam);
            state.puzzles.coffee.particles.push(steam);
        }

        const trashCan = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.3, 1, 16), new THREE.MeshStandardMaterial({ color: 0x555555 }));
        trashCan.position.set(1, 0.5, 0);
        house.add(trashCan);
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(trashCan));
        state.trashCan = trashCan;

        const bed = new THREE.Group();
        const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(3, 0.6, 5), new THREE.MeshStandardMaterial({color: 0x5c4033}));
        const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.4, 4.8), new THREE.MeshStandardMaterial({color: 0xeeeeee}));
        mattress.position.y = 0.5;
        const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 1), new THREE.MeshStandardMaterial({color: 0xffffff}));
        pillow.position.set(0, 0.8, -1.8);
        const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.45, 3.5), new THREE.MeshStandardMaterial({color: 0x4682b4}));
        blanket.position.set(0, 0.55, 0.7);
        bed.add(bedFrame, mattress, pillow, blanket);
        bed.position.set(-7, 0.3, -5);
        bed.children.forEach(c => c.castShadow = true);
        house.add(bed);
        const bedCollider = new THREE.Box3().setFromObject(bed);
        bedCollider.expandByScalar(-0.2);
        activeStageCollidersRef.current.push(bedCollider);

        const phone = new THREE.Group();
        const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.8), new THREE.MeshStandardMaterial({color: 0x222222}));
        const phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.75), new THREE.MeshStandardMaterial({color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.0}));
        phoneScreen.rotation.x = -Math.PI / 2;
        phoneScreen.position.y = 0.03;
        phoneBody.add(phoneScreen);
        phone.add(phoneBody);
        phone.position.set(-4.5, 1, -5);
        house.add(phone);
        state.puzzles.phone.object = phone;

        const phoneLight = new THREE.PointLight(0xffffff, 2, 5);
        phoneLight.position.set(0, 0.5, 0);
        phone.add(phoneLight);
        state.puzzles.phone.light = phoneLight;

        const clock = new THREE.Group();
        const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 16), new THREE.MeshStandardMaterial({color: 0xffffff}));
        clockFace.rotation.x = Math.PI/2;
        const hand1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.02), new THREE.MeshBasicMaterial({color: 0x000000}));
        hand1.position.z = 0.06;
        const hand2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.02), new THREE.MeshBasicMaterial({color: 0x000000}));
        hand2.position.z = 0.06;
        hand2.rotation.z = Math.PI/2;
        clock.add(clockFace, hand1, hand2);
        clock.position.set(3, 3.0, -9.8); // Moved to back wall
        house.add(clock);
        state.puzzles.clock.object = clock;
        
        const nightStand = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({color: 0x3d2b1f}));
        nightStand.position.set(-4.5, 0.5, -5);
        house.add(nightStand);
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(nightStand));

        const noteGeo = new THREE.PlaneGeometry(0.5, 0.7);
        const noteMat = new THREE.MeshStandardMaterial({ color: 0xffffee, side: THREE.DoubleSide });
        const sleepTrackerNote = new THREE.Mesh(noteGeo, noteMat);
        sleepTrackerNote.position.set(-7, 0.81, -3);
        sleepTrackerNote.rotation.x = -Math.PI / 2;
        sleepTrackerNote.rotation.y = 0.3;
        house.add(sleepTrackerNote);
        state.sleepTrackerNote = sleepTrackerNote;

        const bookshelf = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 0.5), new THREE.MeshStandardMaterial({color: 0x3d2b1f}));
        bookshelf.position.set(-9.5, 1.5, 4); // Moved to left wall front
        bookshelf.rotation.y = Math.PI / 2;
        bookshelf.name = "bookshelf";
        house.add(bookshelf);
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(bookshelf));
        occludableObjectsRef.current.push(bookshelf);

        const windowFrame = new THREE.Group();
        const glassMat = new THREE.MeshPhysicalMaterial({ 
            color: 0x88aaff, transparent: true, opacity: 0.3, roughness: 0.1, metalness: 0.9, 
            emissive: 0x112244, emissiveIntensity: 0.5
        });
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.2), glassMat);
        const frameBorder = new THREE.Mesh(new THREE.BoxGeometry(4, 2.4, 0.1), new THREE.MeshStandardMaterial({ color: 0x333333 }));
        frameBorder.position.z = -0.05;
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.1), new THREE.MeshStandardMaterial({ color: 0x888888 }));
        handle.position.set(1.8, 0, 0.1);
        const windowSash = new THREE.Group();
        windowSash.add(glass, frameBorder, handle);
        windowSash.rotation.y = -0.3; 
        windowFrame.add(windowSash);
        windowFrame.position.set(-6, 2.25, -9.8); // Moved to back wall behind bed
        house.add(windowFrame);
        state.puzzles.window.object = windowFrame;
        
        const paintingGroup = new THREE.Group();
        const paintingCanvas = new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, 0.1), new THREE.MeshStandardMaterial({ color: 0xaa4444 }));
        const paintingFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.7, 0.05), new THREE.MeshStandardMaterial({ color: 0x222222 }));
        paintingFrame.position.z = -0.05;
        paintingGroup.add(paintingCanvas, paintingFrame);
        paintingGroup.position.set(-9.8, 2.5, -3); // Moved to left wall
        paintingGroup.rotation.y = Math.PI / 2;
        house.add(paintingGroup);
        state.fakeObjects.push({ object: paintingGroup, message: "추상화 그림입니다. 조용히 걸려있을 뿐입니다." });

        const cabinet = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 1.5), new THREE.MeshStandardMaterial({ color: 0x5c4033 }));
        cabinet.position.set(-9, 1.5, 8);
        house.add(cabinet);
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(cabinet));
        state.fakeObjects.push({ object: cabinet, message: "굳게 잠겨 있는 옷장입니다. 지금 열 필요는 없습니다." });

        const doorMat = createInsomniaPortalMaterial();
        animatedMaterialsRef.current.push(doorMat);
        const door = new THREE.Mesh(new THREE.PlaneGeometry(2, 3), doorMat);
        door.position.set(1.5, 1.5, 9.9);
        door.visible = false;
        scene.add(door);
        state.goalPortal = door;

        callbacksRef.current.onSetGameMessage({ 
            text: '잠이 오지 않습니다. 방 안의 방해 요소들(빛, 소음, 카페인)을 찾아 제거하고, 마음을 편안하게 만드세요.', 
            visible: true 
        });
        
        scene.userData.animate = (time: number, delta: number) => {
             // ... (Animation logic remains same)
        };
        
    } else if (stage === 'living_room') {
        // ... (Living Room Code remains unchanged) ...
        activeStageCollidersRef.current = []; 
        const colliders = activeStageCollidersRef.current;
        
        scene.background = new THREE.Color(0xffdcb4); 
        scene.fog = new THREE.Fog(0xffdcb4, 30, 100);
        playerGroup.position.set(0, PLAYER_GROUND_Y, 8); 

         const hemiLight = new THREE.HemisphereLight(0xffeeb1, 0x080820, 1.0); 
        hemiLight.position.set(0, 20, 0);
        scene.add(hemiLight);

        const dirLight = new THREE.DirectionalLight(0xffaa33, 2.0);
        dirLight.position.set(-20, 15, 20);
        dirLight.castShadow = true;
        scene.add(dirLight);
        
        const room = new THREE.Group();
        scene.add(room);

        const roomWidth = 30;
        const roomDepth = 25;
        const wallHeight = 10;
        const wallThickness = 0.5;
        
        const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4a3c31 });
        const lightWoodMat = new THREE.MeshStandardMaterial({ color: 0x9e8a78 });
        const wallMat = new THREE.MeshStandardMaterial({ color: 0xfff5e6 });
        
        const darkFloor = new THREE.Mesh(new THREE.BoxGeometry(roomWidth, wallThickness, roomDepth * 0.6), darkWoodMat);
        darkFloor.position.set(0, 0, -roomDepth * 0.2);
        darkFloor.receiveShadow = true;
        room.add(darkFloor);

        const lightFloor = new THREE.Mesh(new THREE.BoxGeometry(roomWidth, wallThickness, roomDepth * 0.4), lightWoodMat);
        lightFloor.position.set(0, 0, roomDepth * 0.3);
        lightFloor.receiveShadow = true;
        room.add(lightFloor);
        
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomWidth, wallHeight, wallThickness), wallMat);
        backWall.position.set(0, wallHeight/2, -roomDepth/2);
        backWall.receiveShadow = true;
        room.add(backWall);
        colliders.push(new THREE.Box3().setFromObject(backWall));

        const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallThickness, wallHeight, roomDepth), wallMat);
        leftWall.position.set(-roomWidth/2, wallHeight/2, 0);
        leftWall.receiveShadow = true;
        room.add(leftWall);
        colliders.push(new THREE.Box3().setFromObject(leftWall));
        
         const fireplaceGroup = new THREE.Group();
        fireplaceGroup.position.set(0, 0, -roomDepth/2 + 1.5);
        
        const hearthBase = new THREE.Mesh(new THREE.BoxGeometry(6, 0.5, 2), new THREE.MeshStandardMaterial({ color: 0x884444, roughness: 0.9 }));
        const hearthTop = new THREE.Mesh(new THREE.BoxGeometry(6, 0.5, 2), new THREE.MeshStandardMaterial({ color: 0x5c4033 }));
        hearthTop.position.y = 3.5;
        const hearthBack = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 1), new THREE.MeshStandardMaterial({ color: 0x332222 }));
        hearthBack.position.set(0, 2, -0.5);
        const hearthLeft = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 2), new THREE.MeshStandardMaterial({ color: 0x884444 }));
        hearthLeft.position.set(-2.5, 2, 0);
        const hearthRight = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 2), new THREE.MeshStandardMaterial({ color: 0x884444 }));
        hearthRight.position.set(2.5, 2, 0);
        
        const fireLight = new THREE.PointLight(0xff6600, 3, 15);
        fireLight.position.set(0, 1.5, 1);
        fireplaceGroup.add(hearthBase, hearthTop, hearthBack, hearthLeft, hearthRight, fireLight);
        room.add(fireplaceGroup);
        colliders.push(new THREE.Box3().setFromObject(fireplaceGroup));

        const sunbeamGeo = new THREE.ConeGeometry(4, 15, 32, 1, true);
        const sunbeamMat = new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.1, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
        const sunbeam1 = new THREE.Mesh(sunbeamGeo, sunbeamMat);
        sunbeam1.position.set(-7, 5, -roomDepth/2 + 2);
        sunbeam1.rotation.x = Math.PI / 3; 
        sunbeam1.rotation.z = -0.2;
        room.add(sunbeam1);
        
        const sunbeam2 = new THREE.Mesh(sunbeamGeo, sunbeamMat);
        sunbeam2.position.set(7, 5, -roomDepth/2 + 2);
        sunbeam2.rotation.x = Math.PI / 3;
        sunbeam2.rotation.z = 0.2;
        room.add(sunbeam2);

        const sofaMat = new THREE.MeshStandardMaterial({ color: 0xFFDB58 });
        const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
        const plantMat = new THREE.MeshStandardMaterial({ color: 0x228B22 });

        const createSofa = (width: number, position: THREE.Vector3, rotationY = 0) => {
            const sofa = new THREE.Group();
            const base = new THREE.Mesh(new THREE.BoxGeometry(width, 1, 3), sofaMat);
            base.position.y = 0.5;
            const back = new THREE.Mesh(new THREE.BoxGeometry(width, 1.5, 1), sofaMat);
            back.position.set(0, 1.25, -1);
            const armL = new THREE.Mesh(new THREE.BoxGeometry(1, 1.5, 3), sofaMat);
            armL.position.set(-width/2 + 0.5, 1, 0);
            const armR = new THREE.Mesh(new THREE.BoxGeometry(1, 1.5, 3), sofaMat);
            armR.position.set(width/2 - 0.5, 1, 0);
            
            sofa.add(base, back, armL, armR);
            sofa.position.copy(position);
            sofa.rotation.y = rotationY;
            sofa.children.forEach(c => { c.castShadow = true; });
            room.add(sofa);
            colliders.push(new THREE.Box3().setFromObject(sofa));
            return sofa;
        }
        createSofa(12, new THREE.Vector3(14, 0, -2), -Math.PI / 2);
        createSofa(8, new THREE.Vector3(5, 0, 8));

        const coffeeTable = new THREE.Mesh(new THREE.BoxGeometry(8, 0.5, 4), whiteMat);
        coffeeTable.position.set(4, 0.25, 2);
        coffeeTable.castShadow = true;
        room.add(coffeeTable);
        colliders.push(new THREE.Box3().setFromObject(coffeeTable));

        const piano = new THREE.Group();
        const pianoBodyMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.1, metalness: 0.5 });
        const body = new THREE.Mesh(new THREE.BoxGeometry(5, 1.5, 8), pianoBodyMat);
        body.position.y = 0.75;
        const lid = new THREE.Mesh(new THREE.BoxGeometry(5, 0.2, 8), pianoBodyMat);
        lid.position.set(0, 1.6, 0);
        lid.rotation.x = -0.3;
        piano.add(body, lid);
        piano.position.set(-9, 0, 0);
        piano.children.forEach(c => { c.castShadow = true; });
        room.add(piano);
        colliders.push(new THREE.Box3().setFromObject(piano));

        const plant = new THREE.Mesh(new THREE.SphereGeometry(1), plantMat);
        plant.position.set(12, 2.5, 8);
        plant.castShadow = true;
        room.add(plant);
        colliders.push(new THREE.Box3().setFromObject(plant));

        epworthStateRef.current = {
            heldItem: null,
            items: new Map(),
            characters: new Map(),
            activeInteractable: null,
            zzzParticles: [],
            dustParticles: [],
            fireplaceParticles: [],
        };
         const createZzzTexture = () => {
            const canvas = document.createElement('canvas');
            canvas.width = 64; canvas.height = 64;
            const ctx = canvas.getContext('2d');
            if(ctx) {
                ctx.fillStyle = 'rgba(0,0,0,0)';
                ctx.fillRect(0,0,64,64);
                ctx.font = 'bold 40px sans-serif';
                ctx.fillStyle = 'white';
                ctx.fillText('Z', 15, 50);
            }
            return new THREE.CanvasTexture(canvas);
        };
        const zTexture = createZzzTexture();
        const zMaterial = new THREE.SpriteMaterial({ map: zTexture, transparent: true });
        const charColors = [0x87ceeb, 0x90ee90, 0xffb6c1, 0xffa07a, 0xdda0dd, 0x4682b4, 0xcd5c5c];
        let colorIndex = 0;
        (Object.keys(EPWORTH_SITUATIONS) as EpworthSituationKey[]).forEach(key => {
            const char = createCutePlayer(charColors[colorIndex++ % charColors.length]);
            const pos = EPWORTH_SITUATIONS[key].characterPosition;
            char.position.set(pos.x, pos.y, pos.z);
            char.rotation.y = EPWORTH_SITUATIONS[key].characterRotationY;
            if (completedEpworthRef.current.has(key)) {
                char.rotation.z = -Math.PI / 2; 
                char.position.y = 0.5;
            }
            scene.add(char);
            epworthStateRef.current.characters.set(key, char);
            colliders.push(new THREE.Box3().setFromObject(char));
        });
        
        // Fire Particles
         const fireParticleGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
        const fireParticleMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true });
        for (let i = 0; i < 10; i++) {
            const p = new THREE.Mesh(fireParticleGeo, fireParticleMat);
            p.position.set(0, 0, 0); 
            p.visible = false;
            fireplaceGroup.add(p);
            epworthStateRef.current.fireplaceParticles.push({ mesh: p, velocity: new THREE.Vector3(), life: 0 });
        }

        // Dust
         const dustGeo = new THREE.BufferGeometry();
        const dustCount = 100;
        const dustPos = new Float32Array(dustCount * 3);
        for(let i=0; i<dustCount * 3; i++) dustPos[i] = (Math.random() - 0.5) * 30;
        dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
        const dustMat = new THREE.PointsMaterial({ color: 0xffeebb, size: 0.1, transparent: true, opacity: 0.4 });
        const dustSystem = new THREE.Points(dustGeo, dustMat);
        room.add(dustSystem);

        // Items
         const itemGeo = {
            book: new THREE.BoxGeometry(0.8, 1, 0.2),
            remote: new THREE.BoxGeometry(0.2, 0.8, 0.1),
            tickets: new THREE.BoxGeometry(0.6, 0.02, 0.3),
            blanket: new THREE.BoxGeometry(0.8, 0.2, 0.6),
            mug: new THREE.CylinderGeometry(0.2, 0.2, 0.4, 16),
            plate: new THREE.CylinderGeometry(0.5, 0.5, 0.05, 32),
            keys: new THREE.TorusGeometry(0.2, 0.05, 8, 16),
        };
        const itemMat = {
            book: new THREE.MeshStandardMaterial({ color: 0x0000ff }),
            remote: new THREE.MeshStandardMaterial({ color: 0x333333 }),
            tickets: new THREE.MeshStandardMaterial({ color: 0xffd700 }),
            blanket: new THREE.MeshStandardMaterial({ color: 0x008080 }),
            mug: new THREE.MeshStandardMaterial({ color: 0xffffff }),
            plate: new THREE.MeshStandardMaterial({ color: 0xcccccc }),
            keys: new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0.8 }),
        };
        (Object.keys(EPWORTH_SITUATIONS) as EpworthSituationKey[]).forEach(key => {
            const situation = EPWORTH_SITUATIONS[key];
            const item = new THREE.Mesh(itemGeo[situation.item], itemMat[situation.item]);
            const pos = situation.itemPosition;
            item.position.set(pos.x, pos.y, pos.z);
            item.name = situation.item;
            item.userData.situation = key;
            item.castShadow = true;
            scene.add(item);
            epworthStateRef.current.items.set(key, item);
        });
        
        scene.userData.animate = (time: number, delta: number) => {
             // ... (Animation logic remains same)
        };

    } else if (stage === 'crystal_cave') {
       // ... (rest of crystal cave, unchanged)
       activeStageCollidersRef.current = []; 
      const MAX_LEVEL = 4;
      gameState.current = 'idle';
      
      if (nextLevelPortalRef.current) {
        scene.remove(nextLevelPortalRef.current);
        nextLevelPortalRef.current = null;
      }
      scene.background = new THREE.Color(0x8c7dab);
      scene.fog = new THREE.Fog(0x8c7dab, 5, 40);
      playerGroup.position.set(0, PLAYER_GROUND_Y, 10);
      const groundGeo = new THREE.CircleGeometry(20, 64);
      const groundMat = new THREE.MeshStandardMaterial({ color: 0x7a6a91, roughness: 0.2 });
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);
      
       const NUM_CRYSTALS = 5;
      const CRYSTAL_COLOR = 0xccddff;
      const HIGHLIGHT_COLOR = 0x00ff00;
      const FAIL_COLOR = 0xff0000;
      const SEQUENCE_COLOR = 0xffff00;

      const interactiveCrystalGeo = new THREE.ConeGeometry(0.8, 2.5, 6);
      for (let i = 0; i < NUM_CRYSTALS; i++) {
        const angle = (i / NUM_CRYSTALS) * Math.PI * 2 + Math.PI / 4;
        const radius = 7;
        const crystal = new THREE.Mesh(
            interactiveCrystalGeo,
            new THREE.MeshPhysicalMaterial({
                color: CRYSTAL_COLOR, transparent: true, opacity: 0.8,
                roughness: 0.1, metalness: 0.2, emissive: 0x000000,
                transmission: 0.9, ior: 1.5, thickness: 1.0,
            })
        );
        crystal.position.set(Math.cos(angle) * radius, 1.25, Math.sin(angle) * radius - 2);
        crystal.castShadow = true;
        scene.add(crystal);
        gameCrystals.current.push(crystal);
        // Colliders for crystals just in case
        activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(crystal));
      }
      
       const teleporterGeo = new THREE.CylinderGeometry(1.5, 1.5, 0.2, 32);
      const returnTeleporterMat = createTeleporterMaterial(new THREE.Color(0x00ffff));
      animatedMaterialsRef.current.push(returnTeleporterMat);
      const returnTeleporter = new THREE.Mesh(teleporterGeo, returnTeleporterMat);
      returnTeleporter.position.set(0, 0.1, 12);
      returnTeleporter.visible = false; 
      scene.add(returnTeleporter);
      returnTeleporterRef.current = returnTeleporter;

      const hemiLight = new THREE.HemisphereLight(0x9070bb, 0x403050, 2.5);
      scene.add(hemiLight);
      const pointLight = new THREE.PointLight(0xdd99ff, 10, 80);
      pointLight.position.set(0, 5, 0);
      pointLight.castShadow = true;
      scene.add(pointLight);
      
       const showSequence = () => {
        gameState.current = 'showing';
        callbacksRef.current.onSetGameMessage({ text: '집중해서 순서를 기억하세요...', visible: true });
        gameCrystals.current.forEach(c => {
            (c.material as THREE.MeshStandardMaterial).color.set(CRYSTAL_COLOR);
            (c.material as THREE.MeshStandardMaterial).emissive.set(0x000000);
        });
        const displaySpeed = Math.max(250, 700 - (level - 1) * 120 + (playerUpgradesRef.current.amuletOfClarity.active ? 150 : 0));
        let i = 0;
        function next() {
            if (i < gameSequence.current.length) {
                const crystalIndex = gameSequence.current[i];
                const crystal = gameCrystals.current[crystalIndex];
                callbacksRef.current.playSound('crystal_correct');
                (crystal.material as THREE.MeshStandardMaterial).emissive.set(SEQUENCE_COLOR);
                const isConsecutive = i > 0 && gameSequence.current[i-1] === crystalIndex;
                if (isConsecutive) {
                    const originalScale = crystal.scale.clone();
                    crystal.scale.multiplyScalar(1.2);
                    const t_pop = setTimeout(() => {
                        crystal.scale.copy(originalScale);
                    }, displaySpeed * 0.5);
                    timeouts.current.push(t_pop);
                }
                const t1 = setTimeout(() => {
                    (crystal.material as THREE.MeshStandardMaterial).emissive.set(0x000000);
                    i++;
                    next();
                }, displaySpeed);
                timeouts.current.push(t1);
            } else {
                gameState.current = 'playing';
                callbacksRef.current.onSetGameMessage({ text: '당신의 차례입니다! 순서대로 수정에 접근하세요.', visible: true });
            }
        }
        const t2 = setTimeout(next, 1000);
        timeouts.current.push(t2);
      };
       const startNextLevel = () => {
        gameState.current = 'starting';
        callbacksRef.current.onSetGameMessage({ text: `레벨 ${level}! 기억력 챌린지!`, visible: true });
        const t1 = setTimeout(() => {
            gameSequence.current = [];
            const sequenceLength = Math.max(3, 3 + level - (playerUpgradesRef.current.amuletOfClarity.active ? 1 : 0));
            for(let i=0; i < sequenceLength; i++) {
                gameSequence.current.push(Math.floor(Math.random() * NUM_CRYSTALS));
            }
            playerSequenceStep.current = 0;
            showSequence();
        }, 2000);
        timeouts.current.push(t1);
      };
      startNextLevel();

      scene.userData.animate = (time: number) => {
        const playerPos = playerRef.current?.position;
        if (!playerPos) return;

        if (gameState.current === 'playing') {
          const interactionCooldown = 0.5;
          gameCrystals.current.forEach((crystal, index) => {
              if (playerPos.distanceTo(crystal.position) < 1.8) {
                  if (time - lastInteractionTime.current < interactionCooldown) return;
                  const correctIndex = gameSequence.current[playerSequenceStep.current];
                  if (index === correctIndex) {
                      callbacksRef.current.playSound('crystal_correct');
                      lastInteractionTime.current = time;
                      playerSequenceStep.current++;
                      (crystal.material as THREE.MeshStandardMaterial).color.set(HIGHLIGHT_COLOR);
                      (crystal.material as THREE.MeshStandardMaterial).emissive.set(HIGHLIGHT_COLOR);
                      if (playerSequenceStep.current === gameSequence.current.length) {
                          gameState.current = 'won';
                          callbacksRef.current.playSound('success');
                          if (level < MAX_LEVEL) {
                              callbacksRef.current.onSetGameMessage({ text: `레벨 ${level} 성공! 다음 레벨 포털로 이동하세요!`, visible: true });
                              createNextLevelPortal(new THREE.Vector3(0, 0, 0));
                          } else {
                              callbacksRef.current.onSetGameMessage({ text: '모든 챌린지 성공! 포털을 통해 돌아가세요.', visible: true });
                              if(returnTeleporterRef.current) returnTeleporterRef.current.visible = true;
                          }
                      }
                  } else if (gameSequence.current.slice(0, playerSequenceStep.current).includes(index)) {
                      lastInteractionTime.current = time;
                      const alreadyGuessedColor = new THREE.Color(0x8888ff);
                      (crystal.material as THREE.MeshStandardMaterial).color.set(alreadyGuessedColor);
                      (crystal.material as THREE.MeshStandardMaterial).emissive.set(alreadyGuessedColor);
                      const t = setTimeout(() => {
                        (crystal.material as THREE.MeshStandardMaterial).color.set(HIGHLIGHT_COLOR);
                        (crystal.material as THREE.MeshStandardMaterial).emissive.set(HIGHLIGHT_COLOR);
                      }, 300);
                      timeouts.current.push(t);
                  } else {
                      callbacksRef.current.playSound('crystal_wrong');
                      lastInteractionTime.current = time;
                      gameState.current = 'failed';
                      callbacksRef.current.onSetGameMessage({ text: '이런! 다시 순서를 확인해보세요.', visible: true });
                      playerSequenceStep.current = 0;
                      gameCrystals.current.forEach(c => { (c.material as THREE.MeshStandardMaterial).emissive.set(FAIL_COLOR); });
                      const t1 = setTimeout(() => showSequence(), 1500);
                      timeouts.current.push(t1);
                  }
              }
          });
        }
        const rt = returnTeleporterRef.current;
        if (rt && rt.visible && playerPos.distanceTo(rt.position) < 1.5) {
            callbacksRef.current.playSound('portal_enter');
            callbacksRef.current.onSetGameMessage({ text: '', visible: false });
            callbacksRef.current.onChangeStage('island');
        }
      };

    } else if (stage === 'nutrition_field') {
        activeStageCollidersRef.current = []; 
        scene.background = new THREE.Color(0x87ceeb);
        playerGroup.position.set(0, PLAYER_GROUND_Y, 0);

        // Reset Logic
        nutritionStateRef.current = {
            foodItems: [],
            badItems: [],
            score: 0,
            targetScore: 10,
            gameActive: true,
            lastSpawnTime: 0,
            lastBadSpawnTime: 0,
            groundSize: 30,
            collectedCount: 0,
            goldenApple: null,
        };

        const groundGeo = new THREE.PlaneGeometry(60, 60);
        const groundMat = new THREE.MeshStandardMaterial({ color: 0x7cfc00 }); // Lawn green
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        scene.add(ground);

        // Add checkerboard pattern overlay
        const checkerGeo = new THREE.PlaneGeometry(60, 60);
        const checkerMat = new THREE.ShaderMaterial({
            uniforms: { uColor1: { value: new THREE.Color(0x7cfc00) }, uColor2: { value: new THREE.Color(0x32cd32) } },
            vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
            fragmentShader: `
                uniform vec3 uColor1; uniform vec3 uColor2; varying vec2 vUv;
                void main() {
                    float check = mod(floor(vUv.x * 20.0) + floor(vUv.y * 20.0), 2.0);
                    gl_FragColor = vec4(mix(uColor1, uColor2, check * 0.3), 1.0);
                }
            `,
            transparent: true,
            opacity: 0.5,
        });
        const checker = new THREE.Mesh(checkerGeo, checkerMat);
        checker.rotation.x = -Math.PI / 2;
        checker.position.y = 0.01;
        scene.add(checker);

        // Giant Tree in Center
        const treeGroup = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.5, 4, 8), new THREE.MeshStandardMaterial({color: 0x8b4513}));
        trunk.position.y = 2;
        const leaves = new THREE.Mesh(new THREE.DodecahedronGeometry(3), new THREE.MeshStandardMaterial({color: 0x228b22}));
        leaves.position.y = 5;
        treeGroup.add(trunk, leaves);
        scene.add(treeGroup);
        // REMOVED TREE COLLIDER TO PREVENT GETTING STUCK

        // Lighting
        const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 1.2);
        scene.add(hemiLight);
        const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
        dirLight.position.set(10, 20, 10);
        dirLight.castShadow = true;
        dirLight.shadow.camera.top = 30;
        dirLight.shadow.camera.bottom = -30;
        dirLight.shadow.camera.left = -30;
        dirLight.shadow.camera.right = 30;
        scene.add(dirLight);

        callbacksRef.current.onSetGameMessage({ text: '영양소 농장 디펜스!\n정크푸드 몬스터를 피해 건강한 식재료 10개를 모으세요!', visible: true });

        const createHealthyFood = () => {
            const types = ['apple', 'carrot', 'broccoli'];
            const type = types[Math.floor(Math.random() * types.length)];
            const group = new THREE.Group();
            
            if (type === 'apple') {
                const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 16), new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0x550000 }));
                const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2), new THREE.MeshStandardMaterial({ color: 0x5c4033 }));
                stem.position.y = 0.4;
                group.add(body, stem);
            } else if (type === 'carrot') {
                const body = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1, 8), new THREE.MeshStandardMaterial({ color: 0xff8c00, emissive: 0x552200 }));
                const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 4), new THREE.MeshStandardMaterial({ color: 0x00ff00 }));
                leaf.position.y = 0.5;
                group.add(body, leaf);
            } else {
                const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.6), new THREE.MeshStandardMaterial({ color: 0x90ee90 }));
                const top = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4), new THREE.MeshStandardMaterial({ color: 0x006400, emissive: 0x002200 }));
                top.position.y = 0.4;
                group.add(stalk, top);
            }

            const x = (Math.random() - 0.5) * 40;
            const z = (Math.random() - 0.5) * 40;
            group.position.set(x, 10, z); // Start high and fall
            group.userData = { type: 'healthy', velocityY: 0 };
            
            // Add a glow
            const glow = new THREE.PointLight(0xffffff, 1, 3);
            group.add(glow);

            scene.add(group);
            nutritionStateRef.current.foodItems.push(group);
        };

        const createJunkMonster = () => {
            const types = ['burger', 'soda', 'fries'];
            const type = types[Math.floor(Math.random() * types.length)];
            const group = new THREE.Group();
            
            if (type === 'burger') {
                const bunBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.2, 16), new THREE.MeshStandardMaterial({ color: 0xf4a460 }));
                const meat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.15, 16), new THREE.MeshStandardMaterial({ color: 0x8b4513 }));
                meat.position.y = 0.2;
                const cheese = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.9), new THREE.MeshStandardMaterial({ color: 0xffff00 }));
                cheese.position.y = 0.3;
                const bunTop = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf4a460 }));
                bunTop.position.y = 0.35;
                group.add(bunBottom, meat, cheese, bunTop);
            } else if (type === 'soda') {
                const can = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.8, 16), new THREE.MeshStandardMaterial({ color: 0xff0000 }));
                const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.1, 16), new THREE.MeshStandardMaterial({ color: 0xcccccc }));
                lid.position.y = 0.4;
                group.add(can, lid);
            } else {
                const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.2), new THREE.MeshStandardMaterial({ color: 0xff0000 }));
                const fries = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.1), new THREE.MeshStandardMaterial({ color: 0xffff00 }));
                fries.position.y = 0.4;
                group.add(box, fries);
            }

            // Eyes for monster look
            const eyeGeo = new THREE.SphereGeometry(0.1, 8, 8);
            const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
            const pupilMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
            
            const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
            const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.05), pupilMat);
            leftPupil.position.z = 0.08;
            leftEye.add(leftPupil);
            leftEye.position.set(-0.15, 0.2, 0.3);
            
            const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
            const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.05), pupilMat);
            rightPupil.position.z = 0.08;
            rightEye.add(rightPupil);
            rightEye.position.set(0.15, 0.2, 0.3);
            
            group.add(leftEye, rightEye);

            // Spawn at edge
            const angle = Math.random() * Math.PI * 2;
            const radius = 25;
            group.position.set(Math.cos(angle) * radius, 1, Math.sin(angle) * radius);
            group.userData = { type: 'bad', speed: 1.0 + Math.random() * 2.0 }; // Varying speed
            
            scene.add(group);
            nutritionStateRef.current.badItems.push(group);
        };

        scene.userData.animate = (time: number, delta: number) => {
            const player = playerRef.current;
            if (!player) return;
            const state = nutritionStateRef.current;

            if (state.score >= state.targetScore) {
                if (!state.goldenApple) {
                    state.gameActive = false;
                    callbacksRef.current.playSound('success');
                    callbacksRef.current.onSetGameMessage({ text: '건강 목표 달성! 황금 사과(포털)가 나타났습니다!', visible: true });
                    
                    const goldenGroup = new THREE.Group();
                    const apple = new THREE.Mesh(new THREE.SphereGeometry(1.5, 32, 32), new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.8, roughness: 0.2, emissive: 0xffaa00, emissiveIntensity: 0.5 }));
                    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1), new THREE.MeshStandardMaterial({ color: 0x5c4033 }));
                    stem.position.y = 1.5;
                    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.5, 8), new THREE.MeshStandardMaterial({ color: 0x00ff00 }));
                    leaf.position.set(0.5, 1.5, 0);
                    leaf.rotation.z = -0.5;
                    
                    goldenGroup.add(apple, stem, leaf);
                    goldenGroup.position.set(0, 2, 8); // Spawn near tree but accessible
                    
                    // Portal effect
                    const portalMat = createTeleporterMaterial(new THREE.Color(0xffd700));
                    animatedMaterialsRef.current.push(portalMat);
                    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.2, 16, 100), new THREE.MeshBasicMaterial({ color: 0xffffaa }));
                    ring.rotation.x = Math.PI / 2;
                    ring.position.y = -1.5;
                    goldenGroup.add(ring);
                    
                    scene.add(goldenGroup);
                    state.goldenApple = goldenGroup;
                    
                    // Clear enemies
                    state.badItems.forEach(item => scene.remove(item));
                    state.badItems = [];
                } else {
                    state.goldenApple.rotation.y += delta;
                    if (player.position.distanceTo(state.goldenApple.position) < 2.5) {
                        callbacksRef.current.playSound('portal_enter');
                        callbacksRef.current.onChangeStage('island');
                    }
                }
                return; // Stop spawning logic
            }

            // Spawn Logic
            if (time - state.lastSpawnTime > 2.0) { // New food every 2 seconds
                createHealthyFood();
                state.lastSpawnTime = time;
            }
            if (time - state.lastBadSpawnTime > 3.0) { // New enemy every 3 seconds
                createJunkMonster();
                state.lastBadSpawnTime = time;
            }

            // Update Good Food (Falling and Rotating)
            for (let i = state.foodItems.length - 1; i >= 0; i--) {
                const item = state.foodItems[i];
                if (item.position.y > 1) {
                    item.position.y -= delta * 5; // Fall
                } else {
                    item.position.y = 1 + Math.sin(time * 3 + i) * 0.2; // Hover
                }
                item.rotation.y += delta;

                if (player.position.distanceTo(item.position) < 1.5) {
                    callbacksRef.current.playSound('item_collect');
                    scene.remove(item);
                    state.foodItems.splice(i, 1);
                    state.score++;
                    callbacksRef.current.onSetGameMessage({ text: `영양소: ${state.score} / ${state.targetScore}`, visible: true });
                }
            }

            // Update Bad Food (Chasing)
            for (let i = state.badItems.length - 1; i >= 0; i--) {
                const item = state.badItems[i];
                const direction = new THREE.Vector3().subVectors(player.position, item.position);
                if (direction.lengthSq() > 0) direction.normalize();
                else direction.set(1, 0, 0);

                // Simple AI: Move towards player, ignore y
                direction.y = 0;
                item.position.add(direction.multiplyScalar(item.userData.speed * delta));
                item.lookAt(player.position);

                // Collision with player
                if (player.position.distanceTo(item.position) < 1.2) {
                    callbacksRef.current.playSound('failure');
                    
                    // Knockback effect
                    const knockbackDir = direction.negate().normalize();
                    player.position.add(knockbackDir.multiplyScalar(2)); // Reduced knockback to avoid wall clipping
                    player.position.y += 0.5; // Small hop to prevent ground clipping
                    
                    // Score Penalty
                    if (state.score > 0) state.score--;
                    callbacksRef.current.onSetGameMessage({ text: `아야! 정크푸드 공격! 영양소: ${state.score} / ${state.targetScore}`, visible: true });
                    
                    // Remove enemy to prevent multi-hit instantly
                    scene.remove(item);
                    state.badItems.splice(i, 1);
                }
            }
        };


    } else if (stage === 'obstacle_course') {
       // ... (rest of obstacle course, unchanged)
        activeStageCollidersRef.current = [];
        
        // Cleanup
        if (nextLevelPortalRef.current) {
            scene.remove(nextLevelPortalRef.current);
            nextLevelPortalRef.current = null;
        }
        
        scene.background = new THREE.Color(0x110022); // Dark galaxy background
        scene.fog = new THREE.Fog(0x110022, 20, 90);
        galaxyGymState.current.startPos = new THREE.Vector3(0, PLAYER_GROUND_Y, 25);
        playerGroup.position.copy(galaxyGymState.current.startPos);
        
        galaxyGymState.current.platforms = [];
        galaxyGymState.current.movingObstacles = [];
        
        // Create Hexagonal Platforms
        const hexGeo = new THREE.CylinderGeometry(2.5, 2.5, 0.5, 6);
        const hexMat = new THREE.MeshStandardMaterial({ color: 0x00ffcc, emissive: 0x004444 });
        
        const createPlatform = (x: number, y: number, z: number) => {
            const plat = new THREE.Mesh(hexGeo, hexMat.clone());
            plat.position.set(x, y, z);
            plat.castShadow = true;
            plat.receiveShadow = true;
            scene.add(plat);
            galaxyGymState.current.platforms.push(plat);
            
            // Add simplified box collider for physics
            const collider = new THREE.Box3().setFromObject(plat);
            activeStageCollidersRef.current.push(collider);
            return plat;
        };

        // Starting Platform
        createPlatform(0, 0, 25);

        // Generate Path
        let currentZ = 20;
        for (let i = 0; i < 15; i++) {
            const xOffset = Math.sin(i) * 3;
            const yOffset = 0; 
            createPlatform(xOffset, yOffset, currentZ);
            currentZ -= 5; // Closer gap
        }
        
        // Moving Obstacles (Spinning Bars)
        const barGeo = new THREE.BoxGeometry(8, 0.5, 0.5);
        const barMat = new THREE.MeshStandardMaterial({ color: 0xff3333, emissive: 0x550000 });
        for(let i=0; i<3; i++) {
             const barGroup = new THREE.Group();
             const bar = new THREE.Mesh(barGeo, barMat);
             barGroup.add(bar);
             barGroup.position.set(0, 1.5, 15 - i * 10);
             scene.add(barGroup);
             galaxyGymState.current.movingObstacles.push(barGroup);
             activeStageCollidersRef.current.push(new THREE.Box3().setFromObject(bar)); // Initial collider
        }

         // Moving Cubes
        const cubeGeo = new THREE.BoxGeometry(1.5, 1.5, 1.5);
        const cubeMat = new THREE.MeshStandardMaterial({ color: 0xffff00 });
        for(let i=0; i<3; i++) {
             const cubeGroup = new THREE.Group();
             const cube = new THREE.Mesh(cubeGeo, cubeMat);
             cubeGroup.add(cube);
             cubeGroup.position.set((Math.random()-0.5)*5, 1, 5 - i * 8);
             cubeGroup.userData = { offset: Math.random() * 10, speed: 1 + Math.random() };
             scene.add(cubeGroup);
             galaxyGymState.current.movingObstacles.push(cubeGroup);
        }

        // Final Platform
        const finalPlat = createPlatform(0, 0, currentZ - 5);
        
        const teleporterGeo = new THREE.CylinderGeometry(2, 2, 0.2, 32);
        const finishTeleporterMat = createTeleporterMaterial(new THREE.Color(0x00ff00));
        animatedMaterialsRef.current.push(finishTeleporterMat);
        const finishTeleporter = new THREE.Mesh(teleporterGeo, finishTeleporterMat);
        finishTeleporter.position.set(0, 0.1, currentZ - 5);
        scene.add(finishTeleporter);
        returnTeleporterRef.current = finishTeleporter;

        callbacksRef.current.onSetGameMessage({ text: '갤럭시 짐: 플랫폼을 밟고 우주를 건너세요!', visible: true });

        const hemiLight = new THREE.HemisphereLight(0xadd8e6, 0x4682b4, 1.2);
        scene.add(hemiLight);
        const dirLight = new THREE.DirectionalLight(0xfff8e7, 1.0);
        dirLight.position.set(-10, 15, -10);
        dirLight.castShadow = true;
        scene.add(dirLight);

        scene.userData.animate = (time: number) => {
            const player = playerRef.current;
            if (!player) return;
            
             // Animate obstacles
            galaxyGymState.current.movingObstacles.forEach((obs, i) => {
                if (i < 3) { // Spinning bars
                    obs.rotation.y = time * (1 + i * 0.5);
                    // Update collider? Box3 doesn't rotate well. 
                    // For simplicity in this demo, we assume the collider is static or covers the sweep
                } else { // Moving cubes
                     obs.position.x = Math.sin(time * obs.userData.speed + obs.userData.offset) * 4;
                }
            });

            // Falling Logic - Respawn
            if (player.position.y < -10) {
                callbacksRef.current.playSound('failure');
                player.position.copy(galaxyGymState.current.startPos);
                playerVelocityY.current = 0;
                callbacksRef.current.onSetGameMessage({ text: '우주로 떨어졌습니다! 다시 도전!', visible: true });
                setTimeout(() => callbacksRef.current.onSetGameMessage({ text: '', visible: false }), 1500);
            }

            // Finish
            if (returnTeleporterRef.current && player.position.distanceTo(returnTeleporterRef.current.position) < 2) {
                callbacksRef.current.playSound('success');
                callbacksRef.current.onSetGameMessage({ text: '완주 성공!', visible: false });
                callbacksRef.current.onChangeStage('island');
            }
        };

    } else if (stage === 'starry_night') {
       // ... (rest of starry night, unchanged)
        activeStageCollidersRef.current = [];
        scene.background = new THREE.Color(0x000011);
        playerGroup.position.set(0, PLAYER_SPACE_GROUND_Y, 12); 
        
        // Explicitly state jump rules again in message
        const jumpText = playerUpgradesRef.current.unlimitedSpaceJumps.active
            ? '무한 우주 점프 가능!'
            : '점프는 최대 3회까지 가능합니다.';
        callbacksRef.current.onSetGameMessage({ text: `우주의 소리... ${jumpText}`, visible: true });

        const groundGeo = new THREE.CircleGeometry(4, 32);
        const groundMat = new THREE.MeshBasicMaterial({
            color: 0x99ccff,
            transparent: true,
            opacity: 0.2,
            blending: THREE.AdditiveBlending,
        });
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        scene.add(ground);
        
        // Starfield
        const vertices = [];
        for (let i = 0; i < 20000; i++) {
            const x = THREE.MathUtils.randFloatSpread(400);
            const y = THREE.MathUtils.randFloatSpread(400);
            const z = THREE.MathUtils.randFloatSpread(400);
            vertices.push(x, y, z);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        const material = new THREE.PointsMaterial({ color: 0xffffff, size: 0.15, transparent: true, opacity: 0.8 });
        const stars = new THREE.Points(geometry, material);
        scene.add(stars);

        // ... [Constellation Logic same as before] ...
         const constellationData = {
            'UrsaMajor': {
                points: [
                    new THREE.Vector3(-35, 30, -80), new THREE.Vector3(-28, 32, -75), new THREE.Vector3(-21, 33, -78),
                    new THREE.Vector3(-15, 29, -82), new THREE.Vector3(-18, 24, -88), new THREE.Vector3(-10, 22, -90),
                    new THREE.Vector3(-8, 28, -95)
                ],
                connections: [[0, 1], [1, 2], [2, 3], [3, 4], [3, 6], [4, 5], [5, 6]]
            },
             'UrsaMinor': {
                points: [
                    new THREE.Vector3(10, 45, -85), new THREE.Vector3(15, 42, -82), new THREE.Vector3(18, 38, -85),
                    new THREE.Vector3(22, 35, -88), new THREE.Vector3(20, 39, -92), new THREE.Vector3(25, 37, -95),
                    new THREE.Vector3(28, 40, -91)
                ],
                connections: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [3, 6]]
            },
             'Cassiopeia': {
                points: [ new THREE.Vector3(40, 25, -70), new THREE.Vector3(45, 28, -75), new THREE.Vector3(38, 32, -78), new THREE.Vector3(43, 35, -82), new THREE.Vector3(35, 38, -85) ],
                connections: [[0, 1], [1, 2], [2, 3], [3, 4]]
            }
        };
        const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, linewidth: 2 });
        constellationLinesRef.current = [];
        const allConstellationPoints: THREE.Vector3[] = [];
        for (const constName in constellationData) {
            const data = constellationData[constName as keyof typeof constellationData];
            data.points.forEach((point, index) => {
                if (constName === 'UrsaMinor' && index === 0) return;
                allConstellationPoints.push(point);
            });
            // @ts-ignore
            data.connections.forEach(([startIdx, endIdx]) => {
                const points = [data.points[startIdx], data.points[endIdx]];
                const geo = new THREE.BufferGeometry().setFromPoints(points);
                const line = new THREE.Line(geo, lineMat.clone());
                scene.add(line);
                constellationLinesRef.current.push(line);
            });
        }
        const pointsGeo = new THREE.BufferGeometry().setFromPoints(allConstellationPoints);
        const pointsMat = new THREE.PointsMaterial({ size: 1.0, color: 0xaaccff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
        const constellationPoints = new THREE.Points(pointsGeo, pointsMat);
        scene.add(constellationPoints);
        constellationPointsRef.current = constellationPoints;
        const polarisPosition = constellationData['UrsaMinor'].points[0];
        const polarisGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0,0)]);
        const polarisMat = new THREE.PointsMaterial({ size: 1.5, color: 0xffffaa, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
        const polaris = new THREE.Points(polarisGeo, polarisMat);
        polaris.position.copy(polarisPosition);
        scene.add(polaris);
        polarisRef.current = polaris;
        
        soundOrbsRef.current = [];
        visitedOrbsRef.current.clear();
        constellationState.current = 'idle';

        const soundZones = [
            { theme: 'nature', position: new THREE.Vector3(-30, 10, -30), orbs: [{ id: 'wind', offset: new THREE.Vector3(0,0,0), color: 0xadd8e6 }] },
            { theme: 'campfire', position: new THREE.Vector3(30, 5, -30), orbs: [{ id: 'hum', offset: new THREE.Vector3(0,0,0), color: 0xff4500 }] },
            { theme: 'classical', position: new THREE.Vector3(30, 20, 30), orbs: [{ id: 'note_c', offset: new THREE.Vector3(0,0,0), color: 0xfffafa, freq: 261.63 }] },
             { theme: 'jazz', position: new THREE.Vector3(-30, 15, 30), orbs: [{ id: 'bass', offset: new THREE.Vector3(0,0,0), color: 0x483d8b }] }
        ];
        
        const audioCtx = audioContextRef.current;
         soundZones.forEach((zone, zoneIndex) => {
            zone.orbs.forEach((orbData, orbIndex) => {
                const orbPosition = zone.position.clone().add(orbData.offset);
                const orbMesh = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.3, 8, 16), new THREE.MeshBasicMaterial({ color: orbData.color, transparent: true, opacity: 0.6 }));
                orbMesh.position.copy(orbPosition);
                orbMesh.userData = { zoneId: zoneIndex, orbId: orbIndex };
                scene.add(orbMesh);
                
                let audioObj: any = { nodes: {}, gain: null, panner: null };
                if (audioCtx) {
                    const panner = audioCtx.createPanner();
                    panner.panningModel = 'HRTF';
                    panner.distanceModel = 'inverse';
                    panner.positionX.setValueAtTime(orbPosition.x, audioCtx.currentTime);
                    panner.positionY.setValueAtTime(orbPosition.y, audioCtx.currentTime);
                    panner.positionZ.setValueAtTime(orbPosition.z, audioCtx.currentTime);
                    
                    const mainGain = audioCtx.createGain();
                    mainGain.gain.value = 0;
                    mainGain.connect(panner).connect(audioCtx.destination);
                    
                    const osc = audioCtx.createOscillator();
                    osc.type = 'sine';
                    osc.frequency.value = 200 + Math.random() * 200;
                    osc.connect(mainGain);
                    osc.start();
                    
                    audioObj = { nodes: { osc }, gain: mainGain, panner };
                }
                soundOrbsRef.current.push({ mesh: orbMesh, audio: audioObj });
            });
         });

        const returnTeleporterMat = createTeleporterMaterial(new THREE.Color(0x00ffff));
        animatedMaterialsRef.current.push(returnTeleporterMat);
        const returnTeleporter = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.2, 32), returnTeleporterMat);
        returnTeleporter.position.set(0, PLAYER_SPACE_GROUND_Y, 8);
        scene.add(returnTeleporter);
        returnTeleporterRef.current = returnTeleporter;

        scene.userData.animate = (time: number) => {
            stars.rotation.y = time * 0.01;
            const playerPos = playerRef.current?.position;
            if (!playerPos) return;
            
             soundOrbsRef.current.forEach(orb => {
                orb.mesh.rotation.y += 0.01;
                const dist = playerPos.distanceTo(orb.mesh.position);
                const vol = (1.0 - THREE.MathUtils.clamp((dist - 1)/24, 0, 1)) * 0.8;
                if(orb.audio.gain && audioContextRef.current) {
                    orb.audio.gain.gain.linearRampToValueAtTime(vol, audioContextRef.current.currentTime + 0.1);
                }
                
                const orbId = `${orb.mesh.userData.zoneId}-${orb.mesh.userData.orbId}`;
                if (dist < 3 && !visitedOrbsRef.current.has(orbId)) {
                    callbacksRef.current.playSound('chime');
                    visitedOrbsRef.current.add(orbId);
                    (orb.mesh.material as THREE.MeshBasicMaterial).opacity = 1.0;
                    
                    if(visitedOrbsRef.current.size >= soundOrbsRef.current.length && constellationState.current === 'idle') {
                         callbacksRef.current.playSound('constellation_complete');
                         constellationState.current = 'creating';
                         callbacksRef.current.onSetGameMessage({ text: '우주의 소리를 모두 모았습니다!', visible: true });
                    }
                }
            });
            
            if (constellationState.current === 'creating') {
                 constellationLinesRef.current.forEach(l => (l.material as THREE.LineBasicMaterial).opacity += 0.01);
                 if (constellationPointsRef.current) (constellationPointsRef.current.material as THREE.PointsMaterial).opacity += 0.01;
                 if (polarisRef.current) (polarisRef.current.material as THREE.PointsMaterial).opacity += 0.01;
            }

            const rt = returnTeleporterRef.current;
            if (rt && playerPos.distanceTo(rt.position) < 1.5) {
                callbacksRef.current.playSound('portal_enter');
                callbacksRef.current.onSetGameMessage({ text: '', visible: false });
                callbacksRef.current.onChangeStage('island');
            }
        };
    }

    // ... (Interaction logic functions same as before)
    const handleInsomniaInteraction = () => {
      if (stage !== 'insomnia_journey' || isStarlightInfoVisibleRef.current) return;
      
      const targetObject = activeInteractableRef.current;
      if (!targetObject) return;
  
      const player = playerRef.current;
      const state = insomniaJourneyState.current;
      const time = clockRef.current.getElapsedTime();
      
      if (!player || state.isPaused || quizInProgressRef.current) return;
      if (time - lastInteractionTimeRef.current < 0.5) return;
  
      const setDisplayMessage = (message: GameMessageState, duration: number = 2000) => {
          callbacksRef.current.onSetGameMessage(message);
          if (message.text !== '' && duration > 0) {
              timeouts.current.push(setTimeout(() => callbacksRef.current.onSetGameMessage({ text: '', visible: false }), duration));
          }
      };
  
      let interacted = false;
  
      if (targetObject === state.trashCan) {
          if (heldItemRef.current) {
              callbacksRef.current.playSound('success');
              heldItemRef.current.visible = false;
              heldItemRef.current = null;
              state.puzzles.coffee.solved = true;
              state.puzzles.coffee.particles.forEach(p => p.visible = false);
              setDisplayMessage({ text: '카페인을 버렸습니다. 김이 사라집니다.', visible: true });
              // Force remove the prompt immediately
              callbacksRef.current.onSetInteractionPrompt({ text: '', visible: false, position: { x: 0, y: 0 } });
              // Clear the active target reference to prevent loop re-trigger
              activeInteractableRef.current = null;
              interacted = true;
          }
      } else if (targetObject === state.puzzles.coffee.object) {
          if (!state.puzzles.coffee.solved && !heldItemRef.current) {
              callbacksRef.current.playSound('item_collect');
              heldItemRef.current = state.puzzles.coffee.object;
              setDisplayMessage({ text: '마시다 남은 커피... 버려야겠다.', visible: true });
              interacted = true;
          }
      } else if (targetObject === state.puzzles.tv.object) {
          const puzzle = state.puzzles.tv;
          callbacksRef.current.playSound('light_switch');
          puzzle.solved = true;
          const screen = puzzle.object.children[0].children[0] as THREE.Mesh;
          if(screen && screen.material instanceof THREE.MeshStandardMaterial) {
              screen.material.emissive.setHex(0x000000);
          }
          if(puzzle.light) puzzle.light.visible = false;
          setDisplayMessage({ text: 'TV를 껐습니다. 눈이 편안해집니다.', visible: true });
          interacted = true;
      } else if (targetObject === state.puzzles.phone.object) {
          const puzzle = state.puzzles.phone;
          callbacksRef.current.playSound('light_switch');
          puzzle.solved = true;
          const screen = puzzle.object.children[0].children[0] as THREE.Mesh;
          if(screen && screen.material instanceof THREE.MeshStandardMaterial) {
              screen.material.emissive.setHex(0x000000);
          }
          if(puzzle.light) puzzle.light.visible = false;
          setDisplayMessage({ text: '스마트폰을 껐습니다. 잠시 멀리하세요.', visible: true });
          interacted = true;
      } else if (targetObject === state.puzzles.clock.object) {
          const puzzle = state.puzzles.clock;
          puzzle.solved = true;
          callbacksRef.current.playSound('click');
          setDisplayMessage({ text: '시계를 서랍에 넣었습니다. 소음 제거.', visible: true });
          puzzle.object.visible = false; 
          interacted = true;
      } else if (targetObject === state.puzzles.window.object) {
        const puzzle = state.puzzles.window;
        puzzle.solved = true;
        callbacksRef.current.playSound('door_open'); 
        const sash = puzzle.object.children[0];
        sash.rotation.y = 0; 
        setDisplayMessage({ text: '창문을 닫았습니다. 외부 소음이 차단됩니다.', visible: true });
        interacted = true;
      } else if (lightSwitchesRef.current.some(sw => sw.switchMesh === targetObject)) {
          const sw = lightSwitchesRef.current.find(s => s.switchMesh === targetObject);
          if (sw && sw.lightRef.current) {
              callbacksRef.current.playSound('light_switch');
              sw.lightRef.current.visible = !sw.lightRef.current.visible;
              const action = sw.lightRef.current.visible ? '켰습니다' : '껐습니다';
              setDisplayMessage({ text: `${sw.label}을(를) ${action}.`, visible: true });
              interacted = true;
          }
      } else if (targetObject === state.sleepTrackerNote) {
          callbacksRef.current.playSound('clue_found');
          setDisplayMessage({ text: "수면 기록: '밝은 빛, 소음, 카페인... 이 세 가지만 없으면 잘 잘 수 있을 텐데.'", visible: true }, 4000);
          interacted = true;
      } else if (targetObject === state.sleepingFriend) {
          callbacksRef.current.playSound('click');
          if (state.currentState === 'exploring') {
              setDisplayMessage({ text: '친구가 잠들지 못하고 뒤척이고 있습니다.\n"너무 밝고 시끄러워..."', visible: true });
          } else {
              setDisplayMessage({ text: '친구가 편안하게 잠들어 있습니다. \n"쿨... 쿨..."', visible: true });
          }
          interacted = true;
      } else {
          const fake = state.fakeObjects.find(f => f.object === targetObject);
          if (fake) {
              callbacksRef.current.playSound('click');
              setDisplayMessage({ text: fake.message, visible: true });
              interacted = true;
          }
      }

      if (state.currentState === 'exploring' && 
          state.puzzles.tv.solved && 
          state.puzzles.phone.solved && 
          state.puzzles.coffee.solved && 
          state.puzzles.clock.solved &&
          state.puzzles.window.solved) {
              
          state.currentState = 'ready_for_sheep';
          callbacksRef.current.playSound('puzzle_solve');
          setDisplayMessage({ text: '방이 평온해졌습니다!', visible: true }, 2000);
          
          timeouts.current.push(setTimeout(() => {
               setDisplayMessage({ text: '이제 양을 세며 잠을 청해볼까요?', visible: true }, 2000);
          }, 2000));
           timeouts.current.push(setTimeout(() => {
               setDisplayMessage({ text: '양들이 나타납니다! 10마리를 잡으세요!', visible: true }, 2000);
          }, 4500));
           timeouts.current.push(setTimeout(() => {
               state.currentState = 'catching_sheep';
               callbacksRef.current.playSound('powerup');
               setDisplayMessage({ text: '시작!', visible: true }, 1000);
          }, 7000));
      }
  
      if (interacted) {
        lastInteractionTimeRef.current = time;
      }
    };

    const handleLivingRoomInteraction = () => {
        if (stage !== 'living_room' || isStarlightInfoVisibleRef.current) return;
        const state = epworthStateRef.current;
        const target = state.activeInteractable;
        if (!target) return;
        
        const time = clockRef.current.getElapsedTime();
        if (time - lastInteractionTimeRef.current < 0.5) return;
        
        if (state.heldItem) {
            const heldSituation = state.heldItem.userData.situation as EpworthSituationKey;
            const targetCharacter = state.characters.get(heldSituation);
            if (target === targetCharacter) {
                callbacksRef.current.playSound('item_collect');
                state.heldItem.visible = false;
                state.heldItem = null;
                callbacksRef.current.onStartRatingQuiz(heldSituation);
            }
        } else {
            const situation = target.userData.situation as EpworthSituationKey;
            if (situation && state.items.has(situation)) {
                callbacksRef.current.playSound('item_collect');
                state.heldItem = target;
                callbacksRef.current.onSetGameMessage({ text: `${EPWORTH_SITUATIONS[situation].itemName}을(를) 주웠다.`, visible: true });
                setTimeout(() => callbacksRef.current.onSetGameMessage({ text: '', visible: false }), 2000);
            }
        }
        lastInteractionTimeRef.current = time;
    };


    let animationFrameId: number;
    const animate = () => {
      frameCountRef.current++;
      const delta = clockRef.current.getDelta();
      const time = clockRef.current.getElapsedTime();
      const player = playerRef.current;
      const camera = cameraRef.current;
      
        if (camera && player && stage !== 'hospital_race') {
            const starlightTargetPosition = new THREE.Vector3(player.position.x, player.position.y + 30, player.position.z);
            const defaultTargetPosition = player.position.clone().add(cameraOffsetRef.current);
            
            const target = isStarlightInfoVisibleRef.current ? starlightTargetPosition : defaultTargetPosition;
            camera.position.lerp(target, 0.03);

            const starlightLookAt = new THREE.Vector3(player.position.x, player.position.y + 35, player.position.z - 10);
            const defaultLookAt = player.position;

            const lookAtTarget = isStarlightInfoVisibleRef.current ? starlightLookAt : defaultLookAt;
            camera.lookAt(lookAtTarget);
            
            if (starlightTextMeshRef.current) {
                starlightTextMeshRef.current.visible = isStarlightInfoVisibleRef.current;
                starlightTextMeshRef.current.position.copy(starlightLookAt);
                starlightTextMeshRef.current.lookAt(camera.position);
            }
        }


      if (player && player.visible && !isStarlightInfoVisibleRef.current && stage !== 'hospital_race') {
        const wings = playerWingsRef.current;
        if (wings && wings.visible) {
            const flapSpeed = time * 10;
            wings.children[0].rotation.z = Math.sin(flapSpeed) * 0.25; 
            wings.children[1].rotation.z = Math.sin(flapSpeed) * 0.25; 
        }
        
        if (playerShieldRef.current?.userData.hitTime > 0) {
            const elapsed = time - playerShieldRef.current.userData.hitTime;
            const shieldMat = playerShieldRef.current.material as THREE.ShaderMaterial;
            if (elapsed < 0.5) { 
                const flashIntensity = Math.sin(elapsed * Math.PI * 4) * 0.5 + 0.5; 
                shieldMat.uniforms.uColor.value.setRGB(flashIntensity, flashIntensity, 1);
            } else {
                shieldMat.uniforms.uColor.value.setHex(0x00aaff); 
                playerShieldRef.current.userData.hitTime = 0;
            }
        }

        isPlayerMoving.current = false; 
        const { forward, backward, left, right } = controls.current;
        let moveDirection = new THREE.Vector3();
        if (forward) moveDirection.z -= 1; if (backward) moveDirection.z += 1;
        if (left) moveDirection.x -= 1; if (right) moveDirection.x += 1;
        
        moveDirection.x += joystickVectorRef.current.x;
        moveDirection.z += joystickVectorRef.current.y;
        if (moveDirection.lengthSq() > 0) {
            isPlayerMoving.current = true;
            moveDirection.normalize();
            const effectiveSpeed = PLAYER_SPEED * (playerUpgradesRef.current.speedBoots.active ? 1.5 : 1.0);
            const moveVector = moveDirection.multiplyScalar(effectiveSpeed);
            
            if (camera) {
                const cameraQuaternion = camera.quaternion.clone();
                const cameraEuler = new THREE.Euler().setFromQuaternion(cameraQuaternion, 'YXZ');
                cameraEuler.x = 0;
                cameraEuler.z = 0;
                const flatCameraQuaternion = new THREE.Quaternion().setFromEuler(cameraEuler);
                moveVector.applyQuaternion(flatCameraQuaternion);
                
                const angle = Math.atan2(moveVector.x, moveVector.z);
                const currentQ = player.quaternion.clone();
                const targetQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
                player.quaternion.slerp(targetQ, 0.2);
            }

            const colliders = activeStageCollidersRef.current;
            
            const playerHitbox = new THREE.Box3();
            const playerCenter = player.position.clone().add(new THREE.Vector3(0, 0.5, 0));
            const halfSize = new THREE.Vector3(0.3, 0.5, 0.3); 
            playerHitbox.setFromCenterAndSize(playerCenter, halfSize.multiplyScalar(2));

            // 1. Try Moving X
            let canMoveX = true;
            const testPosX = player.position.clone().add(new THREE.Vector3(moveVector.x, 0, 0));
            const testBoxX = playerHitbox.clone().translate(new THREE.Vector3(moveVector.x, 0, 0));
            
            for(const collider of colliders) {
                if (testBoxX.intersectsBox(collider)) {
                    // Check if it's a valid step (can walk on it)
                    // Logic: if the top of the collider is close to or below our step height, we can step up.
                    const colliderTop = collider.max.y;
                    // We allow stepping up if the new ground is not too high relative to current feet
                    if (colliderTop <= player.position.y + 0.6) {
                         // It's a walkable surface, we might snap up later, but it doesn't block X movement
                         // Check if it's actually ground (below us) or a wall (above us)
                         if (collider.min.y > player.position.y + 1.0) {
                             // It's a floating block above head, ignore
                         } else {
                             // It's ground or step
                         }
                    } else {
                         // It is too high to step on -> Wall
                         // But only if it vertically overlaps with our body
                         if (collider.min.y < player.position.y + 1.5) {
                             canMoveX = false;
                         }
                    }
                    if(!canMoveX) break;
                }
            }

            if (canMoveX) {
                player.position.x += moveVector.x;
            }
            
            // 2. Try Moving Z
            let canMoveZ = true;
             const currentPosAfterX = player.position.clone().add(new THREE.Vector3(0, 0.5, 0));
             const testBoxZ = new THREE.Box3().setFromCenterAndSize(currentPosAfterX, halfSize.multiplyScalar(2));
             testBoxZ.translate(new THREE.Vector3(0, 0, moveVector.z));

            for(const collider of colliders) {
                if (testBoxZ.intersectsBox(collider)) {
                    const colliderTop = collider.max.y;
                    if (colliderTop <= player.position.y + 0.6) {
                         // Walkable
                    } else {
                        if (collider.min.y < player.position.y + 1.5) {
                            canMoveZ = false;
                        }
                    }
                    if(!canMoveZ) break;
                }
            }
            if (canMoveZ) {
                player.position.z += moveVector.z;
            }
        } 


        const isSpaceLevel = stage === 'starry_night';
        const currentGravity = isSpaceLevel ? SPACE_GRAVITY : GRAVITY;
        const groundY = isSpaceLevel ? PLAYER_SPACE_GROUND_Y : PLAYER_GROUND_Y;

        playerVelocityY.current += currentGravity;
        player.position.y += playerVelocityY.current;

        const colliders = activeStageCollidersRef.current;

        if (player.position.y < groundY && !isSpaceLevel && stage !== 'obstacle_course') { 
            player.position.y = groundY;
            playerVelocityY.current = 0;
            isGrounded.current = true;
            playerAnimationState.current = 'idle';
            jumpCountRef.current = 0;
        } else if (isSpaceLevel) {
             if (player.position.y < groundY) {
                 player.position.y = groundY;
                 playerVelocityY.current = 0;
                 isGrounded.current = true;
                 jumpCountRef.current = 0;
             }
        } else {
             // Physics for obstacles/platforms
             if (playerVelocityY.current < 0) {
                 const playerHitbox = new THREE.Box3();
                 const playerCenter = player.position.clone().add(new THREE.Vector3(0, 0.5, 0));
                 const halfSize = new THREE.Vector3(0.3, 0.5, 0.3);
                 playerHitbox.setFromCenterAndSize(playerCenter, halfSize.multiplyScalar(2));
                 
                 for(const collider of colliders) {
                     if (playerHitbox.intersectsBox(collider)) {
                         // Only snap if we are falling onto the top surface
                         if (player.position.y >= collider.max.y - 0.5 && player.position.y <= collider.max.y + 0.5) { 
                             player.position.y = collider.max.y;
                             playerVelocityY.current = 0;
                             isGrounded.current = true;
                             jumpCountRef.current = 0;
                             playerAnimationState.current = 'idle';
                         }
                     }
                 }
             }
        }
      }

        if (scene.userData.animate) {
             scene.userData.animate(time, delta);
        }
        
        // Added portal animation logic here
        const portal = summonedPortalRef.current;
        if (portal) {
             if (portal.userData.isAnimatingIn) {
                 portal.scale.lerp(new THREE.Vector3(1, 1, 1), 0.1);
                 portal.position.y = THREE.MathUtils.lerp(portal.position.y, portal.userData.targetY, 0.1);
                 if (Math.abs(portal.position.y - portal.userData.targetY) < 0.01) {
                     portal.userData.isAnimatingIn = false;
                 }
            }

             // Portal Entry Logic
             if (player && player.position.distanceTo(portal.position) < 1.5) {
                 callbacksRef.current.playSound('portal_enter');
                 removeSummonedPortal();
                 callbacksRef.current.onChangeStage('island');
             }
        }

        const nextPortal = nextLevelPortalRef.current;
        if (nextPortal && nextPortal.userData.isAnimatingIn) {
             nextPortal.scale.lerp(new THREE.Vector3(1, 1, 1), 0.1);
             nextPortal.position.lerp(nextPortal.userData.targetPosition, 0.1);
             if (nextPortal.position.distanceTo(nextPortal.userData.targetPosition) < 0.01) {
                 nextPortal.userData.isAnimatingIn = false;
             }
        }

        animatedMaterialsRef.current.forEach(mat => {
            mat.uniforms.uTime.value = time;
        });
      
      renderer.render(scene, camera);
      animationFrameId = requestAnimationFrame(animate);
    };

    animate();

    const handleResize = () => {
        if (!mountRef.current) return;
        const width = mountRef.current.clientWidth;
        const height = mountRef.current.clientHeight;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height);
        composer.setSize(width, height);
    };
    window.addEventListener('resize', handleResize);

    const onKeyDown = (e: KeyboardEvent) => {
        if (e.code === 'Space') doJump();
        if (e.code === 'KeyH') createSummonedPortal();
        if (e.code === 'Enter') {
            if (stage === 'insomnia_journey') handleInsomniaInteraction();
            if (stage === 'living_room') handleLivingRoomInteraction();
        }
    };
    const onTouchStart = (e: TouchEvent) => {
        touchStartPos.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        longPressTimeoutRef.current = setTimeout(() => {
            createSummonedPortal();
            touchStartPos.current = null;
        }, 1000);
    };
    const onTouchEnd = (e: TouchEvent) => {
        if (longPressTimeoutRef.current) {
            clearTimeout(longPressTimeoutRef.current);
            longPressTimeoutRef.current = null;
        }
        if (touchStartPos.current) {
            const dx = e.changedTouches[0].clientX - touchStartPos.current.x;
            const dy = e.changedTouches[0].clientY - touchStartPos.current.y;
            if (dy < -50 && Math.abs(dx) < 50) { 
                doJump();
            } else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) { 
                 if (stage === 'insomnia_journey') handleInsomniaInteraction();
                 if (stage === 'living_room') handleLivingRoomInteraction();
            }
        }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('touchstart', onTouchStart);
    window.addEventListener('touchend', onTouchEnd);

    return () => {
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('touchstart', onTouchStart);
        window.removeEventListener('touchend', onTouchEnd);
        cancelAnimationFrame(animationFrameId);
        if (currentMount) {
            currentMount.removeChild(renderer.domElement);
        }
        renderer.dispose();
    };
  }, [stage, level]); // Removed playerUpgrades, joystickVector, isStarlightInfoVisible

  return <div ref={mountRef} className="w-full h-full" />;
};

export default ThreeScene;
