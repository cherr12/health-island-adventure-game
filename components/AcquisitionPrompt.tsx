import React from 'react';

interface AcquisitionPromptProps {
  visible: boolean;
  itemName: string;
  itemDescription: string;
  onEquip: () => void;
  onStore: () => void;
}

const AcquisitionPrompt: React.FC<AcquisitionPromptProps> = ({ visible, itemName, itemDescription, onEquip, onStore }) => {
  if (!visible) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl text-gray-700 p-6 md:p-8 max-w-md w-full text-center">
        <h2 className="text-2xl md:text-3xl font-bold mb-2 text-orange-500">✨ 아이템 획득! ✨</h2>
        <p className="text-xl font-semibold text-gray-800 mb-4">{itemName}</p>
        <p className="text-gray-600 mb-6">{itemDescription}</p>
        <p className="text-gray-600 mb-8 text-lg font-semibold">지금 장착하시겠습니까?</p>
        
        <div className="flex flex-col md:flex-row gap-4 justify-center">
          <button
            onClick={onEquip}
            className="bg-orange-500 hover:bg-orange-600 text-white font-bold py-3 px-6 rounded-xl transition-colors duration-200 text-lg flex-1"
          >
            장착하기
          </button>
          <button
            onClick={onStore}
            className="bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold py-3 px-6 rounded-xl transition-colors duration-200 text-lg flex-1"
          >
            가방에 보관
          </button>
        </div>
      </div>
    </div>
  );
};

export default AcquisitionPrompt;