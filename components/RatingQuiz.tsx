
import React, { useState } from 'react';

interface RatingQuizProps {
  visible: boolean;
  question: string;
  onComplete: (score: number) => void;
  playUiSound: (name: string) => void;
}

const RatingQuiz: React.FC<RatingQuizProps> = ({ visible, question, onComplete, playUiSound }) => {
  const [isAnswered, setIsAnswered] = useState(false);

  const handleSelect = (score: number) => {
    if (isAnswered) return;
    setIsAnswered(true);
    playUiSound('click');
    setTimeout(() => {
      onComplete(score);
    }, 500); // Short delay for visual feedback
  };
  
  if (!visible) return null;

  const options = [
    { text: "전혀 졸지 않는다", score: 0 },
    { text: "가끔 졸음에 빠진다", score: 1 },
    { text: "종종 졸음에 빠진다", score: 2 },
    { text: "자주 졸음에 빠진다", score: 3 },
  ];

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" aria-modal="true" role="dialog">
      <div className="bg-white rounded-2xl shadow-xl text-gray-700 p-6 md:p-8 max-w-2xl w-full">
        <h2 className="text-2xl md:text-3xl font-bold mb-2 text-orange-500">나의 상태는?</h2>
        <p className="text-gray-500 mb-6">아래 상황에서 당신의 상태와 가장 가까운 것을 선택해주세요.</p>
        
        <div className="bg-orange-50 p-4 rounded-xl mb-6">
          <p className="text-lg md:text-xl font-semibold" aria-live="polite">
            {question}
          </p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {options.map(({ text, score }) => (
            <button
              key={score}
              onClick={() => handleSelect(score)}
              disabled={isAnswered}
              className="bg-orange-100 hover:bg-orange-200 disabled:bg-gray-100 disabled:opacity-50 text-gray-700 font-semibold py-3 px-4 rounded-xl transition-colors duration-200 text-left"
            >
              <span className="font-bold">{score}점:</span> {text}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default RatingQuiz;
