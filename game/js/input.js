// Emberwood — input: keyboard state plus mouse clicks on the canvas.
// Keys are tracked as a held set; single presses are delivered as edge events.
export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, clicked: false };

  function keyName(event) {
    const k = event.key.toLowerCase();
    if (k === ' ') return 'space';
    return k;
  }

  window.addEventListener('keydown', (event) => {
    const k = keyName(event);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) event.preventDefault();
    if (!held.has(k)) pressed.add(k);
    held.add(k);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(keyName(event));
  });
  window.addEventListener('blur', () => {
    held.clear();
  });

  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
    mouse.clicked = true;
  });

  return {
    held,
    pressed,
    mouse,
    isDown(...keys) {
      return keys.some((k) => held.has(k));
    },
    wasPressed(key) {
      return pressed.has(key);
    },
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}
