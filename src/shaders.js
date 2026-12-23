// Compile shaders before they are needed. A program first used in the middle of
// a walk or the Grand Tour otherwise stops the picture while the driver links it.

// One object for each distinct program is enough. Visiting every mesh would
// repeat the same lookup thousands of times.
function representatives(root, materials) {
  const found = new Map();
  root.traverse(obj => {
    if (!obj.isMesh && !obj.isSprite) return;
    const { color, tangent } = obj.geometry.attributes;
    for (const mat of [].concat(obj.material)) {
      if (!mat || (materials && !materials.has(mat))) continue;
      const key = [mat.id, obj.isInstancedMesh, obj.isSkinnedMesh, !!obj.instanceColor,
        obj.receiveShadow, !!color, !!tangent].join('/');
      if (!found.has(key)) found.set(key, obj);
    }
  });
  return [...new Set(found.values())];
}

export function createShaderQueue(renderer, scene, camera) {
  // Changes that need new programs run one at a time. Each is compiled against
  // the state left by the one before it.
  let last = Promise.resolve();
  function enqueue(job) {
    const result = last.then(job);
    last = result.catch(error => console.warn('Shader preparation failed', error));
    return result;
  }

  // Programs link in the background where the browser supports it. Lights and
  // fog always come from the live scene.
  function compile(root = scene, materials = null) {
    const objects = representatives(root, materials);
    renderer.compile({
      traverse: visit => objects.forEach(visit),
      traverseVisible() {}
    }, camera, scene);
  }

  // A stalled driver must not hold the visitor back: the renderer can always
  // finish the remaining programs itself.
  async function ready(limitMs = 20000) {
    const end = performance.now() + limitMs;
    while (!renderer.info.programs.every(program => program.isReady())) {
      if (performance.now() > end) return;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  }

  // Drivers also do work the first time a program draws. Include one object for
  // each program in the next frame, in view or not, so none is left for later.
  const included = new Set();
  function warm(root = scene, materials = null) {
    for (const obj of representatives(root, materials)) {
      if (!obj.frustumCulled) continue;
      obj.frustumCulled = false;
      included.add(obj);
    }
  }
  function warmed() {
    for (const obj of included) obj.frustumCulled = true;
    included.clear();
  }

  return { enqueue, compile, ready, warm, warmed };
}
