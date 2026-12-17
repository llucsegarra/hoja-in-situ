# Hoja in situ

Versión 0.5.0. Recoge los datos de una visita acústica y genera un documento para la oficina. No decide procedimientos, validez ni conformidad. Los avisos nunca impiden generar o compartir.

1. En Ajustes, indica el técnico, sus equipos, la referencia del calibrador y el tiempo habitual. Las fuentes típicas se pueden editar por actividad.
2. Crea una visita con referencia, fecha y hora. Completa los bloques que necesites, añade ensayos, fotos, croquis y firmas.
3. En Croquis, dibuja el local una vez como base. Cada ensayo empieza con una copia en la que añades o quitas lo suyo; lo que cambies después en la base pasa a las copias sin tocar lo propio de cada ensayo.
4. En el croquis de un ensayo de aislamiento, toca un recinto y márcalo como emisor o receptor: se proponen altavoces y micrófonos que respetan las distancias mínimas de `croquis/posiciones.js`. Salen sin confirmar; solo las movidas o confirmadas pasan a la tabla XYZ del PDF.
5. En Cierre, revisa los avisos y genera, comparte o descarga el PDF y el paquete ZIP.

Funciona sin conexión después de la primera carga. Guarda automáticamente en este dispositivo. Ajustes permite descargar y restaurar copias completas; el menú secundario de Inicio permite importar visitas y abrir la papelera.

El esquema 2 usa una base de datos independiente. Las visitas de la versión anterior no aparecen ni se migran. Conserva sus copias con aquella versión. No hay cuentas ni peticiones a servicios externos.

Para instalar en Android, abre la app en Chrome y elige «Añadir a pantalla de inicio». Compartir depende de la compatibilidad del dispositivo. También puedes descargar los archivos.

`?demo=1` crea una visita de ejemplo. `js/config.js` reúne los campos y el objeto `OPCIONES`; sus seis opciones controlan las pantallas y el PDF. Los datos de opciones inactivas se conservan y se validan al importar, pero no se muestran ni imprimen mientras estén desactivadas. El recuento `fieldCount()` cuenta definiciones, sin multiplicar fuentes, medidas, recintos ni posiciones. Los textos legales de la declaración se conservan íntegros.

Pruebas locales: `node _tools/probar-app.mjs` y `node _tools/croquis/probar.mjs`, desde la carpeta de trabajo. Capturas móviles y resultados en `_tools/`.
