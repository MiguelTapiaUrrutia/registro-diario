# Registro diario

Una app web para guardar al instante lo que va pasando en el día: una idea por voz, una foto, una captura de pantalla, un link o un recordatorio. Se usa desde el teléfono y todo queda en Google Drive, disponible también en el computador.

**App:** https://migueltapiaurrutia.github.io/registro-diario/ · **Instalación:** [GUIA.md](GUIA.md)

<p>
  <img src="capturas/inicio.png" width="300" alt="Pantalla de inicio con los botones Voz, Foto, Imagen, Nota o link y, al centro, Recordatorio">
  <img src="capturas/recordatorio.png" width="300" alt="Pantalla de recordatorio con el texto dictado, el día, la hora y los avisos">
</p>

*Capturas con datos de ejemplo.*

## Por qué existe

Durante el día aparecen ideas, cosas que fotografiar y páginas que vale la pena guardar. Anotarlas en una libreta es lento, y en el teléfono terminan repartidas entre la galería, los chats y las notas.

La intención fue tener **un solo lugar donde registrar sin perder el momento**, y encontrar todo después en el computador. De ahí salen las decisiones del proyecto:

- **Primero guardar, después ordenar.** No pide título, carpeta ni categoría: cada registro queda con su fecha y hora.
- **No depender de la señal.** Todo se guarda primero en el teléfono y se sube cuando hay conexión.
- **Los datos son de quien la usa.** Van a su propio Google Drive, en archivos normales, sin un servidor intermedio.
- **Una interfaz simple.** Pocos botones, grandes y reconocibles por su color.

## Qué hace

| Botón | Qué guarda |
|---|---|
| **Voz** | Lo que dictas, como texto. Si el dictado no está disponible, guarda el audio |
| **Foto** | Una foto tomada en el momento |
| **Imagen** | Capturas o imágenes que ya están en el teléfono |
| **Nota o link** | Texto escrito o una dirección web |
| **Recordatorio** | Un evento en Google Calendar, creado a partir de una frase |

Además:

- Recibe capturas, links y archivos desde el menú **Compartir** de Android.
- Muestra los registros por día y permite buscar, copiar, descargar y borrar.
- En Drive crea una carpeta por día. Con Google Drive para escritorio, aparece como una carpeta más en Windows.

## Versiones

### Versión 2 (26 de diciembre de 2026)

- **Diseño nuevo.** La primera versión era clara y sobria. Esta usa bloques de color, bordes negros y sombras marcadas, con un color para cada tipo de registro.
- **Ícono propio.** Un lápiz escribiendo sobre el amarillo del botón Voz, con borde negro grueso.
- **Recordatorios.** Un botón al centro de la cuadrícula entiende frases como «recuérdame el martes 16 a las 10 pedir hora al médico, un día antes». Propone el día, la hora y el aviso, y todo se puede corregir antes de guardar.
- **Google Calendar.** El aviso lo da Calendar, así que llega aunque la app esté cerrada. Al borrar un recordatorio en la app, también se quita del calendario.

Si vienes de la versión 1, sigue los pasos para [actualizar](GUIA.md#actualizar-a-la-versión-2-recordatorios).

### Versión 1 (26 de diciembre de 2026)

- Registro por voz, foto, imagen, nota y link, con guardado en Google Drive.
- Funcionamiento sin señal, menú Compartir y conexión del teléfono con un código QR.

## Cómo funciona

```
Teléfono o computador  →  Google Apps Script  →  Google Drive y Calendar
  (esta app web)          (en tu propia cuenta)
```

- **La app** es HTML, CSS y JavaScript, sin dependencias que instalar. Está publicada en GitHub Pages.
- **El guardado** lo hace [`google/Codigo.gs`](google/Codigo.gs), un programa que cada persona instala en su propia cuenta de Google.

| Archivo | Función |
|---|---|
| `app.js` | Pantalla, dictado y lista de registros |
| `nucleo.js` | Guardado en el equipo y subida a Drive |
| `sw.js` | Uso sin señal y menú Compartir |
| `recordar.js` | Interpreta fechas y horas dichas en español |
| `google/Codigo.gs` | Guarda en Drive y crea eventos en Calendar |

## Privacidad

- Este repositorio solo contiene el código. No incluye registros, claves ni direcciones personales.
- Cada instalación usa una clave propia, creada al azar. Quien la tenga puede ver y borrar los registros, por lo que no se debe compartir. Si se pierde el teléfono, la función `cambiarClave` la reemplaza.
- El permiso que pide Google abarca todo el Drive, las planillas y el Calendar de la cuenta. El código solo trabaja con la carpeta `Registro diario` y los recordatorios creados desde la app.
- El dictado usa el servicio de voz del navegador, que en Chrome procesa el audio en internet.

## Límites

- Está pensada para Chrome en Android y en computador. En iPhone no aparece en el menú Compartir.
- Cada archivo puede pesar hasta 30 MB.
- Google Calendar no permite avisos con menos de 5 minutos de anticipación.

## Pruebas

Requiere Node.js. No usa datos ni cuentas reales.

```
node --test "pruebas/*.test.mjs"
node pruebas/servidor.mjs
```

El segundo comando abre la app en http://localhost:4173 con un Drive y un Calendar simulados.

## Créditos

- Tipografía [Anton](https://fonts.google.com/specimen/Anton), con licencia SIL Open Font License 1.1.
- Códigos QR con QRCode for JavaScript, de Kazuhiko Arase, con licencia MIT.
- Desarrollado con ayuda de [Claude Code](https://claude.com/claude-code).
