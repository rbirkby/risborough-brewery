// Runtime quality profile — desktop cinematic vs mobile-safe defaults.

export function detectQuality() {
  const coarse = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  const narrow = typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches;
  const touch = typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0;
  const mobileUA = typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile|IEMobile|Opera Mini/i.test(navigator.userAgent || '');
  const isMobile = Boolean(mobileUA || coarse || (touch && narrow));

  const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;

  return {
    isMobile,
    pixelRatio: isMobile ? Math.min(dpr, 1.25) : Math.min(dpr, 2),
    antialias: !isMobile,
    shadows: true,
    shadowMapSize: isMobile ? 512 : 2048,
    softShadows: !isMobile,
    bloom: !isMobile
  };
}
