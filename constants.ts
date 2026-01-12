
import { PlayerUpgrades, EpworthSituationKey } from './types';
import * as THREE from 'three';

export const UPGRADE_DETAILS: Record<keyof PlayerUpgrades, { name: string; description: string; icon: string; }> = {
  unlimitedSpaceJumps: {
    name: "무한 우주 점프",
    description: "우주 공간에서 무한정 점프할 수 있습니다.",
    icon: "🚀"
  },
  speedBoots: {
    name: "신속의 부츠",
    description: "이동 속도가 증가합니다.",
    icon: "👟"
  },
  shieldOfResilience: {
    name: "보호의 방패",
    description: "장애물 충돌을 1회 방어합니다.",
    icon: "🛡️"
  },
  amuletOfClarity: {
    name: "통찰의 아뮬렛",
    description: "기억력 게임 난이도가 쉬워집니다.",
    icon: "💎"
  },
  chronoWatch: {
    name: "시간의 모래시계",
    description: "시간을 느리게 할 수 있습니다. (미구현)",
    icon: "⏳"
  },
  starlightLantern: {
    name: "별빛 랜턴",
    description: "어두운 곳을 밝혀주는 신비한 랜턴입니다.",
    icon: "🏮"
  }
};

type EpworthSituation = {
    question: string;
    item: 'book' | 'remote' | 'tickets' | 'blanket' | 'mug' | 'plate' | 'keys';
    itemName: string;
    itemPosition: THREE.Vector3;
    characterPosition: THREE.Vector3;
    characterRotationY: number;
};

export const EPWORTH_SITUATIONS: Record<EpworthSituationKey, EpworthSituation> = {
    reading: {
        question: "앉아서 책을 읽을 때 얼마나 조시나요?",
        item: 'book',
        itemName: '책',
        itemPosition: new THREE.Vector3(-10, 1.8, -1),
        characterPosition: new THREE.Vector3(2, 0.5, 8),
        characterRotationY: 0,
    },
    tv: {
        question: "텔레비전을 볼 때 얼마나 조시나요?",
        item: 'remote',
        itemName: '리모컨',
        itemPosition: new THREE.Vector3(4, 0.55, 3.5),
        characterPosition: new THREE.Vector3(8, 0.5, 8),
        characterRotationY: -Math.PI / 4,
    },
    public: {
        question: "극장이나 회의처럼 공공장소에서 가만히 앉아 있을 때 얼마나 조시나요?",
        item: 'tickets',
        itemName: '극장 티켓',
        itemPosition: new THREE.Vector3(13, 1.8, 8),
        characterPosition: new THREE.Vector3(13.5, 0.5, -6),
        characterRotationY: Math.PI,
    },
    lyingDown: {
        question: "오후에 편안히 누워서 휴식을 취할 때 얼마나 조시나요?",
        item: 'blanket',
        itemName: '담요',
        itemPosition: new THREE.Vector3(14.5, 1.8, 1),
        characterPosition: new THREE.Vector3(13.5, 0.5, 2),
        characterRotationY: Math.PI / 2,
    },
    talking: {
        question: "앉아서 누군가와 대화할 때 얼마나 조시나요?",
        item: 'mug',
        itemName: '머그컵',
        itemPosition: new THREE.Vector3(0, 0.55, 1),
        characterPosition: new THREE.Vector3(4, 0.5, 0),
        characterRotationY: Math.PI * 0.75,
    },
    afterLunch: {
        question: "점심식사 후 조용히 앉아 있을 때 얼마나 조시나요?",
        item: 'plate',
        itemName: '접시',
        itemPosition: new THREE.Vector3(8, 0.55, 2.5),
        characterPosition: new THREE.Vector3(1, 0.5, 2),
        characterRotationY: -Math.PI / 2,
    },
    traffic: {
        question: "차를 운전하다가 교통체증으로 잠시 멈췄을 때 얼마나 조시나요?",
        item: 'keys',
        itemName: '자동차 키',
        itemPosition: new THREE.Vector3(6, 0.55, -0.5),
        characterPosition: new THREE.Vector3(-10, 0.5, 10),
        characterRotationY: -Math.PI * 0.8,
    },
};
