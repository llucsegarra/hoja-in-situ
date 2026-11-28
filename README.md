# Hoja in situ

Aplicación web para recoger en el móvil o la tablet los datos de una visita de medida acústica y generar un documento para la oficina. Versión 0.1.0, en pruebas.

La app solo recoge datos. No interpreta procedimientos ni resultados y no bloquea el envío: recuerda lo que falta y deja seguir.

## Qué hace

- Guarda cada cambio en el propio dispositivo y funciona sin conexión una vez abierta.
- Fotos por apartados, croquis con plantillas y firma en pantalla.
- Genera un PDF y un paquete ZIP con los datos, las fotos y el croquis para compartirlos.
- Copia de seguridad y restauración desde Ajustes.

## Instalar en Android

Abrir la dirección de la app en Chrome, tocar el menú y elegir «Añadir a pantalla de inicio» o «Instalar aplicación». A partir de ahí se abre como cualquier otra app.

## Datos

Todo se queda en el dispositivo. No hay cuentas, analítica ni llamadas a servicios externos. Si se borran los datos del navegador se pierden las visitas, así que conviene exportar la copia de seguridad de vez en cuando.

Añadir `?demo=1` a la dirección crea una visita inventada para probar.

## Código

HTML, CSS y módulos de JavaScript, sin compilación. `js/config.js` reúne los campos y las opciones; `croquis/` es el editor de croquis; `vendor/` contiene jsPDF con su licencia. La tipografía Manrope va incluida con la suya.
