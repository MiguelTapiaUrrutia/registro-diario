const $ = (id) => document.getElementById(id);
const NOMBRE_TIPO = { voz: 'Voz', nota: 'Nota', link: 'Link', foto: 'Foto', imagen: 'Imagen', audio: 'Audio', archivo: 'Archivo', recordatorio: 'Recordatorio' };

let enDrive = [];
let total = 0;
let motivo = '';
let subiendo = false;
let turno = 0;
let cambios = 0; // sube con cada guardado o borrado, para no pintar una lista ya vieja
const urls = new Map(); // direcciones temporales de las imágenes en pantalla

// ---------- Guardar ----------

function avisar(texto) {
  $('aviso').textContent = texto;
  $('aviso').classList.add('visible');
  clearTimeout(avisar.reloj);
  avisar.reloj = setTimeout(() => $('aviso').classList.remove('visible'), 2500);
}

async function guardar(registro) {
  try {
    await agregar(registro);
  } catch (e) {
    avisar(`No se pudo guardar: ${e.message}`);
    return false;
  }
  avisar('Guardado');
  navigator.vibrate?.(40);
  await pintar();
  subir();
  return true;
}

async function subir() {
  if (!(await leer('ajustes', 'conexion'))) return pintarEstado();
  // Si la app se cierra o no hay señal, Android termina la subida después.
  navigator.serviceWorker?.ready.then((r) => r.sync?.register('subir')).catch(() => {});
  if (subiendo) { subir.otra = true; return; }
  subiendo = true;
  pintarEstado();
  try {
    do {
      subir.otra = false;
      ({ motivo } = await subirPendientes(async (guardado) => {
        if (!enDrive.some((r) => r.id === guardado.id)) total++;
        enDrive = [guardado, ...enDrive.filter((r) => r.id !== guardado.id)];
        cambios++;
        if (!$('buscar').value) await poner('ajustes', enDrive.slice(0, 100), 'ultimos');
        await pintar();
      }));
    } while (subir.otra);
  } catch (e) {
    motivo = e.message;
  }
  subiendo = false;
  if (motivo === 'error') await pintar(); // muestra en la tarjeta por qué no subió
  pintarEstado();
}

// ---------- Lista ----------

async function pintarEstado() {
  const conexion = await leer('ajustes', 'conexion');
  const faltan = (await todos('cola')).length;
  const estado = $('estado');
  const porSubir = faltan === 1 ? '1 por subir' : `${faltan} por subir`;
  estado.classList.toggle('alerta', !conexion || motivo === 'clave' || motivo === 'error');
  if (!conexion) estado.textContent = 'Conectar con Drive';
  else if (motivo === 'clave') estado.textContent = 'Revisar la clave';
  else if (subiendo && faltan) estado.textContent = `Subiendo ${faltan}…`;
  else if (faltan) estado.textContent = navigator.onLine ? porSubir : `Sin señal, ${porSubir}`;
  else estado.textContent = 'Todo en Drive';
}

async function traer(desde = 0) {
  if (!(await leer('ajustes', 'conexion'))) return;
  const buscar = $('buscar').value.trim();
  const mio = ++turno;
  const antes = cambios;
  try {
    const respuesta = await llamar('listar', { buscar, desde });
    if (mio !== turno) return; // ya se pidió otra búsqueda
    if (antes !== cambios) return traer();
    enDrive = desde ? [...enDrive, ...respuesta.registros] : respuesta.registros;
    total = respuesta.total;
    if (motivo === 'clave') motivo = '';
    if (!buscar && !desde) await poner('ajustes', enDrive, 'ultimos');
    await pintar();
  } catch (e) {
    if (mio !== turno) return;
    if (e.message === 'clave') motivo = 'clave';
    else if (buscar) avisar('Sin señal: busco solo en lo que hay en este equipo');
    pintarEstado();
  }
}

const sinTildes = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function nombreDia(dia) {
  const [a, m, d] = dia.split('-').map(Number);
  const fecha = new Date(a, m - 1, d);
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const pasados = Math.round((hoy - fecha) / 864e5);
  if (pasados === 0) return 'Hoy';
  if (pasados === 1) return 'Ayer';
  const texto = fecha.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', ...(a !== hoy.getFullYear() && { year: 'numeric' }) });
  return texto[0].toUpperCase() + texto.slice(1);
}

function crear(etiqueta, clase, texto) {
  const el = document.createElement(etiqueta);
  if (clase) el.className = clase;
  if (texto) el.textContent = texto;
  if (etiqueta === 'button') el.type = 'button';
  return el;
}

function conLinks(texto) {
  const p = crear('p');
  texto.split(/(https?:\/\/[^\s<>"]+)/).forEach((parte, i) => {
    if (i % 2 === 0) return p.append(parte);
    const a = crear('a', '', parte);
    a.href = parte;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    p.append(a);
  });
  return p;
}

let pintando = Promise.resolve();
function pintar() {
  pintando = pintando.then(pintarLista, pintarLista);
  return pintando;
}

async function pintarLista() {
  const cola = await todos('cola');
  const ids = new Set(cola.map((r) => r.id));
  const buscado = sinTildes($('buscar').value.trim());
  const registros = [...cola, ...enDrive.filter((r) => !ids.has(r.id))]
    .filter((r) => !buscado || sinTildes(`${r.texto} ${r.dia} ${r.nombre}`).includes(buscado))
    .sort((a, b) => (b.dia + b.hora).localeCompare(a.dia + a.hora));

  // Se reutilizan las tarjetas que no cambiaron, para no cortar un audio ni recargar fotos.
  const previas = new Map([...$('lista').querySelectorAll('.registro')].map((el) => [el.dataset.clave, el]));
  const nuevas = [];
  let dia = '';
  for (const r of registros) {
    if (r.dia !== dia) { dia = r.dia; nuevas.push(crear('h2', 'dia', nombreDia(dia))); }
    const clave = `${r.id}|${ids.has(r.id)}|${r.error || ''}`;
    nuevas.push(previas.get(clave) || tarjeta(r, ids.has(r.id), clave));
  }
  if (!registros.length) nuevas.push(crear('p', 'vacio', buscado ? 'No encontré nada con eso.' : 'Lo que guardes aparecerá aquí.'));
  $('lista').replaceChildren(...nuevas);
  $('mas').hidden = enDrive.length >= total;
  await pintarEstado();
}

function textoError(r) {
  // El programa de Google es de una versión anterior, o falta darle permiso para usar Calendar.
  if (r.tipo === 'recordatorio' && /Registro no válido|CalendarApp|permis|authoriz/i.test(r.error)) {
    return 'Falta actualizar el programa en Google (está en la guía)';
  }
  return `No se pudo subir: ${r.error}`;
}

const textoFecha = (f) => {
  const t = f.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', ...(f.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
  return `${t[0].toUpperCase()}${t.slice(1)}, ${dos(f.getHours())}:${dos(f.getMinutes())}`;
};
const textoAviso = (min) => {
  const [n, unidad] = min % 10080 === 0 ? [min / 10080, 'semana'] : min % 1440 === 0 ? [min / 1440, 'día'] : min % 60 === 0 ? [min / 60, 'hora'] : [min, 'min'];
  return `${n} ${unidad}${n > 1 && unidad !== 'min' ? 's' : ''} antes`;
};

function tarjeta(r, pendiente, clave) {
  const el = crear('article', 'registro');
  el.dataset.clave = clave;
  el.dataset.tipo = r.tipo;
  const hora = r.hora.slice(0, 5).replace('-', ':');
  el.append(crear('div', 'meta', [hora, NOMBRE_TIPO[r.tipo], pendiente && (r.error ? textoError(r) : 'Por subir')].filter(Boolean).join(' · ')));

  const esImagen = r.mime?.startsWith('image/');
  const conArchivo = pendiente ? !!r.blob : r.mime !== 'text/plain';
  if (esImagen) {
    const marco = crear('button', 'foto', 'Cargando imagen…');
    marco.setAttribute('aria-label', `Ver imagen de las ${hora}`);
    marco.onclick = () => verImagen(r);
    marco.cargar = () => ponerMiniatura(marco, r);
    vigia.observe(marco);
    el.append(marco);
  }
  if (r.texto) el.append(conLinks(r.texto));
  if (r.cuando) {
    const avisos = String(r.avisos).split(',').filter(Boolean).map((a) => textoAviso(Number(a)));
    el.append(crear('p', 'para', `${textoFecha(new Date(Number(r.cuando)))}${avisos.length ? `. Aviso ${avisos.join(' y ')}` : ''}`));
  }

  const pie = crear('div', 'pie');
  const boton = (texto, accion) => {
    const b = crear('button', '', texto);
    b.onclick = async () => {
      b.disabled = true;
      try { await accion(b); } catch (e) { avisar(e.delServidor ? e.message : 'No se pudo. Revisa la conexión'); }
      b.disabled = false;
    };
    pie.append(b);
  };
  if (r.mime?.startsWith('audio/')) {
    boton('Escuchar', async (b) => {
      const audio = crear('audio');
      audio.controls = true;
      audio.src = URL.createObjectURL(await contenido(r));
      b.remove();
      pie.before(audio);
      audio.play().catch(() => {});
    });
  }
  if (conArchivo) boton('Descargar', () => descargar(r));
  if (r.texto) boton('Copiar', async () => { await navigator.clipboard.writeText(r.texto); avisar('Copiado'); });
  boton('Borrar', () => borrar(r));
  el.append(pie);
  return el;
}

// ---------- Archivos ----------

function deBase64({ base64, mime }) {
  return new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: mime });
}

async function contenido(r) {
  const local = await leer('cola', r.id);
  return local?.blob || deBase64(await llamar('archivo', { id: r.id }));
}

const vigia = new IntersectionObserver((entradas) => {
  for (const { isIntersecting, target } of entradas) {
    if (isIntersecting) { vigia.unobserve(target); target.cargar(); }
  }
}, { rootMargin: '300px' });

let filaMiniaturas = Promise.resolve();
async function ponerMiniatura(marco, r) {
  try {
    if (!urls.has(r.id)) {
      let blob = (await leer('cola', r.id))?.blob || await leer('miniaturas', r.id);
      if (!blob) {
        const pedido = filaMiniaturas.then(() => llamar('archivo', { id: r.id, miniatura: true }));
        filaMiniaturas = pedido.catch(() => {});
        blob = deBase64(await pedido);
        await poner('miniaturas', blob, r.id);
      }
      urls.set(r.id, URL.createObjectURL(blob));
    }
    const img = crear('img');
    img.alt = '';
    img.onerror = () => { marco.textContent = 'Sin vista previa'; };
    img.src = urls.get(r.id);
    marco.replaceChildren(img);
  } catch {
    marco.textContent = 'No se pudo cargar la imagen';
  }
}

async function verImagen(r) {
  avisar('Abriendo…');
  try {
    const url = URL.createObjectURL(await contenido(r));
    $('ver-imagen').src = url;
    $('d-ver').showModal();
    $('d-ver').addEventListener('close', () => URL.revokeObjectURL(url), { once: true });
  } catch {
    avisar('No se pudo abrir la imagen');
  }
}

async function descargar(r) {
  avisar('Descargando…');
  const url = URL.createObjectURL(await contenido(r));
  const a = crear('a');
  a.href = url;
  a.download = `${r.dia} ${r.nombre || NOMBRE_TIPO[r.tipo]}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function borrar(r) {
  if (!confirm(r.tipo === 'recordatorio'
    ? '¿Borrar este recordatorio? También se quitará de tu Google Calendar.'
    : '¿Borrar este registro? En Drive queda 30 días en la papelera.')) return;
  // Con el mismo candado de la subida, para no borrar algo a medio subir.
  await navigator.locks.request('subir', async () => {
    const local = await leer('cola', r.id);
    if (!local || (await leer('ajustes', 'conexion'))) {
      try { await llamar('borrar', { id: r.id }); } catch (e) { if (!local) throw e; }
    }
    await quitar('cola', r.id);
    await quitar('miniaturas', r.id);
  });
  cambios++;
  if (enDrive.some((x) => x.id === r.id)) total--;
  enDrive = enDrive.filter((x) => x.id !== r.id);
  if (!$('buscar').value) await poner('ajustes', enDrive.slice(0, 100), 'ultimos');
  await pintar();
  avisar('Borrado');
}

// ---------- Voz ----------

const Reconocedor = window.SpeechRecognition || window.webkitSpeechRecognition;
let voz = null;

function abrirVoz() {
  if (voz) return;
  voz = {
    firme: '', parcial: '', activa: true, cortes: 0,
    estado: (t) => { $('voz-estado').textContent = t; },
    mostrar: (t) => { $('voz-texto').textContent = t; $('voz-texto').scrollTop = 1e6; },
    sinDictar: () => grabar(voz),
  };
  $('voz-texto').textContent = '';
  $('voz-estado').textContent = 'Preparando el micrófono…';
  $('d-voz').showModal();
  // El dictado de Chrome necesita internet; sin señal se guarda el audio.
  if (Reconocedor && navigator.onLine) dictar(voz);
  else grabar(voz);
}

const textoVoz = (v) => `${v.firme} ${v.parcial}`.trim();

function dictar(v) {
  const rec = v.rec = new Reconocedor();
  const inicio = Date.now();
  rec.lang = navigator.language.startsWith('es') ? navigator.language : 'es-CL';
  rec.interimResults = true;
  rec.onstart = () => { if (v.activa) v.estado('Te escucho. Habla con calma.'); };
  rec.onresult = (e) => {
    v.parcial = [...e.results].map((r) => r[0].transcript).join(' ');
    v.cortes = 0;
    v.mostrar(textoVoz(v));
  };
  rec.onerror = (e) => {
    if (e.error === 'not-allowed') v.sinPermiso = true;
    else if (!['no-speech', 'aborted'].includes(e.error)) v.sinDictado = true;
  };
  rec.onend = () => {
    v.firme = textoVoz(v);
    v.parcial = '';
    v.alTerminar?.();
    if (!v.activa) return;
    if (Date.now() - inicio < 400) v.cortes++;
    if (v.sinPermiso) { v.estado('Falta el permiso del micrófono. Actívalo en los ajustes del sitio.'); return; }
    if (v.sinDictado || v.cortes > 4) {
      if (v.firme) v.estado('Se cortó el dictado. Guarda lo que alcancé a escribir.');
      else v.sinDictar();
      return;
    }
    if (v.unaFrase && v.firme) { v.activa = false; v.estado('Revisa y guarda.'); return; }
    dictar(v); // Android corta en cada pausa: se sigue escuchando hasta que toques Guardar
  };
  try { rec.start(); } catch { v.sinDictado = true; rec.onend(); }
}

async function grabar(v) {
  try {
    const microfono = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!v.activa) return microfono.getTracks().forEach((t) => t.stop());
    v.trozos = [];
    v.grabadora = new MediaRecorder(microfono);
    v.grabadora.ondataavailable = (e) => { if (e.data.size) v.trozos.push(e.data); };
    v.grabadora.onstop = () => { microfono.getTracks().forEach((t) => t.stop()); v.alTerminar?.(); };
    v.grabadora.start(1000);
    $('voz-estado').textContent = 'Grabando audio';
    $('voz-texto').textContent = 'El dictado no está disponible ahora, así que guardaré tu voz tal cual.';
  } catch {
    if (v === voz) $('voz-estado').textContent = 'No pude usar el micrófono. Revisa el permiso en los ajustes del sitio.';
  }
}

async function cerrarVoz(conservar) {
  const v = voz;
  if (!v?.activa) return;
  v.activa = false;
  const termino = new Promise((listo) => { v.alTerminar = listo; setTimeout(listo, 2000); });
  if (v.grabadora?.state === 'recording') { v.grabadora.stop(); await termino; }
  else if (v.rec && !v.grabadora) {
    $('voz-estado').textContent = 'Guardando…';
    // Si ya se había detenido solo, no hay nada que esperar.
    if (!v.sinPermiso && !v.sinDictado) { v.rec.stop(); await termino; }
  }
  voz = null;
  $('d-voz').close();
  if (!conservar) return;
  const texto = textoVoz(v);
  if (v.trozos?.length) {
    await guardar({ tipo: 'audio', archivo: new Blob(v.trozos, { type: v.grabadora.mimeType.split(';')[0] }) });
  } else if (texto) {
    await guardar({ tipo: 'voz', texto: texto[0].toUpperCase() + texto.slice(1) });
  } else avisar('No escuché nada, no se guardó');
}

$('b-voz').onclick = abrirVoz;
$('voz-listo').onclick = () => cerrarVoz(true);
$('voz-cancelar').onclick = () => cerrarVoz(false);
// Volver atrás o salir de la app guarda lo dicho: es peor perderlo.
$('d-voz').addEventListener('cancel', (e) => { e.preventDefault(); cerrarVoz(true); });

// ---------- Recordatorio ----------

let rec = null; // dictado en curso
let manual = {}; // lo que se corrigió a mano ya no lo cambia el dictado

function abrirRecordatorio() {
  manual = {};
  $('r-texto').value = '';
  $('d-recordatorio').showModal();
  entenderRecordatorio();
  dictarRecordatorio();
}

function dictarRecordatorio() {
  detenerRecordatorio();
  const sinDictar = () => $('r-estado').textContent = 'El dictado no está disponible ahora. Escríbelo aquí.';
  if (!Reconocedor || !navigator.onLine) return sinDictar();
  $('r-estado').textContent = 'Preparando el micrófono…';
  rec = {
    firme: '', parcial: '', activa: true, cortes: 0, unaFrase: true, sinDictar,
    estado: (t) => { $('r-estado').textContent = t; },
    mostrar(t) { if (this.activa) { $('r-texto').value = t; entenderRecordatorio(); } },
  };
  dictar(rec);
}

function detenerRecordatorio() {
  if (rec?.activa) { rec.activa = false; rec.rec?.stop(); }
}

function entenderRecordatorio() {
  const r = interpretarRecordatorio($('r-texto').value);
  if (!manual.dia) $('r-dia').value = `${r.cuando.getFullYear()}-${dos(r.cuando.getMonth() + 1)}-${dos(r.cuando.getDate())}`;
  if (!manual.hora) $('r-hora').value = `${dos(r.cuando.getHours())}:${dos(r.cuando.getMinutes())}`;
  if (!manual.avisos) {
    $('r-avisos').replaceChildren(...[...new Set([5, 60, 1440, ...r.avisos])].sort((a, b) => a - b).map((min) => {
      const etiqueta = crear('label', 'opcion');
      const casilla = crear('input');
      casilla.type = 'checkbox';
      casilla.value = min;
      casilla.checked = r.avisos.includes(min);
      etiqueta.append(casilla, textoAviso(min).replace(' antes', ''));
      return etiqueta;
    }));
  }
  resumirRecordatorio();
}

function datosRecordatorio() {
  const cuando = new Date(`${$('r-dia').value}T${$('r-hora').value}`);
  const avisos = [...$('r-avisos').querySelectorAll('input:checked')].map((c) => Number(c.value));
  return { titulo: interpretarRecordatorio($('r-texto').value).titulo, cuando, avisos };
}

function resumirRecordatorio() {
  const { titulo, cuando, avisos } = datosRecordatorio();
  let problema = '';
  if (!titulo) problema = 'Di o escribe qué quieres recordar.';
  else if (isNaN(cuando)) problema = 'Falta el día o la hora.';
  else if (cuando <= Date.now()) problema = 'Esa hora ya pasó.';
  else if (!avisos.length) problema = 'Elige al menos un aviso.';
  else if (!avisos.some((a) => cuando - a * 60000 > Date.now())) problema = 'Falta muy poco para ese aviso. Elige uno más corto u otra hora.';
  $('r-resumen').textContent = titulo && !isNaN(cuando) ? `${titulo}\n${textoFecha(cuando)}${problema && `\n${problema}`}` : problema;
  $('r-guardar').disabled = !!problema;
}

$('b-recordatorio').onclick = abrirRecordatorio;
$('r-dictar').onclick = dictarRecordatorio;
$('r-texto').oninput = () => { detenerRecordatorio(); $('r-estado').textContent = ''; entenderRecordatorio(); };
$('r-dia').oninput = () => { manual.dia = true; resumirRecordatorio(); };
$('r-hora').oninput = () => { manual.hora = true; resumirRecordatorio(); };
$('r-avisos').onchange = () => { manual.avisos = true; resumirRecordatorio(); };
$('r-cancelar').onclick = () => $('d-recordatorio').close();
$('d-recordatorio').addEventListener('close', detenerRecordatorio);
$('r-guardar').onclick = async () => {
  detenerRecordatorio();
  resumirRecordatorio(); // pudo pasar tiempo desde que se escribió
  if ($('r-guardar').disabled) return;
  $('r-guardar').disabled = true;
  const { titulo, cuando, avisos } = datosRecordatorio();
  const vigentes = avisos.filter((a) => cuando - a * 60000 > Date.now());
  if (await guardar({ tipo: 'recordatorio', texto: titulo, cuando: cuando.getTime(), avisos: vigentes, cuandoTexto: textoFecha(cuando) })) $('d-recordatorio').close();
  else $('r-guardar').disabled = false;
};

// ---------- Foto, imagen y nota ----------

for (const tipo of ['foto', 'imagen']) {
  const entrada = $(`f-${tipo}`);
  $(`b-${tipo}`).onclick = () => entrada.click();
  entrada.onchange = async () => {
    const archivos = [...entrada.files];
    for (const archivo of archivos) await guardar({ tipo, archivo });
    entrada.value = '';
  };
}

function abrirNota() {
  $('nota-texto').value = localStorage.getItem('borrador') || '';
  $('d-nota').showModal();
  $('nota-texto').focus();
}
$('b-nota').onclick = abrirNota;
$('nota-texto').oninput = () => localStorage.setItem('borrador', $('nota-texto').value);
$('nota-cancelar').onclick = () => $('d-nota').close();
$('nota-guardar').onclick = async () => {
  const texto = $('nota-texto').value.trim();
  if (!texto) return $('d-nota').close();
  $('nota-guardar').disabled = true;
  if (await guardar({ tipo: /^https?:\/\/\S+$/.test(texto) ? 'link' : 'nota', texto })) {
    localStorage.removeItem('borrador');
    $('d-nota').close();
  }
  $('nota-guardar').disabled = false;
};

$('ver-cerrar').onclick = () => $('d-ver').close();
$('buscar').oninput = () => {
  pintar();
  clearTimeout(traer.reloj);
  traer.reloj = setTimeout(() => traer(), 400);
};
$('mas').onclick = () => traer(enDrive.length);

// ---------- Conexión ----------

function urlValida(url) {
  if (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) return true;
  return location.hostname === 'localhost' && url === `${location.origin}/exec`; // solo para las pruebas
}

async function conectar(conexion) {
  if (!urlValida(conexion.url)) throw new Error('La dirección debe empezar con https://script.google.com y terminar en /exec');
  try {
    await llamar('probar', {}, conexion);
  } catch (e) {
    throw new Error(e.message === 'clave' ? 'La clave no coincide' : e.delServidor ? e.message : 'No hubo respuesta. Revisa la dirección y que el acceso sea «Cualquier persona»');
  }
  await poner('ajustes', conexion, 'conexion');
  motivo = '';
  await pintarEstado();
  subir().then(() => traer());
}

function dibujarQr({ url, clave }) {
  const qr = new CodigoQR(-1, 1);
  qr.addData(`${location.origin}${location.pathname}#${new URLSearchParams({ url, clave })}`);
  qr.make();
  const n = qr.getModuleCount();
  const lienzo = $('c-qr');
  lienzo.width = lienzo.height = (n + 8) * 4;
  const c = lienzo.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, lienzo.width, lienzo.height);
  c.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) c.fillRect((x + 4) * 4, (y + 4) * 4, 4, 4);
}

async function abrirConexion() {
  const conexion = await leer('ajustes', 'conexion');
  $('c-url').value = conexion?.url || '';
  $('c-clave').value = conexion?.clave || '';
  $('c-mensaje').textContent = '';
  $('c-telefono').hidden = !conexion;
  if (conexion) dibujarQr(conexion);
  $('d-conexion').showModal();
}
$('estado').onclick = abrirConexion;
$('c-cerrar').onclick = () => $('d-conexion').close();
$('form-conexion').onsubmit = async (e) => {
  e.preventDefault();
  $('c-mensaje').textContent = 'Probando…';
  const conexion = { url: $('c-url').value.trim(), clave: $('c-clave').value.trim() };
  try {
    await conectar(conexion);
    $('c-mensaje').textContent = 'Conectado';
    dibujarQr(conexion);
    $('c-telefono').hidden = false;
  } catch (error) {
    $('c-mensaje').textContent = error.message;
  }
};

async function conectarPorCodigo() {
  const datos = new URLSearchParams(location.hash.slice(1));
  if (!datos.has('clave')) return;
  history.replaceState(null, '', location.pathname); // que la clave no quede en el historial
  const conexion = { url: datos.get('url') || '', clave: datos.get('clave') };
  const actual = await leer('ajustes', 'conexion');
  if (actual?.url === conexion.url && actual?.clave === conexion.clave) return;
  if (!confirm(actual ? '¿Cambiar la conexión actual por la de este código?' : '¿Conectar este equipo con tu Registro diario?')) return;
  try {
    await conectar(conexion);
    avisar('Conectado. Ahora instala la app desde el menú de Chrome');
  } catch (e) {
    avisar(e.message);
  }
}

// ---------- Inicio ----------

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { cerrarVoz(true); detenerRecordatorio(); }
  else actualizar();
});
addEventListener('online', actualizar);
addEventListener('offline', pintarEstado);
addEventListener('hashchange', conectarPorCodigo);

async function actualizar() {
  await subir();
  await traer();
}

(async () => {
  await navigator.serviceWorker?.register('sw.js').catch(() => {});
  navigator.storage?.persist?.();
  const consulta = new URLSearchParams(location.search);
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);
  if (consulta.get('accion') === 'voz') abrirVoz();
  if (consulta.get('accion') === 'nota') abrirNota();
  if (consulta.get('accion') === 'recordatorio') abrirRecordatorio();
  const compartido = consulta.get('compartido');
  if (compartido) avisar({ ok: 'Guardado', grande: 'No se guardó: pesa más de 30 MB', vacio: 'No llegó nada para guardar' }[compartido] || 'No se pudo guardar');

  enDrive = await leer('ajustes', 'ultimos') || [];
  total = enDrive.length;
  await pintar();
  await conectarPorCodigo();
  await actualizar();
})();
