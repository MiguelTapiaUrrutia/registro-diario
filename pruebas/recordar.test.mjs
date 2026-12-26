import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const interpretar = new Function(`${fs.readFileSync(new URL('../recordar.js', import.meta.url), 'utf8')}; return interpretarRecordatorio;`)();
const ahora = new Date(2026, 11, 26, 11, 0); // sábado 26 de diciembre de 2026
const dos = (n) => String(n).padStart(2, '0');
const f = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}:${dos(d.getMinutes())}`;

const casos = [
  ['recuérdame el martes 16 pedir la hora para el médico', '2027-02-16 09:00', 'Pedir la hora para el médico', [60]],
  ['Recuérdame el martes 29 a las 10 pedir hora al médico un día antes', '2026-12-29 10:00', 'Pedir hora al médico', [1440]],
  ['recuérdame mañana a las 5 de la tarde llamar a Luis, avísame una hora antes', '2026-12-27 17:00', 'Llamar a Luis', [60]],
  ['recuérdame mañana por la mañana regar las plantas', '2026-12-27 09:00', 'Regar las plantas', [60]],
  ['recordar pasado mañana a las 8 y media de la noche cenar con Ana', '2026-12-28 20:30', 'Cenar con Ana', [60]],
  ['recuérdame en 20 minutos sacar la ropa', '2026-12-26 11:20', 'Sacar la ropa', [5]],
  ['en una hora y media llamar al banco', '2026-12-26 12:30', 'Llamar al banco', [5]],
  ['recuérdame dentro de tres días revisar el pedido', '2026-12-29 09:00', 'Revisar el pedido', [60]],
  ['pagar la luz el 5 de enero', '2027-01-05 09:00', 'Pagar la luz', [60]],
  ['reunión el 15/3 a las 16:30', '2027-03-15 16:30', 'Reunión', [60]],
  ['recuérdame el lunes a las 3 comprar tierra un día antes y una hora antes', '2026-12-28 15:00', 'Comprar tierra', [1440, 60]],
  ['recuérdame el sábado ir a la feria', '2027-01-02 09:00', 'Ir a la feria', [60]],
  ['recuérdame a las 10 tomar el remedio', '2026-12-27 10:00', 'Tomar el remedio', [60]],
  ['recuérdame hoy a las 9 p. m. sacar la basura', '2026-12-26 21:00', 'Sacar la basura', [60]],
  ['comprar 3 maceteros', '2026-12-27 09:00', 'Comprar 3 maceteros', [60]],
  ['recuérdame el dieciséis de febrero a las once menos cuarto dentista', '2027-02-16 10:45', 'Dentista', [60]],
  ['recuérdame el 31 pagar el arriendo media hora antes', '2026-12-31 09:00', 'Pagar el arriendo', [30]],
  ['esta noche a las 8 ver el partido', '2026-12-26 20:00', 'Ver el partido', [60]],
  ['mañana a las 12 de la noche brindar', '2026-12-28 00:00', 'Brindar', [60]],
  ['el viernes 1 de enero a las 13 horas almuerzo familiar', '2027-01-01 13:00', 'Almuerzo familiar', [60]],
];
for (const [frase, cuando, titulo, avisos] of casos) {
  test(frase, () => {
    const r = interpretar(frase, ahora);
    assert.deepEqual([f(r.cuando), r.titulo, r.avisos], [cuando, titulo, avisos]);
  });
}
test('distingue cuando no se dijo fecha ni hora', () => {
  const r = interpretar('comprar pan', ahora);
  assert.equal(r.hayFecha, false);
  assert.equal(r.hayHora, false);
  assert.equal(interpretar('', ahora).titulo, '');
});
