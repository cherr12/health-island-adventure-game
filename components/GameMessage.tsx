import React from 'react';

interface GameMessageProps {
  text: string;
  visible: boolean;
}

const GameMessage: React.FC<GameMessageProps> = ({ text, visible }) => {
  return (
    <div
      className={`fixed top-24 left-1/2 -translate-x-1/2 bg-white bg-opacity-80 backdrop-blur-sm text-gray-800 text-xl md:text-2xl font-bold p-4 rounded-lg shadow-md transition-all duration-500 z-30 pointer-events-none whitespace-pre-wrap ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'
      }`}
    >
      {text}
    </div>
  );
};

export default GameMessage;