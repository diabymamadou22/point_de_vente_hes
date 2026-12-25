export function jouerBipScan(type: 'succes' | 'erreur' = 'succes'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type === 'succes' ? 'sine' : 'triangle';
    osc.frequency.value = type === 'succes' ? 920 : 280;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      ctx.currentTime + (type === 'succes' ? 0.09 : 0.18)
    );
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (type === 'succes' ? 0.1 : 0.2));
    osc.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Audio bloqué par le navigateur : ignoré silencieusement
  }
}
