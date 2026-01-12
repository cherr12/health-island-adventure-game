import React, { useState, useRef, useCallback, useEffect } from 'react';

interface JoystickProps {
  onMove: (vector: { x: number, y: number }) => void;
}

const Joystick: React.FC<JoystickProps> = ({ onMove }) => {
  const baseRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [stickPosition, setStickPosition] = useState({ x: 0, y: 0 });

  const handleMove = useCallback((clientX: number, clientY: number) => {
    if (!baseRef.current) return;

    const baseRect = baseRef.current.getBoundingClientRect();
    const baseCenterX = baseRect.left + baseRect.width / 2;
    const baseCenterY = baseRect.top + baseRect.height / 2;

    let dx = clientX - baseCenterX;
    let dy = clientY - baseCenterY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    const maxDistance = (baseRect.width / 2) * 0.75; // Allow stick to move a bit inside the base

    if (distance > maxDistance) {
      dx = (dx / distance) * maxDistance;
      dy = (dy / distance) * maxDistance;
    }

    setStickPosition({ x: dx, y: dy });
    onMove({ x: dx / maxDistance, y: dy / maxDistance });

  }, [onMove]);

  const handleStart = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    setIsDragging(true);
    const touch = 'touches' in e ? e.touches[0] : e;
    handleMove(touch.clientX, touch.clientY);
  }, [handleMove]);

  const handleDrag = useCallback((e: MouseEvent | TouchEvent) => {
    if (!isDragging) return;
    e.preventDefault();
    const touch = 'touches' in e ? e.touches[0] : e;
    handleMove(touch.clientX, touch.clientY);
  }, [isDragging, handleMove]);

  const handleEnd = useCallback(() => {
    if (!isDragging) return;
    setIsDragging(false);
    setStickPosition({ x: 0, y: 0 });
    onMove({ x: 0, y: 0 });
  }, [isDragging, onMove]);

  useEffect(() => {
    // Add passive: false to prevent scrolling on touch devices
    const options = { passive: false };
    window.addEventListener('mousemove', handleDrag, options);
    window.addEventListener('touchmove', handleDrag, options);
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchend', handleEnd);

    return () => {
      window.removeEventListener('mousemove', handleDrag);
      window.removeEventListener('touchmove', handleDrag);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchend', handleEnd);
    };
  }, [handleDrag, handleEnd]);

  return (
    <div 
      className="fixed bottom-8 right-8 w-32 h-32 bg-white bg-opacity-50 shadow-md rounded-full flex items-center justify-center select-none z-20 touch-none"
      ref={baseRef}
      onMouseDown={handleStart}
      onTouchStart={handleStart}
    >
      <div 
        className="w-16 h-16 bg-orange-400 bg-opacity-90 rounded-full border-2 border-orange-200 pointer-events-none"
        style={{
          transform: `translate(${stickPosition.x}px, ${stickPosition.y}px)`
        }}
      />
    </div>
  );
};

export default Joystick;