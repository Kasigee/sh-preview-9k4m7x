// Large models can take minutes on a slow connection. Reset the stall timer
// on each chunk and retry a transient failure once. A permanent error such
// as a missing file must reach the UI, and must never trigger a retry loop.
export async function modelBytes(url, { progress, idleMs = 15000 } = {}) {
  for (const retry of [false, true]) {
    const controller = new AbortController();
    let timer;
    const heartbeat = () => {
      clearTimeout(timer);
      timer = setTimeout(() => controller.abort(), idleMs);
    };
    heartbeat();
    try {
      const response = await fetch(url, { signal:controller.signal, cache:retry ? 'reload' : 'default' });
      if (!response.ok) {
        await response.body?.cancel();
        if (!retry && (response.status === 408 || response.status >= 500)) continue;
        throw new Error(`Model request failed (${response.status}) for ${url}`);
      }
      heartbeat();
      if (!response.body || typeof TransformStream === 'undefined') return await response.arrayBuffer();
      let loaded = 0;
      const total = Number(response.headers.get('Content-Length'));
      const stream = response.body.pipeThrough(new TransformStream({
        transform(chunk, output) {
          heartbeat();
          loaded += chunk.byteLength;
          if (total && progress) progress(Math.min(100, Math.round(loaded * 100 / total)));
          output.enqueue(chunk);
        }
      }));
      return await new Response(stream).arrayBuffer();
    } catch (err) {
      if (retry || (!controller.signal.aborted && !(err instanceof TypeError))) throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

export async function modelJson(url) {
  return JSON.parse(new TextDecoder().decode(await modelBytes(url)));
}

export async function modelScene(loader, url, progress) {
  const bytes = await modelBytes(url, {progress});
  const gltf = await loader.parseAsync(bytes, url.slice(0, url.lastIndexOf('/') + 1));
  return gltf.scene;
}
