// Entiende frases como «recuérdame el martes 16 a las 10 pedir hora al médico, un día antes».
// Devuelve { titulo, cuando, avisos (minutos), hayFecha, hayHora }.
const interpretarRecordatorio = (() => {
  const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const NUMEROS = { un: 1, una: 1, uno: 1, primero: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30 };
  const N = `(\\d{1,3}|${Object.keys(NUMEROS).sort((a, b) => b.length - a.length).join('|')})`;
  const DIA = `(${DIAS.join('|')})`;
  const MES = `(${MESES.join('|')}|setiembre)`;
  const MINUTOS = { minuto: 1, hora: 60, dia: 1440, semana: 10080 };
  const PARTE = '(?:de|por|en) la (manana|tarde|noche)|del? (mediodia)|([ap])\\.? ?m\\b\\.?';
  const numero = (t) => (/^\d/.test(t) ? Number(t) : NUMEROS[t]);
  // Cambia letra por letra para que las posiciones calcen con el texto original.
  const simple = (t) => t.split('').map((c) => c.normalize('NFD')[0].toLowerCase()).join('');

  return (original, ahora = new Date()) => {
    let texto = original.replace(/\s+/g, ' ').trim();
    const sacar = (patron) => {
      const m = new RegExp(`(?<![a-z0-9])(?:${patron})(?![a-z0-9])`).exec(simple(texto));
      if (m) texto = `${texto.slice(0, m.index)} ${texto.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
      return m;
    };
    const enDias = (n) => new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + n);

    // 1. Con cuánta anticipación avisar
    const avisos = [];
    for (let m; (m = sacar(`(?:,? ?y )?(?:(?:avisame|recuerdame|recuerdamelo|con aviso) )?(?:(media) hora|${N} (minuto|hora|dia|semana)s?) antes`));) {
      avisos.push(m[1] ? 30 : numero(m[2]) * MINUTOS[m[3]]);
    }
    sacar('(?:por favor,? )?(?:recuerdame|recuerda|recordarme|recordar|recordatorio|acuerdame|agendame|agenda|avisame)(?: que)?');

    let fecha = null, hora = null, minuto = 0, exacto = null, m;

    // 2. «en 20 minutos», «dentro de tres días»
    if ((m = sacar(`(?:en|dentro de) (?:(media) hora|${N} (minuto|hora|dia|semana)s?( y media)?)`))) {
      const total = m[1] ? 30 : numero(m[2]) * MINUTOS[m[3]] + (m[4] && m[3] === 'hora' ? 30 : 0);
      if (total < 1440) exacto = new Date(ahora.getTime() + total * 60000);
      else fecha = enDias(total / 1440);
    }

    // 3. Hora
    let parte = '', diaExtra = 0;
    if ((m = sacar(`a las? ${N}(?::(\\d{2})| y (media|cuarto)| y ${N}(?= |$)| menos (cuarto))?(?: (?:horas|hrs?))?(?: ?(?:${PARTE}))?`) ||
             sacar(`(\\d{1,2}):(\\d{2})()()()(?: (?:horas|hrs?))?(?: ?(?:${PARTE}))?`) ||
             sacar(`(\\d{1,2})()()()() ?(?:()()([ap])\\.? ?m\\b\\.?|(?:hrs|horas))`))) {
      hora = numero(m[1]);
      minuto = m[2] ? Number(m[2]) : m[3] === 'media' ? 30 : m[3] ? 15 : m[4] ? numero(m[4]) : 0;
      if (m[5]) { hora--; minuto = 45; }
      parte = m[6] || (m[7] ? 'tarde' : m[8] === 'p' ? 'tarde' : m[8] === 'a' ? 'manana' : '');
      if (hora > 23 || minuto > 59) { hora = null; minuto = 0; }
      else if (hora === 12 && parte === 'noche') { hora = 0; diaExtra = 1; }
      else if (hora === 12 && parte === 'manana') hora = 0;
      else if (hora < 12 && (parte === 'tarde' || parte === 'noche')) hora += 12;
      else if (!parte && hora >= 1 && hora <= 7) hora += 12; // «a las 5» casi siempre es de la tarde
    } else if (sacar('al mediodia')) hora = 12;

    // 4. Día
    const mitad = sacar('esta (tarde|noche)') || sacar('(?:en|por|a) la (manana|tarde|noche)');
    if (mitad) {
      if (hora === null) hora = { manana: 9, tarde: 15, noche: 20 }[mitad[1]];
      else if (!parte && mitad[1] !== 'manana' && hora < 12) hora += 12;
      if (mitad[0].startsWith('esta')) fecha ??= enDias(0);
    }
    if (sacar('pasado manana')) fecha = enDias(2);
    else if (sacar('hoy')) fecha = enDias(0);
    else if (sacar('manana')) fecha = enDias(1);
    else if ((m = sacar(`(?:(?:el|este|proximo) )*(?:${DIA},? )?(?:el )?(?:dia )?${N} de ${MES}(?: del? (\\d{4}))?`))) {
      const mes = m[3] === 'setiembre' ? 8 : MESES.indexOf(m[3]);
      fecha = proxima(numero(m[2]), (f) => f.getMonth() === mes && (!m[4] || f.getFullYear() === Number(m[4])));
    } else if ((m = sacar('(?:el )?(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{4}))?'))) {
      fecha = proxima(Number(m[1]), (f) => f.getMonth() === m[2] - 1 && (!m[3] || f.getFullYear() === Number(m[3])));
    } else if ((m = sacar(`(?:(?:el|este|proximo) )*${DIA},? (?:el )?(?:dia )?${N}`))) {
      // «martes 16»: el próximo día 16 que caiga martes
      fecha = proxima(numero(m[2]), (f) => f.getDay() === DIAS.indexOf(m[1]));
    } else if ((m = sacar(`(?:(?:el|este|proximo) )*${DIA}(?: que viene| proximo)?`))) {
      fecha = enDias((DIAS.indexOf(m[1]) - ahora.getDay() + 7) % 7 || 7);
    } else if ((m = sacar(`(?:el )?dia ${N}|el ${N}`))) {
      fecha = proxima(numero(m[1] || m[2]), () => true);
    }

    function proxima(dia, sirve) {
      const hoy = enDias(0);
      for (let i = 0; i < 60; i++) {
        const f = new Date(ahora.getFullYear(), ahora.getMonth() + i, dia);
        if (f.getDate() === dia && f >= hoy && sirve(f)) return f;
      }
      return null;
    }

    // 5. Armar el momento
    let cuando = exacto;
    if (!cuando) {
      const h = hora ?? 9;
      const con = (f) => new Date(f.getFullYear(), f.getMonth(), f.getDate() + diaExtra, h, minuto);
      cuando = con(fecha || enDias(0));
      if (!fecha && (hora === null || cuando <= ahora)) cuando = con(enDias(1));
    }

    let titulo = texto.replace(/^[\s,.;]*(?:(?:que|de|para|y|a que)\s+)*/i, '').replace(/(?:[\s,.;]+(?:el|la|a|de|para|y|que))*[\s,.;]*$/i, '');
    titulo = titulo && titulo[0].toUpperCase() + titulo.slice(1);
    return {
      titulo, cuando,
      avisos: avisos.length ? [...new Set(avisos.map((a) => Math.min(40320, Math.max(5, a))))] : [exacto ? 5 : 60],
      hayFecha: !!(exacto || fecha), hayHora: !!(exacto || hora !== null),
    };
  };
})();
