importScripts('nucleo.js');

const VERSION = 'registro-v3';
const ARCHIVOS = ['./', 'estilo.css', 'nucleo.js', 'qr.js', 'recordar.js', 'app.js', 'letra/Anton-Regular.ttf', 'manifest.webmanifest', 'iconos/lapiz-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const nombre of await caches.keys()) {
      if (nombre.startsWith('registro-') && nombre !== VERSION) await caches.delete(nombre);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method === 'POST' && url.pathname.endsWith('/compartir')) {
    e.respondWith(recibirCompartido(e.request));
  } else if (e.request.method === 'GET') {
    // La app abre siempre desde el equipo, aunque no haya señal.
    e.respondWith(caches.open(VERSION)
      .then((c) => c.match(e.request, { ignoreSearch: true }))
      .then((guardado) => guardado || fetch(e.request)));
  }
});

async function recibirCompartido(pedido) {
  let resultado = 'ok';
  try {
    const datos = await pedido.formData();
    const partes = ['titulo', 'texto', 'url'].map((k) => String(datos.get(k) || '').trim()).filter(Boolean);
    const texto = partes.filter((p, i) => !partes.some((q, j) => j !== i && q.includes(p) && (q !== p || j < i))).join('\n');
    const archivos = datos.getAll('archivos').filter((a) => a instanceof File && a.size);
    for (const [i, archivo] of archivos.entries()) {
      const tipo = archivo.type.startsWith('image/') ? 'imagen' : archivo.type.startsWith('audio/') ? 'audio' : 'archivo';
      await agregar({ tipo, archivo, texto: i ? '' : texto });
    }
    if (!archivos.length) {
      if (texto) await agregar({ tipo: /https?:\/\//.test(texto) ? 'link' : 'nota', texto });
      else resultado = 'vacio';
    }
  } catch (error) {
    resultado = /30 MB/.test(error.message) ? 'grande' : 'error';
  }
  return Response.redirect(`./?compartido=${resultado}`, 303);
}

// Android avisa cuando vuelve la señal, aunque la app esté cerrada.
self.addEventListener('sync', (e) => {
  if (e.tag !== 'subir') return;
  e.waitUntil(subirPendientes().then(({ quedan }) => {
    if (quedan) throw new Error('Quedan registros por subir');
  }));
});
