// A missing optional asset, stalled WebAssembly worker or interrupted connection
// should never keep the visitor behind the loading screen indefinitely.
export async function optionalAsset(description, load) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('Timed out'));
    }, 25000);
  });
  try {
    return await Promise.race([load(controller.signal), timeout]);
  } catch (error) {
    console.warn(`${description} unavailable, using fallback`, error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
