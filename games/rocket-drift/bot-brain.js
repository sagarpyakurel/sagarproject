/* Bot brain: shared decision helpers for the rival AI (loaded before game.js).
   Kept out of the difficulty table on purpose - these are live, per-frame rules. */
window.BOT_BRAIN = {
  // Rivals scale with the player: the faster YOU go, the higher their own ceiling
  // (never below their level base, capped at +35% so they stay beatable).
  speedFactor(playerSpeed, baseSpeed) {
    const f = playerSpeed / Math.max(1, baseSpeed);
    return Math.max(0.9, Math.min(1.35, f));
  },
  // Acceleration-meter fill for a rival (same shape as the player's, a touch faster).
  accelFill(speed, baseSpeed, dt) {
    return (0.02 + 0.24 * Math.min(1, speed / Math.max(1, baseSpeed))) * dt;
  },
};
