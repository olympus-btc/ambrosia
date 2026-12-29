import { useRef, useState } from "react";

import { useTranslations } from "next-intl";

const DELETE_THRESHOLD = 100;
const REMOVAL_ANIMATION_DURATION_MS = 200;

export function SwipeableCartItem({ onRemove, isTouchDevice, children }) {
  const translateCart = useTranslations("cart");
  const [dragX, setDragX] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const touchStartX = useRef(0);

  if (!isTouchDevice) {
    return children;
  }

  const handleTouchStart = (event) => {
    setIsAnimating(false);
    touchStartX.current = event.touches[0].clientX;
  };

  const handleTouchMove = (event) => {
    const deltaX = event.touches[0].clientX - touchStartX.current;
    if (deltaX < 0) {
      setDragX(Math.max(deltaX, -DELETE_THRESHOLD * 1.5));
    }
  };

  const handleTouchEnd = () => {
    setIsAnimating(true);
    if (dragX < -DELETE_THRESHOLD) {
      setDragX(-window.innerWidth);
      setTimeout(() => onRemove(), REMOVAL_ANIMATION_DURATION_MS);
    } else {
      setDragX(0);
    }
  };

  const deleteBackgroundOpacity = Math.min(1, Math.abs(dragX) / DELETE_THRESHOLD);

  return (
    <div className="relative overflow-hidden rounded-lg">
      <div
        className="absolute inset-0 bg-red-500 flex items-center justify-end px-5 rounded-lg"
        style={{ opacity: deleteBackgroundOpacity }}
      >
        <span className="text-white font-semibold text-sm">{translateCart("summary.swipeDelete")}</span>
      </div>
      <div
        style={{
          transform: `translateX(${dragX}px)`,
          transition: isAnimating ? `transform ${REMOVAL_ANIMATION_DURATION_MS / 1000}s ease-out` : "none",
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {children}
      </div>
    </div>
  );
}
