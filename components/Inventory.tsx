
import React, { useState } from 'react';
import { PlayerUpgrades } from '../types';
import { UPGRADE_DETAILS } from '../constants';

interface InventoryProps {
  playerUpgrades: PlayerUpgrades;
  onToggleUpgrade: (upgradeKey: keyof PlayerUpgrades) => void;
  playUiSound: (name: string) => void;
}

const BackpackIcon: React.FC = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 20V10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"></path>
    <path d="M9 4V2a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"></path>
  </svg>
);

const Inventory: React.FC<InventoryProps> = ({ playerUpgrades, onToggleUpgrade, playUiSound }) => {
  const [isOpen, setIsOpen] = useState(false);

  const unlockedItems = (Object.keys(playerUpgrades) as Array<keyof PlayerUpgrades>)
    .filter(key => playerUpgrades[key].unlocked);
    
  const hasUnlockedItems = unlockedItems.length > 0;
  
  const handleToggleOpen = () => {
    playUiSound('click');
    setIsOpen(!isOpen);
  };

  return (
    <>
      <button
        onClick={handleToggleOpen}
        className="fixed bottom-8 left-8 z-20 w-12 h-12 flex items-center justify-center text-white/80 drop-shadow-[0_0_5px_rgba(255,255,255,0.6)] hover:text-white hover:drop-shadow-[0_0_10px_rgba(255,255,255,1)] transition-all duration-300"
        aria-label={isOpen ? "가방 닫기" : "가방 열기"}
      >
        <BackpackIcon />
        {hasUnlockedItems && !isOpen && <span className="absolute top-1 right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-gray-900 animate-pulse"></span>}
      </button>

      <div className={`fixed bottom-24 left-8 z-20 w-80 bg-black/20 backdrop-blur-lg rounded-2xl shadow-lg border border-white/20 transition-all duration-300 ease-in-out origin-bottom-left ${isOpen ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-4 scale-95 pointer-events-none'}`}>
        <div className="p-4 border-b border-white/10">
          <h3 className="font-bold text-lg text-white/90">보유 아이템</h3>
        </div>
        <div className="p-2 space-y-1 max-h-80 overflow-y-auto">
          {hasUnlockedItems ? (
            unlockedItems.map((key) => {
              const upgrade = playerUpgrades[key];
              const details = UPGRADE_DETAILS[key];
              return (
                <div key={key} className="flex items-center justify-between p-2 rounded-lg hover:bg-white/5 transition-colors">
                  <div className="flex items-center space-x-3">
                    <div className="bg-white/10 p-2 rounded-lg">
                      <span className="text-2xl" aria-hidden="true">{details.icon}</span>
                    </div>
                    <div>
                      <p className="font-semibold text-white/90">{details.name}</p>
                      <p className="text-xs text-white/60">{details.description}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => onToggleUpgrade(key)}
                    className={`relative inline-flex items-center h-6 rounded-full w-11 transition-colors focus:outline-none focus:ring-2 focus:ring-orange-400 focus:ring-offset-2 focus:ring-offset-gray-800 ${upgrade.active ? 'bg-orange-500' : 'bg-white/10'}`}
                    role="switch"
                    aria-checked={upgrade.active}
                    aria-label={`${details.name} ${upgrade.active ? '비활성화' : '활성화'}`}
                  >
                    <span className={`inline-block w-4 h-4 transform bg-white rounded-full transition-transform shadow ${upgrade.active ? 'translate-x-6' : 'translate-x-1'}`} />
                  </button>
                </div>
              );
            })
          ) : (
            <p className="text-white/60 text-center py-4">아직 획득한 아이템이 없습니다.</p>
          )}
        </div>
      </div>
    </>
  );
};

export default Inventory;
