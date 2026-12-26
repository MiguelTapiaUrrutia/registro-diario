/**
 * Registro diario: guarda en tu Google Drive lo que envía la app del teléfono.
 * Solo trabaja dentro de la carpeta "Registro diario" que crea la función instalar(),
 * y crea o borra en tu Google Calendar únicamente los recordatorios hechos con la app.
 */
var CARPETA = 'Registro diario';
var COLUMNAS = ['id', 'dia', 'hora', 'tipo', 'texto', 'archivoId', 'nombre', 'mime', 'cuando', 'avisos', 'eventoId'];
var NOMBRES = { voz: 'Voz', nota: 'Nota', link: 'Link', foto: 'Foto', imagen: 'Imagen', audio: 'Audio', archivo: 'Archivo', recordatorio: 'Recordatorio' };
var EXTENSIONES = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/gif': 'gif',
  'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg',
  'video/mp4': 'mp4', 'application/pdf': 'pdf'
};

/** Ejecuta esta función al instalar o actualizar. No borra nada ni cambia la clave. Al terminar muestra tu clave en el registro de ejecución. */
function instalar() {
  var props = PropertiesService.getScriptProperties();
  CalendarApp.getDefaultCalendar().getName(); // comprueba el permiso de Calendar
  if (!props.getProperty('carpeta')) {
    var carpeta = DriveApp.createFolder(CARPETA);
    var libro = SpreadsheetApp.create('Índice (no borrar)');
    libro.getSheets()[0].appendRow(COLUMNAS);
    DriveApp.getFileById(libro.getId()).moveTo(carpeta);
    props.setProperty('indice', libro.getId());
    props.setProperty('carpeta', carpeta.getId());
  }
  if (!props.getProperty('clave')) {
    props.setProperty('clave', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  }
  Logger.log('TU CLAVE (cópiala en la app y no la compartas):\n' + props.getProperty('clave'));
}

/** Si pierdes el teléfono: ejecuta esta función y la clave anterior deja de servir. */
function cambiarClave() {
  PropertiesService.getScriptProperties().deleteProperty('clave');
  instalar();
}

function doGet() {
  return ContentService.createTextOutput('Registro diario está funcionando.');
}

function doPost(e) {
  var respuesta;
  try {
    var pedido = JSON.parse(e.postData.contents);
    var clave = PropertiesService.getScriptProperties().getProperty('clave');
    if (!clave || pedido.clave !== clave) {
      respuesta = { ok: false, error: 'clave' };
    } else {
      var acciones = { probar: probar_, guardar: guardar_, listar: listar_, archivo: archivo_, borrar: borrar_ };
      if (!Object.prototype.hasOwnProperty.call(acciones, pedido.accion)) throw new Error('Acción desconocida');
      respuesta = { ok: true, datos: acciones[pedido.accion](pedido) };
    }
  } catch (error) {
    respuesta = { ok: false, error: String(error && error.message || error) };
  }
  return ContentService.createTextOutput(JSON.stringify(respuesta)).setMimeType(ContentService.MimeType.JSON);
}

function probar_() { hoja_(); return true; }

function hoja_() {
  return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('indice')).getSheets()[0];
}

function filas_(hoja) {
  return hoja.getDataRange().getValues().slice(1).map(function (fila) {
    var registro = {};
    COLUMNAS.forEach(function (columna, i) { registro[columna] = fila[i] === undefined ? '' : String(fila[i]); });
    return registro;
  });
}

function buscar_(filas, id) {
  for (var i = 0; i < filas.length; i++) if (filas[i].id === id) return i;
  return -1;
}

function guardar_(p) {
  if (!/^[\w-]{8,64}$/.test(p.id) || !/^\d{4}-\d{2}-\d{2}$/.test(p.dia) || !/^\d{2}-\d{2}-\d{2}$/.test(p.hora) ||
      !Object.prototype.hasOwnProperty.call(NOMBRES, p.tipo)) throw new Error('Registro no válido');
  var texto = String(p.texto || '');
  if (!texto && !p.base64) throw new Error('Registro vacío');
  var esRecordatorio = p.tipo === 'recordatorio';
  var avisos = esRecordatorio ? [].concat(p.avisos || []).map(Number) : [];
  if (esRecordatorio && (!isFinite(p.cuando) || !(p.cuando > 0) || avisos.length > 5 ||
      avisos.some(function (a) { return !(a >= 5 && a <= 40320); }))) throw new Error('Recordatorio no válido');

  var candado = LockService.getScriptLock();
  candado.waitLock(30000);
  try {
    var hoja = hoja_();
    var filas = filas_(hoja);
    var previo = buscar_(filas, p.id);
    if (previo >= 0) return filas[previo]; // reintento de algo que ya se había guardado

    var carpeta = carpetaDelDia_(p.dia);
    var mime = p.base64 ? String(p.mime || 'application/octet-stream').split(';')[0] : 'text/plain';
    var blob = p.base64
      ? Utilities.newBlob(Utilities.base64Decode(p.base64), mime)
      : Utilities.newBlob(texto + (esRecordatorio ? '\n' + String(p.cuandoTexto || '') : ''), 'text/plain');
    var nombre = nombreLibre_(carpeta, nombreBase_(p, texto), p.base64 ? extension_(mime, p.nombre) : 'txt');
    var archivo = carpeta.createFile(blob.setName(nombre));
    var evento = null;
    try {
      if (esRecordatorio) evento = crearEvento_(texto, Number(p.cuando), avisos);
      if (p.base64 && texto) archivo.setDescription(texto);
      var registro = {
        id: p.id, dia: p.dia, hora: p.hora, tipo: p.tipo, texto: texto.slice(0, 45000),
        archivoId: archivo.getId(), nombre: nombre, mime: mime,
        cuando: esRecordatorio ? String(p.cuando) : '', avisos: avisos.join(','), eventoId: evento ? evento.getId() : ''
      };
      // El apóstrofo obliga a la planilla a tratar todo como texto, nunca como fórmula o fecha.
      hoja.appendRow(COLUMNAS.map(function (c) { return "'" + registro[c]; }));
      SpreadsheetApp.flush();
      return registro;
    } catch (error) {
      archivo.setTrashed(true);
      if (evento) evento.deleteEvent();
      throw error;
    }
  } finally {
    candado.releaseLock();
  }
}

function crearEvento_(titulo, cuando, avisos) {
  var evento = CalendarApp.getDefaultCalendar()
    .createEvent(titulo.slice(0, 500), new Date(cuando), new Date(cuando + 30 * 60000), { description: 'Creado desde Registro diario' });
  try {
    evento.removeAllReminders();
    avisos.forEach(function (minutos) { evento.addPopupReminder(minutos); });
    return evento;
  } catch (error) {
    evento.deleteEvent();
    throw error;
  }
}

function carpetaDelDia_(dia) {
  var raiz = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('carpeta'));
  var hallada = raiz.getFoldersByName(dia);
  return hallada.hasNext() ? hallada.next() : raiz.createFolder(dia);
}

function nombreBase_(p, texto) {
  var inicio = p.base64 ? '' : texto.replace(/https?:\/\/(www\.)?/g, '').replace(/[\\\/:*?"<>|\s\x00-\x1f]+/g, ' ')
    .trim().slice(0, 50).replace(/[. ]+$/, '');
  return p.hora + ' ' + NOMBRES[p.tipo] + (inicio ? ' - ' + inicio : '');
}

function extension_(mime, nombre) {
  if (EXTENSIONES[mime]) return EXTENSIONES[mime];
  var hallada = /\.([a-z0-9]{1,5})$/i.exec(String(nombre || ''));
  return hallada ? hallada[1].toLowerCase() : 'bin';
}

function nombreLibre_(carpeta, base, ext) {
  var nombre = base + '.' + ext;
  for (var n = 2; carpeta.getFilesByName(nombre).hasNext(); n++) nombre = base + ' (' + n + ').' + ext;
  return nombre;
}

function listar_(p) {
  var buscado = simple_(p.buscar);
  var desde = Math.max(0, Number(p.desde) || 0);
  var filas = filas_(hoja_()).filter(function (r) {
    return !buscado || simple_(r.texto + ' ' + r.dia + ' ' + r.nombre).indexOf(buscado) >= 0;
  });
  filas.sort(function (a, b) {
    var x = a.dia + a.hora, y = b.dia + b.hora;
    return x < y ? 1 : x > y ? -1 : 0;
  });
  return { registros: filas.slice(desde, desde + 100), total: filas.length };
}

function simple_(texto) {
  return String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function archivo_(p) {
  var filas = filas_(hoja_());
  var i = buscar_(filas, p.id);
  if (i < 0) throw new Error('No existe ese registro');
  var archivo = DriveApp.getFileById(filas[i].archivoId);
  var blob = p.miniatura ? archivo.getThumbnail() : null;
  if (!blob) blob = archivo.getBlob();
  return { base64: Utilities.base64Encode(blob.getBytes()), mime: blob.getContentType() };
}

function borrar_(p) {
  var candado = LockService.getScriptLock();
  candado.waitLock(30000);
  try {
    var hoja = hoja_();
    var filas = filas_(hoja);
    var i = buscar_(filas, p.id);
    if (i < 0) return true;
    if (filas[i].eventoId) {
      var evento = CalendarApp.getDefaultCalendar().getEventById(filas[i].eventoId);
      try {
        if (evento) evento.deleteEvent();
      } catch (error) { /* ya lo habían borrado a mano en Calendar */ }
    }
    try {
      DriveApp.getFileById(filas[i].archivoId).setTrashed(true); // queda 30 días en la papelera de Drive
    } catch (error) { /* ya lo habían borrado a mano en Drive */ }
    hoja.deleteRow(i + 2);
    SpreadsheetApp.flush();
    return true;
  } finally {
    candado.releaseLock();
  }
}
