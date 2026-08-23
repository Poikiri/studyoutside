// Generates a simple sun icon as a raw RGBA buffer, so the app doesn't need
// any bundled image assets. `mode: 'template'` produces a black-with-alpha
// image for the macOS menu bar (auto-tints for light/dark mode); `mode:
// 'color'` produces a warm, opaque icon for window/dock/taskbar use.
function buildIconBuffer(size, mode = 'color') {
  const buffer = Buffer.alloc(size * size * 4);
  const center = size / 2;
  const coreRadius = size * 0.22;
  const rayInner = size * 0.28;
  const rayOuter = size * 0.46;
  const rayHalfWidth = 0.17; // radians

  const rayAngles = [];
  for (let i = 0; i < 8; i++) rayAngles.push((Math.PI * 2 * i) / 8);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - center;
      const dy = y + 0.5 - center;
      const dist = Math.sqrt(dx * dx + dy * dy);
      let covered = dist <= coreRadius;

      if (!covered && dist >= rayInner && dist <= rayOuter) {
        const angle = Math.atan2(dy, dx);
        for (const a of rayAngles) {
          let diff = Math.abs(angle - a);
          if (diff > Math.PI) diff = Math.PI * 2 - diff;
          if (diff < rayHalfWidth) {
            covered = true;
            break;
          }
        }
      }

      const idx = (y * size + x) * 4;
      if (mode === 'template') {
        buffer[idx] = 0;
        buffer[idx + 1] = 0;
        buffer[idx + 2] = 0;
        buffer[idx + 3] = covered ? 255 : 0;
      } else {
        buffer[idx] = 250;
        buffer[idx + 1] = 176;
        buffer[idx + 2] = 63;
        buffer[idx + 3] = covered ? 255 : 0;
      }
    }
  }
  return buffer;
}

module.exports = { buildIconBuffer };
