export const MOBILE_TABS = ['discover', 'trainings', 'leisure', 'chats', 'feed', 'profile'];
export function swipeStep(dx, dy, elapsed) {
  if (elapsed > 650 || Math.abs(dx) < 72 || Math.abs(dx) < Math.abs(dy) * 1.8) return 0;
  return dx < 0 ? 1 : -1;
}
export function createBackStack() {
  const layers = [];
  return {
    add(close, priority = 0) {
      const entry = { close, priority };
      layers.push(entry);
      return () => { const i = layers.indexOf(entry); if (i >= 0) layers.splice(i, 1); };
    },
    hasLayers: () => layers.length > 0,
    closeTop() {
      const top = layers.reduce((best, layer) => !best || layer.priority >= best.priority ? layer : best, null);
      if (!top) return false;
      top.close(); // A busy editor may consume Back without closing.
      return true;
    }
  };
}

// Android reserves the very edge for its system Back gesture. In-app gestures
// use a narrow strip just inside it and never navigate on a left swipe.
export function isStageBackSwipe(startX, width, dx, dy, elapsed, nativeAndroid) {
  const min = nativeAndroid ? 24 : 0;
  return width < 768 && startX >= min && startX <= 64 && swipeStep(dx, dy, elapsed) === -1;
}
