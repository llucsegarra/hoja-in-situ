// Todas las medidas son metros; son propuestas de distribución, no mediciones.
const copiar = valor => JSON.parse(JSON.stringify(valor));
function crear(id, nombre, contenido) {
  let n = 0;
  const elemento = (tipo, x, y, extra = {}) => ({ id: `${id}-${++n}`, tipo, x, y, ...extra });
  const elementos = id === 'blanco' ? [] : [elemento('recinto', 0, 0, { ancho: 10, largo: 8, rotulo: 'Local' })];
  const zona = (x, y, ancho, largo, rotulo) => elementos.push(elemento('zona', x, y, { ancho, largo, rotulo }));
  const fuente = (x, y, rotulo, descripcion) => elementos.push(elemento('fuente', x, y, { rotulo, descripcion }));
  const puerta = () => elementos.push(elemento('puerta', 6.6, 8, { ancho: 1.2, angulo: 180, rotulo: 'Acceso' }));
  const altavoz = (x, y, rotulo) => elementos.push(elemento('altavoz', x, y, { rotulo }));
  if (contenido === 'restaurante' || contenido === 'bar') {
    zona(.4, 3.5, 1, 3.3, 'Barra'); zona(.3, .3, 3.4, 2.2, 'Cocina');
    elementos.push(elemento('pared', 0, 2.8, { ancho: 4, largo: 0, rotulo: 'Tabique cocina' }));
    zona(4.8, 3.7, 3.7, 2.4, contenido === 'bar' ? 'Mesas / público' : 'Público');
    fuente(3.1, .75, 'CE', 'Campana extractora'); fuente(8.7, -.45, 'AACC', 'Aire acondicionado en fachada');
    if (contenido === 'bar') fuente(7.4, 1.8, 'TV', 'Televisión');
    puerta();
  }
  if (contenido === 'pub') {
    zona(.4, 3.5, 1, 3.3, 'Barra'); zona(3, 3.4, 5, 3, 'Pista / público');
    zona(3.6, .3, 2.8, 1.1, 'Cabina'); fuente(5, 1.8, 'EM', 'Equipo de música');
    altavoz(1.2, 1.3, 'A1'); altavoz(8.8, 1.3, 'A2'); puerta();
  }
  if (contenido === 'supermercado') {
    zona(.4, .4, 4, 1.8, 'Cámaras'); zona(.6, 3, 5, .9, 'Lineal');
    zona(.6, 4.9, 5, .9, 'Lineal'); zona(7, 4.2, 2, 2.2, 'Cajas');
    fuente(3.8, 1.3, 'CF', 'Cámaras frigoríficas'); fuente(6.3, 2.2, 'MG', 'Megafonía');
    fuente(8.7, -.45, 'AACC', 'Aires acondicionados'); fuente(6.5, -.45, 'RA', 'Renovación de aire'); puerta();
  }
  if (contenido === 'gimnasio') {
    zona(.4, .5, 3.6, 2, 'Cardio'); zona(.4, 4, 3.6, 2.5, 'Pesas');
    zona(5.5, 2, 3.5, 4.7, 'Sala de clases'); fuente(8, -.45, 'AACC', 'Climatización');
    fuente(6.8, 1, 'EM', 'Equipo de música'); puerta();
  }
  if (contenido === 'taller') {
    zona(.4, .4, 3, 1, 'Banco de trabajo'); zona(5.8, 2.7, 3.3, 3.5, 'Trabajo');
    fuente(1.5, 2.7, 'CM', 'Compresor'); fuente(7.5, 1, 'EX', 'Extractor'); puerta();
  }
  if (contenido === 'vivienda') {
    elementos[0].rotulo = 'Vivienda';
    elementos.push(elemento('particion', 4.4, 0, { ancho: 0, largo: 6.7, rotulo: 'Partición común' }));
    zona(.5, 1, 3.3, 2.6, 'Dormitorio'); zona(5, 2.4, 4.3, 3.8, 'Salón');
    elementos.push(elemento('ventana', 1, 0, { ancho: 2, angulo: 0, rotulo: 'Ventana' })); puerta();
  }
  // El norte se propone, y el técnico ajusta su orientación.
  elementos.push(elemento('norte', 11, .7, { rotulo: 'N', angulo: 0, propuesta: true }));
  return { id, nombre, datos: { version: 1, unidad: 'm', ancho: 10, largo: 8,
    origen: { x: 0, y: 0, nombre: 'Esquina superior izquierda' }, rejilla: true, iman: true, elementos } };
}
function congelar(obj) { Object.values(obj).forEach(v => { if (v && typeof v === 'object') congelar(v); }); return Object.freeze(obj); }
export const PLANTILLAS = congelar([
  crear('blanco', 'En blanco'), crear('rectangular', 'Local rectangular vacío'),
  crear('restaurante', 'Restaurante', 'restaurante'), crear('bar', 'Bar', 'bar'),
  crear('pub', 'Pub o discoteca', 'pub'), crear('supermercado', 'Supermercado', 'supermercado'), crear('gimnasio', 'Gimnasio', 'gimnasio'),
  crear('taller', 'Taller', 'taller'), crear('vivienda', 'Vivienda', 'vivienda')
]);
export function dimensionarPlantilla(id, ancho, largo) {
  const plantilla = PLANTILLAS.find(p => p.id === id);
  if (!plantilla || !Number.isFinite(ancho) || !Number.isFinite(largo) || ancho <= 0 || largo <= 0) throw new TypeError('Indica ancho y largo positivos en metros.');
  const datos = copiar(plantilla.datos), sx = ancho / datos.ancho, sy = largo / datos.largo;
  for (const e of datos.elementos) {
    e.x *= sx; e.y *= sy;
    if ('ancho' in e) e.ancho *= sx;
    if ('largo' in e) e.largo *= sy;
  }
  datos.ancho = ancho; datos.largo = largo;
  return datos;
}
