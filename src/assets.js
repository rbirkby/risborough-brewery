// A missing optional asset, stalled WebAssembly worker or interrupted connection
// should never keep the visitor behind the loading screen indefinitely.
export async function optionalAsset(description, load, idleMs = 25000) {
  const controller = new AbortController();
  let timer, progress;
  const timeout = new Promise((_, reject) => {
    progress = () => {
      if (controller.signal.aborted) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error('Timed out'));
      }, idleMs);
    };
    progress();
  });
  try {
    return await Promise.race([load(controller.signal, progress), timeout]);
  } catch (error) {
    console.warn(`${description} unavailable, using fallback`, error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
