import React from 'react';

interface SpeechBubbleProps {
  text: string;
  position: { x: number; y: number; };
  visible: boolean;
}

const SpeechBubble: React.FC<SpeechBubbleProps> = ({ text, position, visible }) => {
  return (
    <>
      <div
        className={`fixed top-0 left-0 bg-white/80 backdrop-blur-sm border border-white/20 rounded-lg shadow-lg text-gray-800 p-3 max-w-xs text-sm transition-all duration-300 pointer-events-none whitespace-pre-wrap ${
          visible ? 'opacity-100 transform -translate-x-1/2 -translate-y-[120%]' : 'opacity-0 transform -translate-x-1/2 -translate-y-[100%]'
        }`}
        style={{
          left: `${position.x}px`,
          top: `${position.y}px`,
        }}
      >
        {text}
        <div className="absolute bottom-0 left-1/2 transform -translate-x-1/2 translate-y-full w-0 h-0 border-l-8 border-l-transparent border-r-8 border-r-transparent border-t-8 border-t-[rgba(255,255,255,0.8)]" style={{filter: 'drop-shadow(0 1px 1px rgb(0 0 0 / 0.1))'}}></div>
      </div>
    </>
  );
};

export default SpeechBubble;