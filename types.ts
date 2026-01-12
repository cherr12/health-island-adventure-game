
export type Stage = 'island' | 'crystal_cave' | 'nutrition_field' | 'obstacle_course' | 'starry_night' | 'secret_room' | 'insomnia_journey' | 'living_room' | 'hospital_race';

export interface SpeechBubbleState {
  text: string;
  objectId: string | null;
  position: { x: number; y: number; };
  visible: boolean;
}

export interface GameMessageState {
  text: string;
  visible: boolean;
}

export interface InteractionPromptState {
  text: string;
  position: { x: number; y: number; };
  visible: boolean;
}

export interface PlayerUpgrades {
  unlimitedSpaceJumps: { unlocked: boolean; active: boolean; };
  speedBoots: { unlocked: boolean; active: boolean; };
  shieldOfResilience: { unlocked: boolean; active: boolean; };
  amuletOfClarity: { unlocked: boolean; active: boolean; };
  chronoWatch: { unlocked: boolean; active: boolean; };
  starlightLantern: { unlocked: boolean; active: boolean; };
}

export interface Question {
  question: string;
  options: string[];
  correctAnswer: number;
}

export interface QuizState {
  visible: boolean;
  questions: Question[];
  onComplete: (success: boolean) => void;
}

export type EpworthSituationKey = 'reading' | 'tv' | 'public' | 'lyingDown' | 'talking' | 'afterLunch' | 'traffic';

export interface RatingQuizState {
    visible: boolean;
    situation: EpworthSituationKey | null;
    onComplete: (score: number) => void;
}

export interface AcquisitionPromptState {
  visible: boolean;
  upgradeKey: keyof PlayerUpgrades | null;
  itemName: string;
  itemDescription: string;
}