
import React from 'react';

interface SpeedControlProps {
  speedMultiplier: number;
  hasBoots: boolean;
}

const SpeedControl: React.FC<SpeedControlProps> = ({ speedMultiplier, hasBoots }) => {
  return (
    <div className="fixed bottom-8 left-24 z-20 flex items-center space-x-2 bg-black/20 backdrop-blur-lg rounded-full shadow-lg border border-white/20 px-4 py-2 text-white">
      <span className="text-xl" role="img" aria-label="Speed icon">{hasBoots ? '👟' : '🏃'}</span>
      <span className="font-mono font-bold text-lg">
        {speedMultiplier.toFixed(1)}x
      </span>
    </div>
  );
};

export default SpeedControl;
