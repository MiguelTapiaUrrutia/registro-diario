import test from 'node:test';
import assert from 'node:assert/strict';
import { crearGoogle } from './servidor.mjs';

const clave = 'clave-de-prueba';
const base = { clave, accion: 'guardar', dia: '2026-12-26', hora: '10-20-30' };
const nota = (id, texto, mas) => ({ ...base, id: `registro-${id}`, tipo: 'nota', texto, ...mas });

test('rechaza una clave incorrecta o ausente', () => {
  const g = crearGoogle();
  assert.equal(g.enviar({ accion: 'listar', clave: 'otra' }).error, 'clave');
  g.props.delete('clave');
  assert.equal(g.enviar({ accion: 'listar' }).error, 'clave');
});

test('un reintento no duplica el registro', () => {
  const g = crearGoogle();
  g.enviar(nota(1, 'hola'));
  assert.ok(g.enviar(nota(1, 'hola')).ok);
  assert.equal(g.enviar({ clave, accion: 'listar' }).datos.total, 1);
});

test('nombres válidos en Windows y sin repetir', () => {
  const g = crearGoogle();
  const a = g.enviar(nota(1, '¿Qué? a/b: "x"\nfin...')).datos.nombre;
  const b = g.enviar(nota(2, '¿Qué? a/b: "x"\nfin...')).datos.nombre;
  assert.equal(a, '10-20-30 Nota - ¿Qué a b x fin.txt');
  assert.equal(b, '10-20-30 Nota - ¿Qué a b x fin (2).txt');
});

test('una imagen se recupera idéntica y guarda su extensión', () => {
  const g = crearGoogle();
  const base64 = Buffer.from([0, 255, 128, 7]).toString('base64');
  const r = g.enviar(nota(1, '', { tipo: 'foto', base64, mime: 'image/jpeg' })).datos;
  assert.equal(r.nombre, '10-20-30 Foto.jpg');
  assert.equal(g.enviar({ clave, accion: 'archivo', id: r.id }).datos.base64, base64);
});

test('un texto con signo igual se conserva como texto', () => {
  const g = crearGoogle();
  assert.equal(g.enviar(nota(1, '=1+1')).datos.texto, '=1+1');
  assert.equal(g.enviar({ clave, accion: 'listar' }).datos.registros[0].texto, '=1+1');
});

test('busca sin tildes, ordena por fecha y pagina', () => {
  const g = crearGoogle();
  for (let i = 0; i < 105; i++) g.enviar(nota(i, i === 3 ? 'Camión rojo' : `n${i}`, { hora: `10-${String(i % 60).padStart(2, '0')}-00`, dia: i < 60 ? '2026-12-25' : '2026-12-26' }));
  assert.equal(g.enviar({ clave, accion: 'listar', buscar: 'camion' }).datos.total, 1);
  const p = g.enviar({ clave, accion: 'listar' }).datos;
  assert.equal(p.registros.length, 100);
  assert.equal(p.registros[0].texto, 'n104');
  assert.equal(g.enviar({ clave, accion: 'listar', desde: 100 }).datos.registros.length, 5);
});

test('borrar manda a la papelera y saca solo ese registro', () => {
  const g = crearGoogle();
  const a = g.enviar(nota(1, 'uno')).datos;
  g.enviar(nota(2, 'dos'));
  assert.ok(g.enviar({ clave, accion: 'borrar', id: a.id }).ok);
  assert.equal(g.archivos.get(a.archivoId).borrado, true);
  assert.deepEqual(g.enviar({ clave, accion: 'listar' }).datos.registros.map((r) => r.texto), ['dos']);
});

test('rechaza datos no válidos', () => {
  const g = crearGoogle();
  assert.equal(g.enviar(nota(1, '')).ok, false);
  assert.equal(g.enviar(nota(1, 'x', { dia: '../..' })).ok, false);
  assert.equal(g.enviar(nota(1, 'x', { tipo: 'constructor' })).ok, false);
  assert.equal(g.enviar({ clave, accion: 'constructor' }).ok, false);
});

const aviso = (id, mas) => nota(id, 'Pedir hora', { tipo: 'recordatorio', cuando: 1800000000000, avisos: [60, 1440], cuandoTexto: 'Martes', ...mas });

test('un recordatorio crea un solo evento con sus avisos, y borrarlo lo quita', () => {
  const g = crearGoogle();
  g.enviar(aviso(1));
  const r = g.enviar(aviso(1)).datos;
  assert.equal(g.eventos.size, 1);
  const [evento] = g.eventos.values();
  assert.equal(evento.inicio.getTime(), 1800000000000);
  assert.deepEqual([...evento.avisos], [60, 1440]);
  assert.equal(r.avisos, '60,1440');
  assert.ok(g.enviar({ clave, accion: 'borrar', id: r.id }).ok);
  assert.equal(g.eventos.size, 0);
});

test('un recordatorio no válido no deja nada creado', () => {
  const g = crearGoogle();
  for (const mal of [{ avisos: [0] }, { cuando: 'x' }, { cuando: null }]) assert.equal(g.enviar(aviso(1, mal)).ok, false);
  assert.equal(g.eventos.size, 0);
  assert.equal(g.enviar({ clave, accion: 'listar' }).datos.total, 0);
});

test('lee registros guardados con la versión anterior', () => {
  const g = crearGoogle();
  g.contexto.SpreadsheetApp.openById(g.props.get('indice')).getSheets()[0]
    .appendRow(['registro-viejo', '2026-12-26', '09-00-00', 'nota', 'hola', 'x', 'n.txt', 'text/plain']);
  const [r] = g.enviar({ clave, accion: 'listar' }).datos.registros;
  assert.equal(r.texto, 'hola');
  assert.equal(r.cuando, '');
  assert.ok(g.enviar({ clave, accion: 'borrar', id: r.id }).ok);
});
