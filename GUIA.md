# Registro diario: guía de instalación

Se hace una sola vez. Los pasos 1 y 2 son en el computador.

## 1. Preparar tu Google Drive

1. Entra a https://script.google.com con tu cuenta de Google y elige **Nuevo proyecto**.
2. Borra lo que aparece en el editor, pega todo el contenido de `google/Codigo.gs` y guarda con Ctrl+S.
3. Arriba, elige la función **instalar** y pulsa **Ejecutar**.
4. Google te pedirá permiso. Como el programa es tuyo y no está publicado, mostrará «Google no ha verificado esta aplicación»: entra en **Configuración avanzada** y continúa a tu proyecto.
   El permiso que pide Google abarca todo tu Drive y tus planillas, pero este código solo trabaja en la carpeta `Registro diario`.
5. En el registro de ejecución aparece **tu clave**. Cópiala. No la compartas ni la pegues en un chat.
6. Pulsa **Implementar > Nueva implementación**, tipo **Aplicación web**:
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier persona** (sin la clave nadie puede ver ni guardar nada)
7. Copia la dirección que termina en `/exec`.

## 2. Conectar el computador

1. Abre en Chrome la app: https://migueltapiaurrutia.github.io/registro-diario/ (no la dirección `/exec`, que solo se pega dentro de la app).
2. Toca **Conectar con Drive**, pega la dirección y la clave, y pulsa **Conectar**.
3. Aparecerá un código QR para el teléfono.

## 3. Conectar el teléfono Android

1. Escanea el código QR con la cámara y ábrelo **en Chrome**. Acepta la conexión.
2. En el menú ⋮ de Chrome, elige **Agregar a pantalla principal > Instalar**.
3. Abre la app y toca **Voz** una vez para dar permiso al micrófono.

Para capturas y links: toca **Compartir** en cualquier app y elige **Registro**. Si no aparece enseguida, espera unos minutos tras instalar.
Si mantienes presionado el ícono de la app, puedes ir directo a **Voz** o **Nota**.

## 4. Ver la carpeta en Windows

Instala **Google Drive para escritorio** desde https://www.google.com/drive/download/ y entra con la misma cuenta.
Verás la carpeta `Registro diario` en Mi unidad, con una subcarpeta por día.

## Bueno saberlo

- El dictado usa el servicio de voz de Chrome y necesita internet. Sin señal, la app guarda el audio.
- Las fotos tomadas con el botón **Foto** quedan en Drive; puede que no aparezcan en la galería.
- Cada archivo puede pesar hasta 30 MB.
- No borres la planilla `Índice (no borrar)`: es la lista que muestra la app.
- Para borrar un registro, hazlo desde la app. Queda 30 días en la papelera de Drive.
- **Si pierdes el teléfono:** ejecuta la función **cambiarClave** en script.google.com y conecta tus equipos con la clave nueva.

## Pruebas (opcional)

`node --test "pruebas/*.test.mjs"` revisa el guardado. `node pruebas/servidor.mjs` abre la app en http://localhost:4173 con un Drive simulado.
