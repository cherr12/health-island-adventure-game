
import React, { useState } from 'react';
import { Question } from '../types';

interface QuizProps {
  questions: Question[];
  onComplete: (success: boolean) => void;
  playUiSound: (name: string) => void;
}

const Quiz: React.FC<QuizProps> = ({ questions, onComplete, playUiSound }) => {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState<{ message: string; color: string } | null>(null);
  const [answered, setAnswered] = useState(false);

  const handleAnswer = (selectedIndex: number) => {
    if (answered) return;
    setAnswered(true);

    const isCorrect = selectedIndex === questions[currentQuestionIndex].correctAnswer;
    if (isCorrect) {
      setScore(score + 1);
      setFeedback({ message: '정답입니다!', color: 'text-green-500' });
      playUiSound('success');
    } else {
      setFeedback({ message: '오답입니다!', color: 'text-red-500' });
      playUiSound('failure');
    }

    setTimeout(() => {
      setFeedback(null);
      setAnswered(false);
      if (currentQuestionIndex < questions.length - 1) {
        setCurrentQuestionIndex(currentQuestionIndex + 1);
      } else {
        const finalScore = score + (isCorrect ? 1 : 0);
        const requiredScore = Math.ceil(questions.length * 0.66);
        onComplete(finalScore >= requiredScore);
      }
    }, 1500);
  };

  if (!questions || questions.length === 0) return null;

  const currentQuestion = questions[currentQuestionIndex];
  const requiredScore = Math.ceil(questions.length * 0.66);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" aria-modal="true" role="dialog">
      <div className="bg-white rounded-2xl shadow-xl text-gray-700 p-6 md:p-8 max-w-2xl w-full">
        <h2 className="text-2xl md:text-3xl font-bold mb-2 text-orange-500">건강 퀴즈 챌린지!</h2>
        <p className="text-gray-500 mb-6">{questions.length}개 중 {requiredScore}개 이상 맞춰야 아이템을 얻을 수 있습니다.</p>
        
        <div className="bg-orange-50 p-4 rounded-xl mb-6">
          <p className="text-lg md:text-xl font-semibold" aria-live="polite">
            {currentQuestionIndex + 1}. {currentQuestion.question}
          </p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {currentQuestion.options.map((option, index) => (
            <button
              key={index}
              onClick={() => handleAnswer(index)}
              disabled={answered}
              className="bg-orange-100 hover:bg-orange-200 disabled:bg-gray-100 disabled:opacity-50 text-gray-700 font-semibold py-3 px-4 rounded-xl transition-colors duration-200 text-left"
            >
              {option}
            </button>
          ))}
        </div>
        
        {feedback && (
          <div className={`mt-6 text-xl font-bold text-center ${feedback.color}`} aria-live="assertive">
            {feedback.message}
          </div>
        )}
      </div>
    </div>
  );
};

export default Quiz;
