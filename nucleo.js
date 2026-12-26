// Lo que comparten la pantalla y el service worker: guardar en el equipo y subir a Drive.
const MAX_BYTES = 30 * 1024 * 1024;

let bdAbierta;
function bd() {
  bdAbierta ??= new Promise((listo, falla) => {
    const pedido = indexedDB.open('registro-diario', 1);
    pedido.onupgradeneeded = () => {
      pedido.result.createObjectStore('cola', { keyPath: 'id' });
      pedido.result.createObjectStore('ajustes');
      pedido.result.createObjectStore('miniaturas');
    };
    pedido.onsuccess = () => listo(pedido.result);
    pedido.onerror = () => { bdAbierta = null; falla(pedido.error); };
  });
  return bdAbierta;
}

async function enBd(almacen, modo, accion) {
  const tx = (await bd()).transaction(almacen, modo);
  const pedido = accion(tx.objectStore(almacen));
  return new Promise((listo, falla) => {
    tx.oncomplete = () => listo(pedido.result);
    tx.onabort = tx.onerror = () => falla(tx.error || pedido.error);
  });
}
const leer = (almacen, clave) => enBd(almacen, 'readonly', (a) => a.get(clave));
const todos = (almacen) => enBd(almacen, 'readonly', (a) => a.getAll());
const quitar = (almacen, clave) => enBd(almacen, 'readwrite', (a) => a.delete(clave));
const poner = (almacen, valor, clave) => enBd(almacen, 'readwrite', (a) => a.put(valor, clave));

const dos = (n) => String(n).padStart(2, '0');

// Primero se guarda en el equipo; subirlo viene después y puede esperar.
async function agregar({ tipo, texto = '', archivo = null, ...extras }) {
  if (archivo && archivo.size > MAX_BYTES) throw new Error('El archivo pesa más de 30 MB');
  const f = new Date();
  const registro = {
    id: crypto.randomUUID(),
    dia: `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`,
    hora: `${dos(f.getHours())}-${dos(f.getMinutes())}-${dos(f.getSeconds())}`,
    creado: f.getTime(),
    tipo, texto, ...extras,
    // Copia propia: el archivo original puede dejar de estar disponible al cerrar la app.
    blob: archivo ? new Blob([await archivo.arrayBuffer()], { type: archivo.type }) : null,
    nombre: archivo?.name || '',
    mime: archivo?.type || '',
  };
  await poner('cola', registro);
  return registro;
}

function aBase64(blob) {
  return new Promise((listo, falla) => {
    const lector = new FileReader();
    lector.onload = () => listo(lector.result.slice(lector.result.indexOf(',') + 1));
    lector.onerror = () => falla(lector.error);
    lector.readAsDataURL(blob);
  });
}

async function llamar(accion, datos = {}, conexion) {
  conexion ??= await leer('ajustes', 'conexion');
  if (!conexion) throw new Error('sin-conexion');
  // Sin cabecera JSON a propósito: Apps Script no responde a la consulta previa de CORS.
  const respuesta = await fetch(conexion.url, {
    method: 'POST',
    body: JSON.stringify({ ...datos, accion, clave: conexion.clave }),
  });
  const cuerpo = await respuesta.json();
  if (!cuerpo.ok) throw Object.assign(new Error(cuerpo.error), { delServidor: true });
  return cuerpo.datos;
}

// Sube lo pendiente, de a uno. El candado evita que la pantalla y el service worker suban lo mismo.
function subirPendientes(alSubir) {
  return navigator.locks.request('subir', async () => {
    const pendientes = (await todos('cola')).sort((a, b) => a.creado - b.creado);
    let quedan = pendientes.length;
    for (const { blob, creado, error, ...datos } of pendientes) {
      try {
        const guardado = await llamar('guardar', { ...datos, base64: blob ? await aBase64(blob) : '' });
        await quitar('cola', datos.id);
        quedan--;
        await alSubir?.(guardado);
      } catch (e) {
        // Sin red o con la clave mala no sirve seguir; si falló solo este, se intenta con los demás.
        if (!e.delServidor || e.message === 'clave') return { quedan, motivo: e.message };
        await poner('cola', { ...datos, blob, creado, error: e.message });
      }
    }
    return { quedan, motivo: quedan ? 'error' : '' };
  });
}
