
import React from 'react';

interface ActionButtonProps {
  visible: boolean;
  text: string;
  onClick: () => void;
}

const ActionButton: React.FC<ActionButtonProps> = ({ visible, text, onClick }) => {
  return (
    <div
      className={`fixed bottom-28 left-1/2 -translate-x-1/2 z-20 transition-all duration-300 ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
      }`}
    >
      <button
        onClick={onClick}
        className="bg-orange-500 hover:bg-orange-600 text-white font-bold py-4 px-8 rounded-full shadow-lg transform active:scale-95 transition-transform"
        aria-label={text}
      >
        <span className="text-xl">{text}</span>
      </button>
    </div>
  );
};

export default ActionButton;
