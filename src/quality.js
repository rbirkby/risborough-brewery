// Input layout follows the device, even if the user chooses a different GPU budget.
export const profiles = {
  mobile:       { colorSize: 512,  detailSize: 512,  shadowMapSize: 1024, maxPixels:  950000, dpr: 1.25, effects: 0 },
  standard:     { colorSize: 1024, detailSize: 512,  shadowMapSize: 2048, maxPixels: 1600000, dpr: 1.5,  effects: 0 },
  photographic: { colorSize: 2048, detailSize: 1024, shadowMapSize: 4096, maxPixels: 2304000, dpr: 1.75, effects: 0.5 },
  cinematic:    { colorSize: 2048, detailSize: 1024, shadowMapSize: 4096, maxPixels: 5300000, dpr: 2,    effects: 1 }
};

export function detectQuality(requested) {
  const touch = navigator.maxTouchPoints > 0;
  const isMobile = matchMedia('(pointer: coarse)').matches ||
    (touch && matchMedia('(max-width: 900px)').matches) ||
    /Android|iPhone|iPad|iPod|Mobile|IEMobile|Opera Mini/i.test(navigator.userAgent);
  const limited = navigator.connection?.saveData || navigator.deviceMemory <= 4;
  const name = Object.hasOwn(profiles, requested) ? requested :
    (isMobile ? 'mobile' : limited ? 'standard' : 'photographic');
  return { name, isMobile, ...profiles[name] };
}

export function pixelRatio(quality, width, height) {
  return Math.min(window.devicePixelRatio || 1, quality.dpr,
    Math.sqrt(quality.maxPixels / Math.max(1, width * height)));
}

// Three's environment prefilter and the photographic passes both render to RGBA16F.
export function supportsHDR(renderer) {
  return renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float');
}
