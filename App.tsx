
import React, { useState, useCallback, useMemo } from 'react';
import ThreeScene from './components/ThreeScene';
import GithubIcon from './components/GithubIcon';
import Joystick from './components/Joystick';
import SpeechBubble from './components/SpeechBubble';
import GameMessage from './components/GameMessage';
import Inventory from './components/Inventory';
import AcquisitionPrompt from './components/AcquisitionPrompt';
import { useSoundEffects } from './hooks/useSoundEffects';
import { Stage, SpeechBubbleState, GameMessageState, PlayerUpgrades, Question, QuizState, AcquisitionPromptState, InteractionPromptState, RatingQuizState, EpworthSituationKey } from './types';
import { UPGRADE_DETAILS, EPWORTH_SITUATIONS } from './constants';
import Quiz from './components/Quiz';
import RatingQuiz from './components/RatingQuiz';
import { InfoIcon, CloseIcon } from './components/Icons';
import SpeedControl from './components/SpeedControl';

// New component for contextual interaction prompts
const InteractionPrompt: React.FC<InteractionPromptState> = ({ text, position, visible }) => {
  return (
    <div
      className={`fixed top-0 left-0 text-white font-mono text-base transition-opacity duration-200 pointer-events-none`}
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        opacity: visible ? 1 : 0,
        transform: 'translate(-50%, -150%)', // Position above the object's top center
        textShadow: '1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 2px 2px 3px rgba(0,0,0,0.7)',
      }}
      aria-hidden={!visible}
    >
      {text}
    </div>
  );
};


const App: React.FC = () => {
  const [isStarlightInfoVisible, setIsStarlightInfoVisible] = useState(true);
  const [joystickVector, setJoystickVector] = useState({ x: 0, y: 0 });
  const [stage, setStage] = useState<Stage>('island');
  const [level, setLevel] = useState(1);
  const [speechBubble, setSpeechBubble] = useState<SpeechBubbleState>({
    text: '',
    objectId: null,
    position: { x: 0, y: 0 },
    visible: false,
  });
  const [gameMessage, setGameMessage] = useState<GameMessageState>({ text: '', visible: false });
  const [interactionPrompt, setInteractionPrompt] = useState<InteractionPromptState>({ text: '', position: {x: 0, y: 0}, visible: false });
  const [playerUpgrades, setPlayerUpgrades] = useState<PlayerUpgrades>({ 
    unlimitedSpaceJumps: { unlocked: false, active: false },
    speedBoots: { unlocked: false, active: false },
    shieldOfResilience: { unlocked: false, active: false },
    amuletOfClarity: { unlocked: false, active: false },
    chronoWatch: { unlocked: false, active: false },
    starlightLantern: { unlocked: false, active: false },
  });
  const [quiz, setQuiz] = useState<QuizState>({
    visible: false,
    questions: [],
    onComplete: () => {},
  });
  const [acquisitionPrompt, setAcquisitionPrompt] = useState<AcquisitionPromptState>({
    visible: false,
    upgradeKey: null,
    itemName: '',
    itemDescription: '',
  });

  // State for Epworth Sleepiness Scale minigame
  const [ratingQuiz, setRatingQuiz] = useState<RatingQuizState>({
    visible: false,
    situation: null,
    onComplete: () => {},
  });
  const [epworthScore, setEpworthScore] = useState(0);
  const [completedEpworth, setCompletedEpworth] = useState<Set<EpworthSituationKey>>(new Set());


  const uiSoundMap = useMemo(() => {
    const baseUrl = 'https://storage.googleapis.com/gemini-codelab-assets/pixel-adventure/sfx/';
    return {
      click: `${baseUrl}select.wav`,
      equip: `${baseUrl}checkpoint.wav`,
      store: `${baseUrl}select.wav`,
      toggle: `${baseUrl}select.wav`,
      success: `${baseUrl}checkpoint.wav`,
      failure: `${baseUrl}hit.wav`,
      siren: `${baseUrl}hit.wav`, // Fallback siren sound
    };
  }, []);
  const { playSound: playUiSound } = useSoundEffects(uiSoundMap);

  const handleJoystickMove = useCallback((vector: { x: number; y: number; }) => {
    setJoystickVector(vector);
  }, []);

  const handleChangeStage = useCallback((newStage: Stage) => {
    setSpeechBubble(prev => ({ ...prev, visible: false, objectId: null }));
    setGameMessage({ text: '', visible: false });
    setInteractionPrompt({ text: '', position: {x: 0, y: 0}, visible: false });
    setLevel(1); // Reset level when changing stages
    
    // Reset Epworth minigame state if leaving living room and not going to hospital race
    if (stage === 'living_room' && newStage !== 'living_room' && newStage !== 'hospital_race') {
      setEpworthScore(0);
      setCompletedEpworth(new Set());
    }
    // Reset if leaving hospital race
    if (stage === 'hospital_race' && newStage !== 'hospital_race') {
       setEpworthScore(0);
       setCompletedEpworth(new Set());
    }

    setStage(newStage);
  }, [stage]);
  
  const handleSetLevel = useCallback((newLevel: number) => {
    setLevel(newLevel);
  }, []);

  const handleShowSpeechBubble = useCallback((text: string, objectId: string | null) => {
    setSpeechBubble(prev => ({
      ...prev,
      text,
      objectId,
      visible: objectId !== null,
    }));
  }, []);

  const handleUpdateSpeechBubblePosition = useCallback((position: { x: number; y: number; }) => {
    setSpeechBubble(prev => ({ ...prev, position }));
  }, []);
  
  const handleSetGameMessage = useCallback((message: GameMessageState) => {
      setGameMessage(message);
  }, []);

  const handleSetInteractionPrompt = useCallback((prompt: InteractionPromptState) => {
    setInteractionPrompt(prompt);
  }, []);
  
  const handleSetPlayerUpgrades = useCallback((upgradeKey: keyof PlayerUpgrades) => {
    const details = UPGRADE_DETAILS[upgradeKey];
    setAcquisitionPrompt({
      visible: true,
      upgradeKey,
      itemName: details.name,
      itemDescription: details.description,
    });
  }, []);

  const handleToggleUpgrade = useCallback((upgradeKey: keyof PlayerUpgrades) => {
    playUiSound('toggle');
    setPlayerUpgrades(prev => {
      const upgrade = prev[upgradeKey];
      if (upgrade.unlocked) {
        return {
          ...prev,
          [upgradeKey]: { ...upgrade, active: !upgrade.active }
        };
      }
      return prev;
    });
  }, [playUiSound]);
  
  const handleStartQuiz = useCallback((questions: Question[], onComplete: (success: boolean) => void) => {
    setQuiz({ visible: true, questions, onComplete });
  }, []);

  const handleQuizComplete = useCallback((success: boolean) => {
    quiz.onComplete(success);
    setQuiz(prev => ({ ...prev, visible: false, questions: [], onComplete: () => {} }));
  }, [quiz]);

  const handleStartRatingQuiz = useCallback((situation: EpworthSituationKey) => {
    setRatingQuiz({
      visible: true,
      situation,
      onComplete: (score: number) => {
        playUiSound('success');
        const newScore = epworthScore + score;
        setEpworthScore(newScore);
        
        const newCompleted = new Set(completedEpworth);
        newCompleted.add(situation);
        setCompletedEpworth(newCompleted);

        setRatingQuiz({ visible: false, situation: null, onComplete: () => {} });

        const totalSituations = Object.keys(EPWORTH_SITUATIONS).length;
        if (newCompleted.size === totalSituations) {
          let resultMessage = `진단 완료! 총점: ${newScore}점\n`;
          if (newScore >= 10) {
             resultMessage += "졸음 위험군입니다! 졸음운전의 위험이 있습니다.\n🚨 응급 상황! 병원으로 긴급 이송합니다! 🚨";
             setGameMessage({ text: resultMessage, visible: true });
             // Special Stage Transition
             setTimeout(() => {
                 handleChangeStage('hospital_race');
             }, 3500);
          } else {
            resultMessage += "정상 범위입니다. 건강한 수면 습관을 잘 유지하고 계십니다!";
            setGameMessage({ text: resultMessage, visible: true });
          }
        } else {
            setGameMessage({ text: `평가 완료! (${newCompleted.size}/${totalSituations})`, visible: true });
            setTimeout(() => setGameMessage({ text: '', visible: false }), 2000);
        }
      }
    });
  }, [epworthScore, completedEpworth, playUiSound, handleChangeStage]);
  
  const handleEquipItem = useCallback(() => {
    if (!acquisitionPrompt.upgradeKey) return;
    playUiSound('equip');
    const upgradeKey = acquisitionPrompt.upgradeKey;

    setPlayerUpgrades(prev => ({
      ...prev,
      [upgradeKey]: { unlocked: true, active: true }
    }));

    setGameMessage({ text: '아이템을 장착했습니다!', visible: true });
    setTimeout(() => setGameMessage({ text: '', visible: false }), 2000);

    setAcquisitionPrompt({ visible: false, upgradeKey: null, itemName: '', itemDescription: '' });
  }, [acquisitionPrompt.upgradeKey, playUiSound]);
  
  const handleStoreItem = useCallback(() => {
    if (!acquisitionPrompt.upgradeKey) return;
    playUiSound('store');
    const upgradeKey = acquisitionPrompt.upgradeKey;

    setPlayerUpgrades(prev => ({
      ...prev,
      [upgradeKey]: { unlocked: true, active: false }
    }));

    setGameMessage({ text: '아이템을 가방에 보관했습니다.', visible: true });
    setTimeout(() => setGameMessage({ text: '', visible: false }), 2000);

    setAcquisitionPrompt({ visible: false, upgradeKey: null, itemName: '', itemDescription: '' });
  }, [acquisitionPrompt.upgradeKey, playUiSound]);

  const speedMultiplier = playerUpgrades.speedBoots.active ? 1.5 : 1.0;

  return (
    <div className="relative w-screen h-screen bg-gray-900 overflow-hidden font-sans text-gray-800">
      <div className="absolute top-0 left-0 w-full h-full z-0">
        <ThreeScene 
          key={`${stage}-${level}`} // Triggers re-mount on stage change, but safe due to internal state handling
          joystickVector={joystickVector}
          stage={stage}
          level={level}
          playerUpgrades={playerUpgrades}
          onChangeStage={handleChangeStage}
          onSetLevel={handleSetLevel}
          onShowSpeechBubble={handleShowSpeechBubble}
          onUpdateSpeechBubblePosition={handleUpdateSpeechBubblePosition}
          activeSpeechBubbleObjectId={speechBubble.objectId}
          onSetGameMessage={handleSetGameMessage}
          onSetInteractionPrompt={handleSetInteractionPrompt}
          onSetPlayerUpgrades={handleSetPlayerUpgrades}
          onStartQuiz={handleStartQuiz}
          onStartRatingQuiz={handleStartRatingQuiz}
          isStarlightInfoVisible={isStarlightInfoVisible}
          completedEpworth={completedEpworth}
        />
      </div>

      {/* UI Overlays */}
      <button
        onClick={(e) => {
          playUiSound('click');
          setIsStarlightInfoVisible(prev => !prev);
          e.currentTarget.blur(); // Remove focus to prevent Space key from triggering again
        }}
        className="absolute top-4 left-4 z-20 w-12 h-12 flex items-center justify-center text-white/80 bg-black/20 backdrop-blur-md rounded-full border border-white/10 hover:text-white hover:bg-black/30 transition-all duration-300"
        aria-label={isStarlightInfoVisible ? "정보 닫고 메인으로 돌아가기" : "정보 보기"}
      >
        {isStarlightInfoVisible ? <CloseIcon /> : <InfoIcon />}
      </button>

      <div className="absolute top-4 right-4 z-20 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
        <a href="https://github.com/google/generative-ai-docs" target="_blank" rel="noopener noreferrer" className="text-gray-400 hover:text-white transition-colors">
          <GithubIcon />
        </a>
      </div>

      <SpeechBubble 
        text={speechBubble.text}
        position={speechBubble.position}
        visible={speechBubble.visible}
      />
      <GameMessage text={gameMessage.text} visible={gameMessage.visible} />
      <InteractionPrompt
        text={interactionPrompt.text}
        position={interactionPrompt.position}
        visible={interactionPrompt.visible}
      />
      <Joystick onMove={handleJoystickMove} />
      
      <Inventory 
        playerUpgrades={playerUpgrades}
        onToggleUpgrade={handleToggleUpgrade}
        playUiSound={playUiSound}
      />

      {playerUpgrades.speedBoots.unlocked && (
        <SpeedControl 
          speedMultiplier={speedMultiplier}
          hasBoots={playerUpgrades.speedBoots.active}
        />
      )}
      
      <AcquisitionPrompt
        visible={acquisitionPrompt.visible}
        itemName={acquisitionPrompt.itemName}
        itemDescription={acquisitionPrompt.itemDescription}
        onEquip={handleEquipItem}
        onStore={handleStoreItem}
      />
      
      {quiz.visible && (
        <Quiz 
          questions={quiz.questions}
          onComplete={handleQuizComplete}
          playUiSound={playUiSound}
        />
      )}
      
      {ratingQuiz.visible && ratingQuiz.situation && (
        <RatingQuiz
          visible={ratingQuiz.visible}
          question={EPWORTH_SITUATIONS[ratingQuiz.situation].question}
          onComplete={ratingQuiz.onComplete}
          playUiSound={playUiSound}
        />
      )}
    </div>
  );
};

export default App;