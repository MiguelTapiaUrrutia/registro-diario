// Servidor local de prueba: ejecuta el Codigo.gs real con un Drive simulado en memoria.
// Uso: node pruebas/servidor.mjs   (clave de prueba: clave-de-prueba)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export function crearGoogle() {
  const props = new Map([['clave', 'clave-de-prueba']]);
  const archivos = new Map();
  const libros = new Map();
  const eventos = new Map();
  const calendario = {
    getName: () => 'Prueba',
    getEventById: (id) => eventos.get(id) || null,
    createEvent(titulo, inicio, fin) {
      const id = randomUUID();
      const yo = {
        titulo, inicio, fin, avisos: [30], getId: () => id,
        removeAllReminders() { yo.avisos = []; },
        addPopupReminder(m) { if (m < 5 || m > 40320) throw new Error('Aviso fuera de rango'); yo.avisos.push(m); },
        deleteEvent() { eventos.delete(id); },
      };
      eventos.set(id, yo);
      return yo;
    },
  };
  const iterar = (lista) => ({ hasNext: () => lista.length > 0, next: () => lista.shift() });
  const blob = (datos, mime, nombre) => ({
    getBytes: () => datos, getContentType: () => mime, getName: () => nombre,
    setName(n) { nombre = n; return this; },
  });
  const carpeta = (nombre, padre = null) => {
    const id = randomUUID();
    const yo = {
      id, nombre, padre, carpeta: true, borrado: false, getId: () => id,
      createFolder: (n) => carpeta(n, yo),
      createFile: (b) => archivo(b, yo),
      getFoldersByName: (n) => iterar([...archivos.values()].filter((a) => a.carpeta && a.padre === yo && a.nombre === n && !a.borrado)),
      getFilesByName: (n) => iterar([...archivos.values()].filter((a) => !a.carpeta && a.padre === yo && a.nombre === n && !a.borrado)),
    };
    archivos.set(id, yo);
    return yo;
  };
  const archivo = (b, padre, id = randomUUID()) => {
    const yo = {
      id, nombre: b.getName(), padre, borrado: false, blob: b, getId: () => id, getBlob: () => b, getThumbnail: () => null,
      setTrashed(v) { yo.borrado = v; }, setDescription(d) { yo.descripcion = d; }, moveTo(c) { yo.padre = c; },
    };
    archivos.set(id, yo);
    return yo;
  };
  const celda = (v) => (typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v);
  const contexto = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v), deleteProperty: (k) => props.delete(k) }) },
    DriveApp: {
      createFolder: (n) => carpeta(n),
      getFolderById: (id) => archivos.get(id),
      getFileById: (id) => { if (!archivos.has(id)) throw new Error('No existe el archivo'); return archivos.get(id); },
    },
    SpreadsheetApp: {
      create(nombre) {
        const filas = [];
        const id = archivo(blob(Buffer.alloc(0), 'planilla', nombre), null).id;
        const hoja = {
          appendRow: (f) => filas.push(f.map(celda)),
          getDataRange: () => ({ getValues: () => filas.map((f) => [...f]) }),
          deleteRow: (n) => filas.splice(n - 1, 1),
        };
        libros.set(id, { getId: () => id, getSheets: () => [hoja] });
        return libros.get(id);
      },
      openById: (id) => libros.get(id),
      flush() {},
    },
    CalendarApp: { getDefaultCalendar: () => calendario },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: randomUUID,
      newBlob: (d, m) => blob(Buffer.from(d), m),
      base64Decode: (t) => Buffer.from(t, 'base64'),
      base64Encode: (b) => Buffer.from(b).toString('base64'),
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ texto: t, setMimeType() { return this; } }) },
    Logger: { log() {} },
  });
  vm.runInContext(fs.readFileSync(new URL('../google/Codigo.gs', import.meta.url), 'utf8'), contexto);
  contexto.instalar();
  return {
    props, archivos, eventos, contexto,
    enviar: (pedido) => JSON.parse(contexto.doPost({ postData: { contents: JSON.stringify(pedido) } }).texto),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raiz = fileURLToPath(new URL('..', import.meta.url));
  const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const google = crearGoogle();
  http.createServer((pedido, respuesta) => {
    const ruta = decodeURIComponent(new URL(pedido.url, 'http://localhost').pathname);
    if (pedido.method === 'POST' && ruta === '/exec') {
      const partes = [];
      pedido.on('data', (p) => partes.push(p)).on('end', () => {
        respuesta.setHeader('Content-Type', 'application/json');
        respuesta.end(google.contexto.doPost({ postData: { contents: Buffer.concat(partes).toString() } }).texto);
      });
      return;
    }
    const archivo = path.join(raiz, ruta === '/' ? 'index.html' : ruta);
    if (!archivo.startsWith(raiz) || !fs.existsSync(archivo) || !fs.statSync(archivo).isFile()) {
      respuesta.statusCode = 404;
      return respuesta.end('No existe');
    }
    respuesta.setHeader('Content-Type', tipos[path.extname(archivo)] || 'text/plain');
    respuesta.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(archivo).pipe(respuesta);
  }).listen(4173, '127.0.0.1', () => console.log('http://localhost:4173'));
}
