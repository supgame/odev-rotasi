import { useSyncExternalStore } from 'react'

export function onViewportChange(change: () => void) {
  window.addEventListener('resize', change)
  return () => window.removeEventListener('resize', change)
}

// Büyük aynada ve Köşem'de, dar pencerenin iç boşluklarını ve kaydırma
// çubuğunu da hesaba katarak portreyi doğrudan sığacağı boyutta çiz.
function availableSize() {
  return window.innerWidth < 320 ? 202 : 260
}

export function useLargePortraitSize() {
  return useSyncExternalStore(onViewportChange, availableSize, () => 260)
}
