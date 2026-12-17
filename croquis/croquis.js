import { validateSketch } from '../js/validate.js';
import { PLANTILLAS, dimensionarPlantilla } from './plantillas.js';
import { reconocer } from './formas.js';
import { DISTANCIAS, POSICIONES, contorno, esRecinto, papeles, proponer, recintoDe, referencia, reparto, sinConfirmar, tablaPosiciones } from './posiciones.js';
import { HABITUALES } from '../js/siglas.js';
export { PLANTILLAS };

const NS = 'http://www.w3.org/2000/svg';
const ROJO = '#B42318'; // Convención técnica del croquis: fuente, no estado de interfaz.
const copiar = v => JSON.parse(JSON.stringify(v));
const escapar = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const redondear = n => Math.round(n * 10000) / 10000;
const numero = s => String(s).trim() === '' ? NaN : Number(String(s).replace(',', '.'));
const metros = n => `${Number(n.toFixed(2)).toLocaleString('es-ES', { maximumFractionDigits: 2 })} m`;
const NOMBRES = { recinto: 'Recinto', pared: 'Tabique o pared', puerta: 'Puerta', ventana: 'Ventana', zona: 'Mueble o zona', fuente: 'Fuente de ruido', microfono: 'Micrófono', altavoz: 'Altavoz', martillos: 'Máquina de martillos', cota: 'Cota', texto: 'Texto', norte: 'Norte', viento: 'Viento', particion: 'Partición común', suelo: 'Limitación del área del suelo', circulo: 'Elemento redondo', poligono: 'Recinto' };
// Nombres cortos para botones y rótulos iniciales; los de arriba van a la leyenda.
const CORTOS = { ...NOMBRES, pared: 'Pared', zona: 'Mueble', fuente: 'Fuente', particion: 'Partición', suelo: 'Área de suelo', circulo: 'Redondo', martillos: 'Martillos' };
const INICIALES = { zona: 'Mueble', circulo: '' };
const CAJAS = ['recinto', 'zona', 'suelo', 'circulo'];
const LINEAS = ['pared', 'particion', 'cota'];
const GIRABLES = ['puerta', 'ventana', 'norte', 'viento'];
// Lo que se puede cambiar por otra cosa con un toque después de dibujarlo.
const CONVERTIBLES = [['recinto', 'zona', 'circulo', 'suelo'], ['pared', 'puerta', 'ventana', 'cota', 'particion']];
const prefijos = { microfono: 'P', altavoz: 'A', martillos: 'MM' };
let instancia = 0;
const icono = contenido => `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8">${contenido}</svg>`;
const ICONOS = {
  fuente: icono('<rect x="4" y="4" width="16" height="16"/><path d="M9 17V7h7M9 12h5"/>'),
  microfono: icono('<circle cx="12" cy="12" r="8"/><path d="m7 7 10 10M7 17 17 7"/>'),
  cota: icono('<path d="M3 7v10M21 7v10M3 12h18m-14-3-4 3 4 3m10-6 4 3-4 3"/>'),
  deshacer: icono('<path d="m9 4-6 6 6 6M3 10h10a7 7 0 0 1 7 7v3"/>'),
  rehacer: icono('<path d="m15 4 6 6-6 6m6-6H11a7 7 0 0 0-7 7v3"/>'),
  dibujar: icono('<path d="m4 20 1-5L16 4l4 4L9 19z"/><path d="m13 7 4 4"/>'),
  seleccionar: icono('<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>'),
  mas: icono('<path d="M12 5v14M5 12h14"/>'),
  menos: icono('<path d="M5 12h14"/>'),
  elementos: icono('<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><path d="M17 14v6M14 17h6"/>'),
  ajustar: icono('<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>'),
  borrar: icono('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M11 11v5M13 11v5"/>'),
  cerrar: icono('<path d="m6 6 12 12M18 6 6 18"/>')
};
function campo(nombre, clave, valor, numerico = false, extra = '') {
  return `<label class="field"><span class="field-box"><span class="cq-field-content"><span class="field-label">${escapar(nombre)}</span><input data-campo="${clave}" aria-label="${escapar(nombre)}" value="${escapar(numerico ? String(valor).replace('.', ',') : valor)}" ${numerico ? 'inputmode="decimal"' : ''} ${extra}></span></span></label>`;
}

/**
 * Monta una instancia independiente. No modifica datos recibidos ni realiza E/S.
 * Con `completo` ocupa toda la pantalla; la app pone sus botones en `huecos`.
 * `ensayo` ({ tipo, emisor, receptor }) permite marcar recintos y proponer posiciones.
 * `fuentes` ([{ sigla, nombre }]) son las de la visita, para ponerlas con su sigla.
 */
export function abrirCroquis(contenedor, { datos = null, soloLectura = false, completo = false, ensayo = null, fuentes = [] } = {}) {
  if (!(contenedor instanceof Element)) throw new TypeError('Falta el contenedor del croquis.');
  let estado = copiar(datos ?? PLANTILLAS[0].datos);
  validateSketch(estado);
  if (estado?.version !== 1 || !estado.origen || !Array.isArray(estado.elementos)) throw new TypeError('Formato de croquis incompatible (se espera version: 1).');
  const vacio = () => !estado.elementos.some(e => e.tipo !== 'norte');
  let seleccionado = null, herramienta = vacio() && !soloLectura ? 'dibujar' : 'seleccionar', destruido = false;
  let anchoVista = 0, altoVista = 0, camara = { x: 0, y: 0, escala: 25 };
  let historial = [], futuro = [], gesto = null, pinza = null, multiples = false, hoja = null, abridor = null, relojAviso = 0;
  const catalogo = fuentes.length ? fuentes : HABITUALES;
  let proxima = null;
  const roles = soloLectura || !ensayo ? [] : papeles(ensayo.tipo);
  const idRejilla = `cq-rejilla-${++instancia}`;
  let rejillaLectura = !!estado.rejilla;
  const oyentes = new Set(), punteros = new Map(), abort = new AbortController();
  const raiz = document.createElement('section');
  raiz.className = 'cq-editor' + (completo ? ' cq-completo' : ''); raiz.setAttribute('aria-label', soloLectura ? 'Croquis en solo lectura' : 'Editor de croquis');
  const util = (t, nombre) => `<button type="button" class="cq-util" data-herramienta="${t}" aria-pressed="false">${ICONOS[t]}<span>${nombre}</span></button>`;
  const cabecera = titulo => `<div class="cq-hoja-titulo"><h2 tabindex="-1">${titulo}</h2><button type="button" class="icon-btn" data-accion="cerrar-hoja" aria-label="Cerrar">${ICONOS.cerrar}</button></div>`;
  raiz.innerHTML = `
    <svg xmlns="${NS}" class="cq-svg" role="img" aria-label="Plano en metros; origen visible. Dos dedos para ampliar o desplazar." tabindex="0"></svg>
    <p class="cq-vacio" hidden><strong>Dibuja el local con el dedo</strong>Cierra la forma y se endereza sola.</p>
    <div class="cq-superior">
      <div class="cq-hueco cq-hueco-izquierda"></div>
      <div class="cq-historial">
        <button type="button" class="icon-btn icon-outlined" data-accion="deshacer" aria-label="Deshacer">${ICONOS.deshacer}</button>
        <button type="button" class="icon-btn icon-outlined" data-accion="rehacer" aria-label="Rehacer">${ICONOS.rehacer}</button>
      </div>
      <div class="cq-hueco cq-hueco-derecha"></div>
    </div>
    <p class="cq-indicacion" role="status" aria-live="polite"></p>
    <div class="cq-pie">
      <div class="cq-flotante">
        ${soloLectura ? `<button type="button" class="icon-btn icon-outlined" data-accion="menos" aria-label="Alejar">${ICONOS.menos}</button><button type="button" class="icon-btn icon-outlined" data-accion="mas" aria-label="Acercar">${ICONOS.mas}</button><label class="cq-check"><input type="checkbox" data-ajuste="rejilla">Rejilla</label>` : ''}
        <button type="button" class="icon-btn icon-outlined" data-accion="ajustar" aria-label="Ver todo el croquis">${ICONOS.ajustar}</button>
      </div>
      <div class="cq-contexto" hidden></div>
      <div class="cq-barra" role="toolbar" aria-label="Herramientas" ${soloLectura ? 'hidden' : ''}>
        ${util('dibujar', 'Dibujar')}${util('seleccionar', 'Mover')}${util('fuente', 'Fuente')}${util('microfono', 'Micro')}${util('cota', 'Cota')}
        <button type="button" class="cq-util" data-accion="herramientas" aria-expanded="false">${ICONOS.elementos}<span>Más</span></button>
      </div>
    </div>
    <div class="cq-hoja cq-mas" hidden role="region" aria-label="Más elementos">
      ${cabecera('Añadir')}
      <div class="cq-rejilla">${['recinto', 'pared', 'puerta', 'ventana', 'zona', 'circulo', 'altavoz', 'martillos', 'particion', 'suelo', 'texto', 'viento', 'norte'].map(t => `<button type="button" class="btn btn-tonal" data-herramienta="${t}" aria-pressed="false">${CORTOS[t]}</button>`).join('')}</div>
      <h3>Plano</h3>
      <div class="cq-rejilla">
        <button type="button" class="btn btn-outlined" data-accion="tabla">Tabla XYZ</button>
        <button type="button" class="btn btn-outlined" data-accion="plantillas" aria-expanded="false">Usar plantilla</button>
        <button type="button" class="btn btn-outlined" data-herramienta="origen" aria-pressed="false">Mover origen</button>
        <button type="button" class="btn btn-outlined" data-accion="menos">Alejar</button>
        <button type="button" class="btn btn-outlined" data-accion="mas">Acercar</button>
        <label class="cq-check"><input type="checkbox" data-ajuste="rejilla">Rejilla</label>
        <label class="cq-check"><input type="checkbox" data-ajuste="iman">Imán 0,1 m</label>
      </div>
    </div>
    <form class="cq-hoja cq-plantillas" hidden aria-label="Elegir plantilla">
      ${cabecera('Usar plantilla')}
      <label class="field"><span class="field-box"><span class="cq-field-content"><span class="field-label">Plantilla</span><select name="plantilla" aria-label="Tipo de plantilla">${PLANTILLAS.map(p => `<option value="${p.id}">${p.nombre}</option>`).join('')}</select></span></span></label>
      <div class="g2">${campo('Ancho (m)', 'ancho-plantilla', 10, true, 'name="ancho"')}${campo('Largo (m)', 'largo-plantilla', 8, true, 'name="largo"')}</div>
      <p class="caption">Sustituye el dibujo actual. Puedes deshacerlo.</p>
      <p class="cq-error caption" role="alert"></p>
      <button type="submit" class="btn btn-filled">Usar plantilla</button>
    </form>
    <div class="cq-hoja cq-panel" hidden role="region" aria-label="Propiedades del elemento"></div>
    <div class="cq-hoja cq-reparto" hidden role="region" aria-label="Colocar posiciones"></div>
    <div class="cq-hoja cq-tabla" hidden role="region" aria-label="Tabla de posiciones"></div>`;
  contenedor.append(raiz);
  const svg = raiz.querySelector('.cq-svg'), panel = raiz.querySelector('.cq-panel'), indicacion = raiz.querySelector('.cq-indicacion'), contexto = raiz.querySelector('.cq-contexto'), barra = raiz.querySelector('.cq-barra');
  const escuchar = (el, evento, fn, opciones = {}) => el.addEventListener(evento, fn, { ...opciones, signal: abort.signal });
  const actual = () => estado.elementos.find(e => e.id === seleccionado);
  const notificar = () => { for (const fn of [...oyentes]) fn(); };
  const proyectar = (x, y) => ({ x: anchoVista / 2 + (x - camara.x) * camara.escala, y: altoVista / 2 + (y - camara.y) * camara.escala });
  const relativo = p => ({ x: (p.x - anchoVista / 2) / camara.escala + camara.x - estado.origen.x, y: (p.y - altoVista / 2) / camara.escala + camara.y - estado.origen.y });
  const iman = n => redondear(estado.iman ? Math.round(n * 10) / 10 : n);
  const medida = e => {
    if (e.tipo === 'poligono') return `${e.puntos.length} lados`;
    if (CAJAS.includes(e.tipo)) return `${metros(e.ancho).replace(' m', '')} × ${metros(e.largo)}`;
    if (LINEAS.includes(e.tipo)) return metros(Math.hypot(e.ancho, e.largo));
    return ['puerta', 'ventana'].includes(e.tipo) ? metros(e.ancho) : '';
  };
  /** Mensaje breve sobre el lienzo. Los de colocación se quedan hasta que se coloca. */
  function avisar(texto, fijo = false) {
    clearTimeout(relojAviso); indicacion.textContent = texto;
    if (texto && !fijo) relojAviso = setTimeout(() => { indicacion.textContent = ''; }, 4000);
  }
  function abrirHoja(nombre, foco = true) {
    const antes = hoja; hoja = nombre;
    if (nombre && !antes) abridor = document.activeElement;
    if (nombre === 'reparto') pintarReparto(); if (nombre === 'tabla') pintarTabla();
    for (const n of ['mas', 'plantillas', 'panel', 'reparto', 'tabla']) raiz.querySelector('.cq-' + n).hidden = n !== nombre;
    raiz.querySelector('[data-accion="herramientas"]').setAttribute('aria-expanded', String(nombre === 'mas'));
    raiz.querySelector('[data-accion="plantillas"]').setAttribute('aria-expanded', String(nombre === 'plantillas'));
    if (nombre && foco) raiz.querySelector(`.cq-${nombre} h2`)?.focus({ preventScroll: true });
    if (!nombre && antes && foco) (abridor?.isConnected && abridor.offsetParent ? abridor : svg).focus({ preventScroll: true });
  }
  function recordar(antes, conservarPanel = false) {
    if (JSON.stringify(antes) === JSON.stringify(estado)) return false;
    historial.push(antes); if (historial.length > 100) historial.shift(); futuro = [];
    if (conservarPanel) { escena(); actualizarControles(); pintarContexto(); } else pintar();
    notificar(); return true;
  }
  function cambiar(fn, conservarPanel = false) { if (soloLectura || destruido) return; const antes = copiar(estado); fn(); recordar(antes, conservarPanel); }
  function moverOrigen(x, y) {
    const dx = x - estado.origen.x, dy = y - estado.origen.y;
    estado.elementos.forEach(e => { e.x = redondear(e.x - dx); e.y = redondear(e.y - dy); });
    estado.origen.x = redondear(x); estado.origen.y = redondear(y);
  }
  function limites() {
    const pts = [{ x: estado.origen.x, y: estado.origen.y }];
    for (const e of estado.elementos) {
      const x = e.x + estado.origen.x, y = e.y + estado.origen.y;
      if (e.tipo === 'poligono') pts.push(...e.puntos.map(p => ({ x: x + p.x, y: y + p.y })));
      else pts.push({ x, y }, { x: x + (e.ancho || 0), y: y + (e.largo || 0) });
    }
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    return { x: Math.min(...xs), y: Math.min(...ys), ancho: Math.max(2, Math.max(...xs) - Math.min(...xs)), largo: Math.max(2, Math.max(...ys) - Math.min(...ys)) };
  }
  /** Zona del lienzo que no tapan los botones ni las cotas exteriores. */
  function hueco() {
    const b = barra.getBoundingClientRect(), vertical = b.height > b.width;
    return { izquierda: 48, derecha: 34 + (vertical ? b.width : 0), arriba: 116, abajo: 28 + (vertical ? 0 : b.height) + contexto.offsetHeight };
  }
  function ajustar(zona = null) {
    const b = zona || (vacio() ? { x: 0, y: 0, ancho: 11, largo: 12 } : limites()), m = hueco();
    const w = Math.max(60, anchoVista - m.izquierda - m.derecha), h = Math.max(60, altoVista - m.arriba - m.abajo);
    const escala = Math.max(.05, Math.min(w / b.ancho, h / b.largo));
    camara = { escala, x: b.x + b.ancho / 2 - (m.izquierda + w / 2 - anchoVista / 2) / escala, y: b.y + b.largo / 2 - (m.arriba + h / 2 - altoVista / 2) / escala };
    escena();
  }
  /** Al escribir la medida real, el dibujo puede salirse: entonces se reencuadra. */
  function encajar() {
    const b = limites(), a = proyectar(b.x, b.y), z = proyectar(b.x + b.ancho, b.y + b.largo);
    if (a.x < 0 || a.y < 60 || z.x > anchoVista || z.y > altoVista - 60) ajustar();
  }
  function elegir(t) {
    herramienta = t; seleccionado = t === 'origen' ? 'origen' : null;
    // Propone la primera fuente de la visita que aún no está en el plano.
    if (t === 'fuente') proxima = catalogo.find(f => !estado.elementos.some(e => e.tipo === 'fuente' && e.rotulo === f.sigla)) || catalogo[0];
    abrirHoja(null, false); pintar();
    if (t === 'dibujar' && !vacio()) avisar('Dibuja: la forma se endereza sola');
    if (t === 'seleccionar') avisar('Toca un elemento para moverlo');
  }
  // Las formas nuevas se pegan a las paredes que ya hay: tabiques, puertas y locales encajan.
  function guias() {
    const xs = [], ys = [];
    for (const e of estado.elementos) {
      if (['recinto', 'zona', 'suelo'].includes(e.tipo)) { xs.push(e.x, e.x + e.ancho); ys.push(e.y, e.y + e.largo); }
      if (e.tipo === 'poligono') for (const p of e.puntos) { xs.push(e.x + p.x); ys.push(e.y + p.y); }
      if (['pared', 'particion'].includes(e.tipo)) { xs.push(e.x, e.x + e.ancho); ys.push(e.y, e.y + e.largo); }
    }
    return { xs, ys };
  }
  function pegar(v, lista) {
    const cerca = lista.reduce((m, n) => Math.abs(n - v) < Math.abs(m - v) ? n : m, Infinity);
    return Math.abs(cerca - v) * camara.escala < 16 ? redondear(cerca) : iman(v);
  }
  /** El norte propuesto se aparta si el local crece y lo deja dentro. El confirmado no se toca. */
  function apartarNorte() {
    const cajas = estado.elementos.filter(e => ['recinto', 'poligono'].includes(e.tipo)).map(e => ({ x: e.x, y: e.y, x2: e.x + (e.puntos ? Math.max(...e.puntos.map(q => q.x)) : e.ancho), y2: e.y + (e.puntos ? Math.max(...e.puntos.map(q => q.y)) : e.largo) }));
    for (const e of estado.elementos) if (e.tipo === 'norte' && e.propuesta && cajas.some(c => e.x > c.x - .3 && e.x < c.x2 + .3 && e.y > c.y - .5 && e.y < c.y2 + .5)) e.x = redondear(Math.max(...cajas.map(c => c.x2)) + 1);
  }
  function agregar(tipo, p, propias = {}) { const e = Object.assign(nuevo(tipo, p), propias); estado.elementos.push(e); seleccionado = e.id; return e; }
  function agregarLinea(tipo, a, b) {
    const { xs, ys } = guias(), x = pegar(a.x, xs), y = pegar(a.y, ys);
    const ancho = redondear((a.x === b.x ? x : pegar(b.x, xs)) - x), largo = redondear((a.y === b.y ? y : pegar(b.y, ys)) - y);
    return Math.hypot(ancho, largo) < .05 ? null : agregar(tipo, a, { x, y, ancho, largo });
  }
  function agregarCaja(tipo, p, ancho, largo) {
    const w = Math.max(.1, iman(ancho)), h = Math.max(.1, iman(largo));
    if (tipo === 'circulo') return agregar(tipo, p, { ancho: w, largo: h });
    const { xs, ys } = guias(), igual = ancho === largo;
    let x = pegar(p.x, xs), y = pegar(p.y, ys), x2 = pegar(p.x + ancho, xs), y2 = pegar(p.y + largo, ys);
    // Un cuadrado sigue siendo cuadrado: se pega por un lado y conserva su medida.
    if (igual || x2 - x < .1) { if (!xs.includes(x) && xs.includes(x2)) x = redondear(x2 - w); x2 = x + w; }
    if (igual || y2 - y < .1) { if (!ys.includes(y) && ys.includes(y2)) y = redondear(y2 - h); y2 = y + h; }
    return agregar(tipo, p, { x, y, ancho: redondear(x2 - x), largo: redondear(y2 - y) });
  }
  const dentro = (p, w, h) => estado.elementos.some(e => {
    if (!['recinto', 'poligono'].includes(e.tipo)) return false;
    const ancho = e.puntos ? Math.max(...e.puntos.map(q => q.x)) : e.ancho, largo = e.puntos ? Math.max(...e.puntos.map(q => q.y)) : e.largo;
    return p.x > e.x - .3 && p.y > e.y - .3 && p.x + w < e.x + ancho + .3 && p.y + h < e.y + largo + .3;
  });
  /** Convierte lo reconocido en elementos del plano. Solo propone: todo se puede cambiar. */
  function colocarForma(f) {
    if (!f) { avisar('No reconozco esa forma. Prueba con un trazo más simple.'); return; }
    const primero = vacio(); let texto = '';
    cambiar(() => {
      if (f.tipo === 'rectangulo' || f.tipo === 'circulo') {
        const p = relativo(f), ancho = f.ancho / camara.escala, largo = f.ancho === f.largo ? ancho : f.largo / camara.escala;
        const e = agregarCaja(f.tipo === 'circulo' ? 'circulo' : dentro(p, ancho, largo) ? 'zona' : 'recinto', p, ancho, largo);
        texto = `${CORTOS[e.tipo]} de ${medida(e)}`;
      } else if (f.tipo === 'poligono') {
        const { xs, ys } = guias();
        const v = f.puntos.map(relativo).map(p => ({ x: pegar(p.x, xs), y: pegar(p.y, ys) })).filter((p, i, t) => { const q = t[(i + 1) % t.length]; return p.x !== q.x || p.y !== q.y; });
        if (v.length < 3) return;
        const x = Math.min(...v.map(p => p.x)), y = Math.min(...v.map(p => p.y));
        const e = agregar('poligono', { x, y }, { x, y, puntos: v.map(p => ({ x: redondear(p.x - x), y: redondear(p.y - y) })) });
        texto = `Recinto de ${medida(e)}`;
      } else {
        const pts = f.puntos.map(relativo); let n = 0, ultima;
        for (let i = 1; i < pts.length; i++) { const e = agregarLinea('pared', pts[i - 1], pts[i]); if (e) { n++; ultima = e; } }
        texto = n > 1 ? `${n} paredes` : ultima ? `Pared de ${medida(ultima)}` : '';
      }
      const e = actual();
      // La esquina del primer recinto pasa a ser el origen, como en las plantillas.
      if (primero && e && ['recinto', 'poligono'].includes(e.tipo)) {
        const v = e.puntos ? e.puntos.reduce((m, p) => p.y < m.y || (p.y === m.y && p.x < m.x) ? p : m) : { x: 0, y: 0 };
        moverOrigen(estado.origen.x + e.x + v.x, estado.origen.y + e.y + v.y);
      }
      apartarNorte();
    });
    if (texto) { avisar(texto); navigator.vibrate?.(12); }
  }
  function convertir(tipo) {
    cambiar(() => {
      const e = actual(); if (!e || e.tipo === tipo) return;
      if (e.rotulo === (INICIALES[e.tipo] ?? NOMBRES[e.tipo])) e.rotulo = INICIALES[tipo] ?? NOMBRES[tipo];
      const era = ['puerta', 'ventana'].includes(e.tipo), sera = ['puerta', 'ventana'].includes(tipo);
      if (!era && sera) { e.angulo = redondear((Math.atan2(e.largo, e.ancho) * 180 / Math.PI + 360) % 360); e.ancho = redondear(Math.max(.1, Math.hypot(e.ancho, e.largo))); delete e.largo; }
      if (era && !sera) { const a = (e.angulo || 0) * Math.PI / 180, w = e.ancho; e.ancho = redondear(w * Math.cos(a)); e.largo = redondear(w * Math.sin(a)); delete e.angulo; }
      if (tipo === 'cota') e.valor = ''; else delete e.valor;
      e.tipo = tipo;
    });
  }
  /** Lo que está pegado a una pared que se mueve (tabiques, puertas, fuentes) va con ella. */
  function arrastrarPegados(propio, a, b, dx, dy) {
    if (!dx && !dy) return;
    const d2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const encima = p => { const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / d2)); return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y)) < .03; };
    for (const e of estado.elementos) {
      if (e === propio || CAJAS.includes(e.tipo) || e.tipo === 'poligono' || ['norte', 'viento', 'texto'].includes(e.tipo)) continue;
      const linea = LINEAS.includes(e.tipo), inicio = encima(e), fin = linea && encima({ x: e.x + e.ancho, y: e.y + e.largo });
      if (inicio) { e.x = redondear(e.x + dx); e.y = redondear(e.y + dy); }
      if (linea && inicio !== fin) { const s = fin ? 1 : -1; e.ancho = redondear(e.ancho + s * dx); e.largo = redondear(e.largo + s * dy); }
    }
  }
  function fijarCaja(e, clave, valor) {
    if (e.tipo === 'recinto') {
      const x2 = e.x + e.ancho, y2 = e.y + e.largo;
      if (clave === 'ancho') arrastrarPegados(e, { x: x2, y: e.y }, { x: x2, y: y2 }, valor - e.ancho, 0);
      else arrastrarPegados(e, { x: e.x, y: y2 }, { x: x2, y: y2 }, 0, valor - e.largo);
    }
    e[clave] = valor; apartarNorte();
  }
  /** Cambia un lado dejando quieto el extremo más cercano al origen; si el lado contiguo
      es perpendicular se mueve entero, para que el local siga recto. */
  function fijarLado(e, i, largo) {
    const n = e.puntos.length, lejos = q => Math.hypot(e.x + q.x, e.y + q.y), siguiente = (i + 1) % n;
    const haciaAtras = lejos(e.puntos[siguiente]) < lejos(e.puntos[i]);
    const fijo = haciaAtras ? siguiente : i, j = haciaAtras ? i : siguiente, k = haciaAtras ? (i - 1 + n) % n : (i + 2) % n;
    const a = e.puntos[fijo], b = e.puntos[j], c = e.puntos[k], d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const dx = (b.x - a.x) / d * (largo - d), dy = (b.y - a.y) / d * (largo - d);
    const perpendicular = n > 3 && Math.abs((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)) < .001;
    if (perpendicular) arrastrarPegados(e, { x: e.x + b.x, y: e.y + b.y }, { x: e.x + c.x, y: e.y + c.y }, dx, dy);
    for (const q of perpendicular ? [j, k] : [j]) e.puntos[q] = { x: redondear(e.puntos[q].x + dx), y: redondear(e.puntos[q].y + dy) };
  }
  function nuevo(tipo, p) {
    const prefijo = prefijos[tipo]; let rotulo = INICIALES[tipo] ?? NOMBRES[tipo];
    if (prefijo) { let n = 1; while (estado.elementos.some(e => e.rotulo === prefijo + n)) n++; rotulo = prefijo + n; }
    // Al azar: la base y los croquis de ensayo se combinan por identificador y no pueden coincidir.
    let id; do { id = `e-${crypto.randomUUID().slice(0, 8)}`; } while (estado.elementos.some(e => e.id === id));
    const e = { id, tipo, x: iman(p.x), y: iman(p.y), rotulo };
    if (CAJAS.includes(tipo)) Object.assign(e, { ancho: tipo === 'recinto' ? 4 : 2, largo: tipo === 'recinto' ? 3 : 1.5 });
    if (LINEAS.includes(tipo)) Object.assign(e, { ancho: 2, largo: 0 });
    if (tipo === 'cota') e.valor = '';
    if (tipo === 'microfono') { const z = numero(ensayo?.micro ?? ''); e.z = z >= 0 && z < 100 ? z : 1.5; }
    if (tipo === 'martillos') e.z = 0;
    if (tipo === 'fuente') { const f = proxima || catalogo[0]; e.rotulo = f.sigla; e.descripcion = f.nombre; }
    if (GIRABLES.includes(tipo)) e.angulo = 0;
    if (['puerta', 'ventana'].includes(tipo)) e.ancho = 1;
    if (tipo === 'norte') { e.rotulo = 'N'; e.propuesta = true; }
    if (tipo === 'viento') e.rotulo = 'Viento';
    return e;
  }

  // El mismo dibujador se utiliza en pantalla y en el documento exportado.
  function dibujar(e, proy, escala, informe = false) {
    const p = proy(e.x + estado.origen.x, e.y + estado.origen.y);
    const x = p.x, y = p.y, w = (e.ancho || 0) * escala, h = (e.largo || 0) * escala;
    const f = informe ? 17 : 12, sw = informe ? 2 : 1.7, r = informe ? 13 : Math.max(6, Math.min(10, escala * .3));
    const linea = (x1, y1, x2, y2, extra = '') => `<path d="M${x1} ${y1}L${x2} ${y2}" ${extra}/>`;
    const texto = (tx, ty, valor, extra = '') => `<text data-rotulo="true" x="${tx}" y="${ty}" font-size="${f}" fill="currentColor" stroke="${extra.includes('paint-order')?'#fff':'none'}" ${extra}>${escapar(valor)}</text>`;
    // La cota de un recinto se puede tocar para escribir la medida real.
    const cota = (tx, ty, valor, clave, extra) => `<g data-medida="${clave}">${informe ? '' : `<rect x="${tx - 28}" y="${ty - 26}" width="56" height="44" fill="transparent" stroke="none"/>`}${texto(tx, ty, valor, extra)}</g>`;
    // «Dormitorio · receptor» en una línea, o en dos si el recinto es estrecho.
    const nombreRecinto = (tx, ty, sitio) => {
      const todo = [e.rotulo, e.papel].filter(Boolean).join(' · ');
      return e.papel && e.rotulo && todo.length * f * .55 > sitio ? texto(tx, ty, e.rotulo, 'text-anchor="middle"') + texto(tx, ty + f + 2, e.papel, 'text-anchor="middle"') : texto(tx, ty, todo, 'text-anchor="middle"');
    };
    const rotuloCaja = () => {
      if (e.tipo === 'recinto') return nombreRecinto(x + w / 2, y + f + 9, w);
      if (w < 55 && h > w * 1.8) return texto(x + w / 2, y + h / 2, e.rotulo, `text-anchor="middle" dominant-baseline="middle" transform="rotate(-90 ${x + w / 2} ${y + h / 2})"`);
      const capacidad = Math.max(3, Math.floor(Math.abs(w) / (f * .6)));
      const palabras = String(e.rotulo).split(/\s+/), filas = [''];
      for (const palabra of palabras) {
        if (filas.at(-1).length && filas.at(-1).length + palabra.length + 1 > capacidad) filas.push('');
        filas[filas.length - 1] += (filas.at(-1) ? ' ' : '') + palabra;
      }
      return filas.map((fila, i) => texto(x + w / 2, y + h / 2 + (i - (filas.length - 1) / 2) * (f + 2), fila, 'text-anchor="middle" dominant-baseline="middle"')).join('');
    };
    const pendiente = POSICIONES.includes(e.tipo) && e.propuesta;
    let contenido = '', color = e.tipo === 'fuente' ? ROJO : pendiente ? '#5E5E5E' : '#000000';
    if (CAJAS.includes(e.tipo)) {
      const forma = e.tipo === 'circulo' ? `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${Math.max(0, w / 2)}" ry="${Math.max(0, h / 2)}"` : `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}"`;
      contenido = `${forma} ${informe ? '' : 'fill="transparent" pointer-events="all"'} ${e.tipo === 'suelo' ? 'stroke-dasharray="7 5"' : ''}/>${rotuloCaja()}`;
      if (e.tipo === 'recinto') {
        contenido += linea(x, y - 21, x + w, y - 21) + linea(x, y - 27, x, y - 15) + linea(x + w, y - 27, x + w, y - 15) + cota(x + w / 2, y - 28, metros(e.ancho), 'ancho', 'text-anchor="middle"');
        contenido += linea(x - 22, y, x - 22, y + h) + linea(x - 28, y, x - 16, y) + linea(x - 28, y + h, x - 16, y + h) + cota(x - 29, y + h / 2, metros(e.largo), 'largo', `text-anchor="middle" transform="rotate(-90 ${x - 29} ${y + h / 2})"`);
      }
    } else if (e.tipo === 'poligono') {
      const v = e.puntos.map(q => ({ x: x + q.x * escala, y: y + q.y * escala })), n = v.length;
      const signo = Math.sign(v.reduce((t, a, i) => { const b = v[(i + 1) % n]; return t + a.x * b.y - b.x * a.y; }, 0)) || 1;
      contenido = `<path d="M${v.map(q => `${q.x} ${q.y}`).join('L')}Z" ${informe ? '' : 'fill="transparent" pointer-events="all"'}/>`;
      v.forEach((a, i) => {
        const b = v[(i + 1) % n], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = (b.y - a.y) / d * signo, ny = -(b.x - a.x) / d * signo;
        contenido += cota((a.x + b.x) / 2 + nx * 8, (a.y + b.y) / 2 + ny * 14 + f * .35, metros(d / escala), `lado-${i}`, `text-anchor="${nx > .5 ? 'start' : nx < -.5 ? 'end' : 'middle'}"`);
      });
      // El rótulo va bajo el lado más alto, que siempre tiene local debajo.
      const lado = v.map((a, i) => [a, v[(i + 1) % n]]).sort((a, b) => (a[0].y + a[1].y) - (b[0].y + b[1].y))[0];
      contenido += nombreRecinto((lado[0].x + lado[1].x) / 2, (lado[0].y + lado[1].y) / 2 + f + 9, Math.abs(lado[1].x - lado[0].x));
    } else if (LINEAS.includes(e.tipo)) {
      contenido = linea(x, y, x + w, y + h, e.tipo === 'particion' ? 'stroke-width="6"' : '');
      if (e.tipo === 'cota') {
        const d = Math.hypot(w, h) || 1, nx = -h / d * 7, ny = w / d * 7;
        contenido += linea(x - nx, y - ny, x + nx, y + ny) + linea(x + w - nx, y + h - ny, x + w + nx, y + h + ny);
        contenido += texto(x + w / 2, y + h / 2 - 10, e.valor === '' || e.valor == null ? metros(Math.hypot(e.ancho, e.largo)) : typeof e.valor === 'number' ? metros(e.valor) : `${e.valor} m`, 'text-anchor="middle" paint-order="stroke" stroke-width="5"');
      }
    } else if (e.tipo === 'puerta') {
      contenido = `<path d="M${x} ${y}h${w}" stroke="#fff" stroke-width="8"/>` + linea(x, y, x, y - w) + `<path d="M${x} ${y - w}A${w} ${w} 0 0 1 ${x + w} ${y}" stroke-dasharray="4 3"/>`;
    } else if (e.tipo === 'ventana') {
      contenido = linea(x, y, x + w, y, 'stroke="#fff" stroke-width="8"') + linea(x, y - 3, x + w, y - 3) + linea(x, y + 3, x + w, y + 3) + linea(x, y - 5, x, y + 5) + linea(x + w, y - 5, x + w, y + 5);
    } else if (e.tipo === 'fuente') {
      const lado = Math.max(27, String(e.rotulo).length * (f * .65) + 9);
      contenido = `<rect x="${x - lado / 2}" y="${y - 14}" width="${lado}" height="28" fill="#fff"/>` + texto(x, y + 1, e.rotulo, 'text-anchor="middle" dominant-baseline="middle"');
    } else if (['microfono', 'altavoz', 'martillos'].includes(e.tipo)) {
      contenido = `<circle cx="${x}" cy="${y}" r="${r}" fill="${e.tipo === 'martillos' && !pendiente ? '#000' : '#fff'}" ${pendiente ? 'stroke-dasharray="4 3"' : ''}/>`;
      if (e.tipo === 'microfono') contenido += linea(x - r * .7, y - r * .7, x + r * .7, y + r * .7) + linea(x - r * .7, y + r * .7, x + r * .7, y - r * .7);
      contenido += texto(x + r + 6, y + 4, e.rotulo);
    } else if (['norte', 'viento'].includes(e.tipo)) {
      contenido = linea(x, y + 18, x, y - 18) + `<path d="m${x - 6} ${y - 9} 6-9 6 9"/>` + texto(x, y + 36, e.tipo === 'norte' ? 'N' : `${e.rotulo} ${Math.round(e.angulo || 0)}°`, 'text-anchor="middle"');
    } else if (e.tipo === 'texto') {
      contenido = String(e.rotulo).split('\n').map((s, i) => texto(x, y + i * (f + 3), s)).join('');
    }
    // Un recinto con papel que no contiene O lleva su propia esquina de referencia.
    if (e.papel && esRecinto(e)) {
      const ref = referencia(e);
      if (ref.nombre !== 'O') { const o = proy(ref.x + estado.origen.x, ref.y + estado.origen.y); contenido += `<circle cx="${o.x}" cy="${o.y}" r="5" fill="#fff"/><path d="M${o.x} ${o.y}h23m-5-4 5 4-5 4M${o.x} ${o.y}v23m-4-5 4 5 4-5"/>` + texto(o.x + 9, o.y - 8, ref.nombre, 'paint-order="stroke" stroke-width="5"'); }
    }
    const angulo = GIRABLES.includes(e.tipo) ? (e.angulo || 0) : 0;
    let hit = informe || CAJAS.includes(e.tipo) || e.tipo === 'poligono' ? '' : `<rect x="${x - 24}" y="${y - 24}" width="48" height="48" stroke="none" fill="transparent"/>`;
    if (!informe && (LINEAS.includes(e.tipo) || ['puerta', 'ventana'].includes(e.tipo))) hit += linea(x, y, x + w, y + h, 'stroke="transparent" stroke-width="44"');
    return `<g data-elemento="${escapar(e.id)}" color="${color}" stroke="currentColor" stroke-width="${sw}" fill="none" stroke-linejoin="round" transform="rotate(${Number(angulo)} ${x} ${y})">${hit}${contenido}</g>`;
  }
  function dibujarOrigen(proy, informe = false) {
    const p = proy(estado.origen.x, estado.origen.y), f = informe ? 17 : 12;
    return `<g data-elemento="origen" stroke="#000" stroke-width="1.5" fill="none">${informe ? '' : `<rect x="${p.x - 24}" y="${p.y - 24}" width="48" height="48" fill="transparent" stroke="none"/>`}<circle cx="${p.x}" cy="${p.y}" r="5"/><path d="M${p.x - 9} ${p.y}h32m-5-4 5 4-5 4M${p.x} ${p.y - 9}v32m-4-5 4 5 4-5"/><text x="${p.x + 27}" y="${p.y + 5}" font-size="${f}" fill="#000" stroke="none">X</text><text x="${p.x - 4}" y="${p.y + 39}" font-size="${f}" fill="#000" stroke="none">Y</text><text data-rotulo="true" x="${p.x}" y="${p.y - 43}" font-size="${f}" fill="#000" stroke="none">O (0, 0)</text></g>`;
  }
  function tiradores() {
    if (soloLectura || !seleccionado) return '';
    const asas = herramienta !== 'dibujar'; // Dibujando, el dedo siempre dibuja.
    const e = actual(), p = seleccionado === 'origen' ? proyectar(estado.origen.x, estado.origen.y) : e && proyectar(e.x + estado.origen.x, e.y + estado.origen.y);
    if (!p) return '';
    const handle = (x, y, nombre) => `<g data-tirador="${nombre}" data-elemento="${escapar(seleccionado)}"><rect x="${x - 24}" y="${y - 24}" width="48" height="48" fill="transparent"/><circle cx="${x}" cy="${y}" r="7" fill="#fff" stroke="#000" stroke-width="2"/></g>`;
    if (e && CAJAS.includes(e.tipo)) {
      const w = e.ancho * camara.escala, h = e.largo * camara.escala;
      return `<rect x="${p.x - 4}" y="${p.y - 4}" width="${w + 8}" height="${h + 8}" fill="none" stroke="#000" stroke-dasharray="3 3"/>` + (!asas ? '' : handle(p.x, p.y, 'no') + handle(p.x + w, p.y, 'ne') + handle(p.x, p.y + h, 'so') + handle(p.x + w, p.y + h, 'se'));
    }
    if (e?.tipo === 'poligono') {
      const v = e.puntos.map(q => ({ x: p.x + q.x * camara.escala, y: p.y + q.y * camara.escala }));
      return `<path d="M${v.map(q => `${q.x} ${q.y}`).join('L')}Z" fill="none" stroke="#000" stroke-width="8" stroke-opacity=".18" pointer-events="none"/>` + (asas ? v.map((q, i) => handle(q.x, q.y, 'v' + i)).join('') : '');
    }
    if (e && LINEAS.includes(e.tipo)) {
      const fx = p.x + e.ancho * camara.escala, fy = p.y + e.largo * camara.escala;
      return `<path d="M${p.x} ${p.y}L${fx} ${fy}" fill="none" stroke="#000" stroke-width="10" stroke-opacity=".18" pointer-events="none"/>` + (asas ? handle(p.x, p.y, 'inicio') + handle(fx, fy, 'fin') : '');
    }
    let s = `<circle cx="${p.x}" cy="${p.y}" r="23" fill="none" stroke="#000" stroke-dasharray="3 3"/>`;
    if (asas && e && GIRABLES.includes(e.tipo)) {
      const a = (e.angulo || 0) * Math.PI / 180;
      s += handle(p.x + Math.sin(a) * 61, p.y - Math.cos(a) * 61, 'giro');
    }
    return s;
  }
  function escena() {
    if (destruido) return;
    svg.setAttribute('viewBox', `0 0 ${anchoVista} ${altoVista}`);
    const o = proyectar(estado.origen.x, estado.origen.y), paso = camara.escala * (camara.escala >= 70 ? .1 : 1);
    // Lo grande debajo: un recinto dibujado después no tapa al tacto lo que tiene dentro.
    const area = e => e.puntos ? Math.max(...e.puntos.map(q => q.x)) * Math.max(...e.puntos.map(q => q.y)) : CAJAS.includes(e.tipo) ? e.ancho * e.largo : 0;
    const orden = [...estado.elementos].sort((a, b) => area(b) - area(a));
    // Solo el fondo usa un patrón; el documento exportado nunca contiene rejilla.
    svg.innerHTML = `<defs><pattern id="${idRejilla}" x="${o.x}" y="${o.y}" width="${paso}" height="${paso}" patternUnits="userSpaceOnUse"><path d="M${paso} 0H0V${paso}" fill="none" stroke="#e2e2e2" stroke-width=".7"/></pattern></defs><rect width="100%" height="100%" fill="#fff"/>${(soloLectura ? rejillaLectura : estado.rejilla) ? `<rect width="100%" height="100%" fill="url(#${idRejilla})"/>` : ''}<g font-family="Manrope, sans-serif">${orden.map(e => dibujar(e, proyectar, camara.escala)).join('')}${dibujarOrigen(proyectar)}${tiradores()}</g>`;
  }
  function pintarContexto() {
    const listaFuentes = sigla => `<div class="cq-fuentes" role="group" aria-label="Qué fuente es">${catalogo.map((f, i) => `<button type="button" class="btn btn-tonal" data-fuente="${i}" aria-pressed="${f.sigla === sigla}"><strong>${escapar(f.sigla)}</strong><span>${escapar(f.nombre)}</span></button>`).join('')}</div>`;
    if (!soloLectura && herramienta === 'fuente') { contexto.hidden = false; contexto.innerHTML = listaFuentes(proxima?.sigla); return; }
    const e = actual(), visible = !soloLectura && (e || seleccionado === 'origen') && ['seleccionar', 'dibujar'].includes(herramienta);
    contexto.hidden = !visible;
    if (!visible) { contexto.textContent = ''; return; }
    const tipos = e && CONVERTIBLES.find(t => t.includes(e.tipo));
    const nombre = !e ? 'Origen' : prefijos[e.tipo] || e.tipo === 'fuente' ? `${CORTOS[e.tipo]} ${e.rotulo}` : CORTOS[e.tipo];
    const pendiente = e && POSICIONES.includes(e.tipo) && e.propuesta;
    const corrido = contexto.querySelector('.cq-fuentes')?.scrollLeft || 0;
    contexto.innerHTML = `<div class="cq-contexto-fila"><p><strong>${escapar(pendiente ? e.rotulo : nombre)}</strong><span>${pendiente ? 'Sin confirmar' : e ? escapar(medida(e)) : ''}</span></p>
      ${pendiente ? '<button type="button" class="btn btn-filled" data-accion="confirmar">Confirmar</button>' : ''}
      <button type="button" class="btn btn-tonal" data-accion="editar">${!e ? 'Nombre' : medida(e) ? 'Medidas' : 'Editar'}</button>
      ${e ? `<button type="button" class="icon-btn icon-outlined" data-accion="borrar" aria-label="Borrar ${escapar(nombre)}">${ICONOS.borrar}</button>` : ''}</div>
      ${e?.tipo === 'fuente' ? listaFuentes(e.rotulo) : ''}
      ${tipos ? `<div class="cq-tipos" role="group" aria-label="Cambiar tipo de elemento">${tipos.map(t => `<button type="button" class="btn btn-tonal" data-convertir="${t}" aria-pressed="${t === e.tipo}">${t === 'suelo' ? 'Suelo' : CORTOS[t]}</button>`).join('')}</div>` : ''}
      ${e && esRecinto(e) && roles.length ? `<div class="cq-tipos" role="group" aria-label="Papel del recinto en el ensayo">${roles.map(r => `<button type="button" class="btn btn-tonal" data-papel="${r}" aria-pressed="${e.papel === r}">${r === 'emisor' ? 'Emisor' : 'Receptor'}</button>`).join('')}</div>` : ''}`;
    if (e?.tipo === 'fuente') verFuente(corrido);
  }
  /** La fila de fuentes se desplaza de lado: deja a la vista la elegida. */
  function verFuente(corrido) {
    const fila = contexto.querySelector('.cq-fuentes'), elegida = fila?.querySelector('[aria-pressed="true"]');
    if (!elegida) return;
    fila.scrollLeft = corrido; const a = fila.getBoundingClientRect(), b = elegida.getBoundingClientRect();
    if (b.left < a.left || b.right > a.right) fila.scrollLeft += b.left - a.left;
  }
  /** Marca el recinto y abre la hoja para colocar. Solo hay un emisor y un receptor. */
  function darPapel(papel) {
    cambiar(() => { const e = actual(); for (const o of estado.elementos) if (o !== e && o.papel === papel) delete o.papel; e.papel = papel; });
    abrirHoja('reparto');
  }
  const alturaRecinto = papel => { const h = numero(ensayo?.[papel]?.altura ?? ''); return Number.isFinite(h) && h > 0 ? h : null; };
  const techoMicros = papel => { const h = alturaRecinto(papel); return h === null ? null : redondear(h - (reparto(ensayo.tipo, papel).techo || DISTANCIAS.microPared)); };
  function pintarReparto() {
    const hoja = raiz.querySelector('.cq-reparto'), e = actual(), plan = e && reparto(ensayo?.tipo, e.papel);
    if (!plan) { hoja.textContent = ''; return; }
    const techo = techoMicros(e.papel), z = techo === null ? 1.5 : Math.max(DISTANCIAS.microPared, Math.min(1.5, techo)), que = [plan.altavoz ? `${plan.altavoz} altavoces` : '', plan.martillos ? `${plan.martillos} posiciones de la máquina` : ''].filter(Boolean).join('');
    hoja.innerHTML = `${cabecera(`${escapar(e.rotulo || CORTOS[e.tipo])} · ${e.papel}`)}
      ${plan.micros ? `<div class="${plan.altavoz ? 'g2' : ''}">${campo('Altura micrófonos (m)', 'z-micro', z, true)}${plan.altavoz ? campo('Altura altavoces (m)', 'z-altavoz', '', true) : ''}</div>` : ''}
      <div class="cq-rejilla">${plan.micros ? [5, 10].map(n => `<button type="button" class="btn btn-filled" data-colocar="${n}">${n} micrófonos</button>`).join('') : `<button type="button" class="btn btn-filled cq-ancho" data-colocar="0">Colocar ${que}</button>`}</div>
      <p class="caption">${plan.micros && que ? `Pone también ${que}. ` : ''}Salen en discontinuo, sin confirmar. En la visita, mueve cada uno a su sitio real o confírmalo.</p>
      <p class="cq-error caption" role="alert"></p>
      <button type="button" class="btn btn-outlined" data-accion="quitar-papel">Ya no es ${e.papel}</button>`;
  }
  function colocar(micros) {
    const hoja = raiz.querySelector('.cq-reparto'), e = actual(), error = hoja.querySelector('.cq-error'), plan = e && reparto(ensayo.tipo, e.papel);
    if (!plan) return;
    const leer = clave => { const i = hoja.querySelector(`[data-campo="${clave}"]`); return !i || i.value.trim() === '' ? undefined : numero(i.value); };
    const z = { microfono: leer('z-micro'), altavoz: leer('z-altavoz'), martillos: 0 };
    if ([z.microfono, z.altavoz].some(n => n !== undefined && !(n >= 0 && n < 100))) { error.textContent = 'Escribe una altura válida (puedes usar coma decimal).'; return; }
    const r = proponer(estado.elementos, e, ensayo.tipo, micros), faltan = POSICIONES.filter(t => r.totales[t] < r.pedidos[t]);
    cambiar(() => {
      estado.elementos = estado.elementos.filter(o => !r.quitar.includes(o.id));
      const usados = new Set(estado.elementos.filter(o => recintoDe(estado.elementos, o) === e).map(o => o.rotulo));
      for (const p of r.poner) {
        // La numeración empieza de nuevo en cada recinto, como en la hoja de registros.
        let n = 1; while (usados.has(prefijos[p.tipo] + n)) n++;
        const rotulo = prefijos[p.tipo] + n, nueva = { ...nuevo(p.tipo, p), x: p.x, y: p.y, rotulo, propuesta: true };
        delete nueva.z; if (z[p.tipo] !== undefined) nueva.z = z[p.tipo];
        usados.add(rotulo); estado.elementos.push(nueva);
      }
      seleccionado = null;
    });
    abrirHoja(null);
    // Se acerca al recinto: en uno pequeño, con todo el plano a la vista los símbolos se pisan.
    const pts = contorno(e), xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    ajustar({ x: Math.min(...xs) + estado.origen.x, y: Math.min(...ys) + estado.origen.y, ancho: Math.max(...xs) - Math.min(...xs), largo: Math.max(...ys) - Math.min(...ys) });
    const nombres = { microfono: 'micrófonos', altavoz: 'altavoces', martillos: 'posiciones de la máquina' }, techo = plan.micros ? techoMicros(e.papel) : null;
    const suelo = plan.micros && z.microfono !== undefined && z.microfono < DISTANCIAS.microPared - 1e-6;
    avisar(faltan.length ? `Con esas distancias solo caben ${faltan.map(t => `${r.totales[t]} de ${r.pedidos[t]} ${nombres[t]}`).join(' y ')}` : techo !== null && z.microfono > techo + 1e-6 ? `Colocados, pero a ${metros(z.microfono)} quedan demasiado cerca del techo` : suelo ? `Colocados, pero a ${metros(z.microfono)} quedan demasiado cerca del suelo` : 'Colocados sin confirmar', !!faltan.length);
  }
  function confirmar(ids) { cambiar(() => { for (const e of estado.elementos) if (ids.includes(e.id)) delete e.propuesta; }); }
  function pintarTabla() {
    const grupos = tablaPosiciones(estado), n = sinConfirmar(estado);
    raiz.querySelector('.cq-tabla').innerHTML = `${cabecera('Tabla XYZ')}
      ${grupos.length ? '' : '<p class="caption">Aún no hay micrófonos ni altavoces en este croquis.</p>'}
      ${grupos.map(g => `<table><caption>${escapar(g.titulo)}<span>Metros desde ${g.ref.nombre}</span></caption><thead><tr><th scope="col">Punto</th><th scope="col">X</th><th scope="col">Y</th><th scope="col">Z</th><th scope="col"><span class="cq-oculto">Estado</span></th></tr></thead><tbody>${g.filas.map(f => `<tr><th scope="row">${escapar(f.rotulo)}</th><td>${f.x}</td><td>${f.y}</td><td>${f.z || '-'}</td><td>${f.confirmada ? 'Confirmado' : soloLectura ? 'Sin confirmar' : `<button type="button" class="btn btn-tonal" data-confirmar="${escapar(f.id)}" aria-label="Confirmar ${escapar(f.rotulo)}">Confirmar</button>`}</td></tr>`).join('')}</tbody></table>`).join('')}
      ${n && !soloLectura ? `<button type="button" class="btn btn-outlined" data-accion="confirmar-todos">Confirmar ${n === 1 ? 'el que falta' : `los ${n} que faltan`}</button>` : ''}`;
  }
  function propiedades() {
    pintarContexto();
    const e = actual();
    if (soloLectura) return;
    if (seleccionado === 'origen') {
      panel.innerHTML = `${cabecera('Origen de coordenadas')}${campo('Referencia del origen', 'nombre-origen', estado.origen.nombre)}<p class="caption">Arrastra O o toca su nueva posición. El dibujo no se mueve; sus coordenadas se recalculan.</p>`;
      return;
    }
    if (!e) { panel.textContent = ''; if (hoja === 'panel') abrirHoja(null, false); return; }
    const xy = campo('X (m)', 'x', e.x, true) + campo('Y (m)', 'y', e.y, true) + (POSICIONES.includes(e.tipo) ? campo('Z (m)', 'z', e.z ?? '', true) : '');
    let extra = '';
    if (CAJAS.includes(e.tipo)) extra += `<div class="g2">${campo('Ancho (m)', 'ancho', e.ancho, true)}${campo('Largo (m)', 'largo', e.largo, true)}</div>`;
    if (e.tipo === 'poligono') extra += `<div class="g2">${e.puntos.map((p, i) => { const q = e.puntos[(i + 1) % e.puntos.length]; return campo(`Lado ${i + 1} (m)`, `lado-${i}`, redondear(Math.hypot(q.x - p.x, q.y - p.y)), true); }).join('')}</div>`;
    if (LINEAS.includes(e.tipo)) extra += `${e.tipo === 'cota' ? '' : campo('Longitud (m)', 'longitud', redondear(Math.hypot(e.ancho, e.largo)), true)}<div class="g2">${campo('ΔX (m)', 'ancho', e.ancho, true)}${campo('ΔY (m)', 'largo', e.largo, true)}</div>`;
    if (['puerta', 'ventana'].includes(e.tipo)) extra += campo('Ancho (m)', 'ancho', e.ancho, true);
    if (e.tipo === 'cota') extra += campo('Valor de cota (m)', 'valor', e.valor ?? '', true, `placeholder="${escapar(metros(Math.hypot(e.ancho, e.largo)))} · auto"`) + '<p class="caption">Vacío: longitud de la línea. Puedes anotar otro valor medido.</p>';
    if (GIRABLES.includes(e.tipo)) extra += campo(e.tipo === 'viento' ? 'Dirección del viento (° hacia)' : 'Giro (° horario)', 'angulo', e.angulo || 0, true) + (['norte', 'viento'].includes(e.tipo) ? '<p class="caption">0° hacia arriba · 90° derecha · 180° abajo · 270° izquierda.</p>' : '');
    if (e.tipo === 'fuente') extra += campo('Descripción para leyenda', 'descripcion', e.descripcion || '');
    if (e.tipo === 'norte') extra += `<label class="cq-check"><input type="checkbox" data-confirmar-norte ${e.propuesta === false ? 'checked' : ''}>Orientación confirmada en visita</label>`;
    panel.innerHTML = `${cabecera(escapar(`${CORTOS[e.tipo]}${prefijos[e.tipo] || e.tipo === 'fuente' ? ' ' + e.rotulo : ''}`))}${campo(e.tipo === 'fuente' ? 'Sigla' : 'Rótulo', 'rotulo', e.rotulo || '')}${extra}<div class="${POSICIONES.includes(e.tipo) ? 'g3' : 'g2'}">${xy}</div><p class="cq-error caption" role="alert" data-error-campo></p>`;
  }
  function editarCampo(clave) {
    abrirHoja('panel');
    const input = panel.querySelector(`[data-campo="${clave}"]`);
    if (input) { input.focus(); input.select(); }
  }
  function pintar() {
    escena(); propiedades();
    actualizarControles();
  }
  const actualizarVacio = () => { raiz.querySelector('.cq-vacio').hidden = soloLectura || herramienta !== 'dibujar' || !vacio(); };
  function actualizarControles() {
    raiz.querySelector('[data-accion="deshacer"]').disabled = soloLectura || !historial.length;
    raiz.querySelector('[data-accion="rehacer"]').disabled = soloLectura || !futuro.length;
    raiz.querySelectorAll('[data-herramienta]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.herramienta === herramienta)));
    raiz.querySelectorAll('[data-ajuste="rejilla"]').forEach(i => { i.checked = soloLectura ? rejillaLectura : !!estado.rejilla; });
    raiz.querySelector('[data-ajuste="iman"]').checked = !!estado.iman;
    actualizarVacio();
    if (soloLectura) avisar('Solo lectura', true);
    else if (herramienta === 'origen') avisar('Toca la nueva posición del origen', true);
    else if (NOMBRES[herramienta]) avisar(LINEAS.includes(herramienta) ? `${CORTOS[herramienta]}: arrastra de punta a punta` : `${CORTOS[herramienta]}: toca donde va`, true);
    else avisar('');
  }
  function deshacer(rehacer = false) {
    if (soloLectura) return;
    const desde = rehacer ? futuro : historial, hacia = rehacer ? historial : futuro;
    if (!desde.length) return;
    hacia.push(copiar(estado)); estado = desde.pop(); seleccionado = null; pintar(); notificar();
  }
  escuchar(raiz, 'click', ev => {
    const boton = ev.target.closest('button'); if (!boton || !raiz.contains(boton)) return;
    if (boton.dataset.fuente) {
      const f = catalogo[Number(boton.dataset.fuente)];
      if (herramienta === 'fuente') { proxima = f; pintarContexto(); } else cambiar(() => { const e = actual(); if (e?.tipo === 'fuente') { e.rotulo = f.sigla; e.descripcion = f.nombre; } });
      contexto.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true }); return;
    }
    if (boton.dataset.papel) { darPapel(boton.dataset.papel); return; }
    if (boton.dataset.colocar) { colocar(Number(boton.dataset.colocar)); return; }
    if (boton.dataset.confirmar) { confirmar([boton.dataset.confirmar]); pintarTabla(); (raiz.querySelector('.cq-tabla [data-confirmar]') || raiz.querySelector('.cq-tabla h2')).focus({ preventScroll: true }); return; }
    if (boton.dataset.convertir) { convertir(boton.dataset.convertir); contexto.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true }); return; }
    if (boton.dataset.herramienta) { elegir(boton.dataset.herramienta); return; }
    const accion = boton.dataset.accion;
    if (accion === 'ajustar') ajustar();
    if (accion === 'deshacer') deshacer();
    if (accion === 'rehacer') deshacer(true);
    if (accion === 'mas' || accion === 'menos') { camara.escala = Math.max(.05, Math.min(1200, camara.escala * (accion === 'mas' ? 1.4 : 1 / 1.4))); escena(); }
    if (accion === 'herramientas') abrirHoja(hoja === 'mas' ? null : 'mas');
    if (accion === 'plantillas') abrirHoja('plantillas');
    if (accion === 'tabla') abrirHoja('tabla');
    if (accion === 'confirmar') { confirmar([seleccionado]); svg.focus({ preventScroll: true }); }
    if (accion === 'confirmar-todos') { confirmar(estado.elementos.filter(e => POSICIONES.includes(e.tipo)).map(e => e.id)); pintarTabla(); raiz.querySelector('.cq-tabla h2').focus({ preventScroll: true }); }
    if (accion === 'quitar-papel') { cambiar(() => { delete actual()?.papel; }); abrirHoja(null); }
    if (accion === 'editar') abrirHoja('panel');
    if (accion === 'cerrar-hoja') abrirHoja(null);
    if (accion === 'borrar') cambiar(() => { estado.elementos = estado.elementos.filter(e => e.id !== seleccionado); seleccionado = null; });
  });
  escuchar(raiz.querySelector('.cq-plantillas'), 'submit', ev => {
    ev.preventDefault(); const form = ev.currentTarget;
    const ancho = numero(form.elements.ancho.value), largo = numero(form.elements.largo.value);
    if (!Number.isFinite(ancho) || !Number.isFinite(largo) || ancho <= 0 || largo <= 0) { form.querySelector('.cq-error').textContent = 'Indica ancho y largo positivos en metros.'; return; }
    cambiar(() => { estado = dimensionarPlantilla(form.elements.plantilla.value, ancho, largo); seleccionado = null; herramienta = 'seleccionar'; });
    form.querySelector('.cq-error').textContent = ''; abrirHoja(null, false); ajustar();
  });
  escuchar(raiz, 'change', ev => {
    const input = ev.target;
    if (input.dataset.ajuste) {
      if (soloLectura) { if (input.dataset.ajuste === 'rejilla') { rejillaLectura = input.checked; escena(); } return; }
      cambiar(() => { estado[input.dataset.ajuste] = input.checked; }); return;
    }
    if (soloLectura || !panel.contains(input)) return;
    if (input.hasAttribute('data-confirmar-norte')) { cambiar(() => { actual().propuesta = !input.checked; }, true); return; }
    const clave = input.dataset.campo;
    if (!clave) return;
    if (clave === 'nombre-origen') { cambiar(() => { estado.origen.nombre = input.value.trim() || 'Origen indicado en plano'; }, true); return; }
    const e = actual(); if (!e) return;
    const numerico = input.inputMode === 'decimal';
    const valor = numerico ? (['valor', 'z'].includes(clave) && input.value.trim() === '' ? '' : numero(input.value)) : input.value;
    if (numerico && valor !== '' && (!Number.isFinite(valor) || ((['ancho', 'largo', 'longitud'].includes(clave) || clave.startsWith('lado-')) && (!LINEAS.includes(e.tipo) || clave === 'longitud') && valor <= 0))) {
      input.setAttribute('aria-invalid', 'true'); panel.querySelector('[data-error-campo]').textContent = 'Escribe una medida válida (puedes usar coma decimal).'; return;
    }
    input.removeAttribute('aria-invalid'); panel.querySelector('[data-error-campo]').textContent = '';
    if (clave.startsWith('lado-')) {
      cambiar(() => { fijarLado(e, Number(clave.slice(5)), valor); apartarNorte(); }, true);
      // El lado opuesto también cambia: refrescar todos sin cerrar el panel.
      e.puntos.forEach((p, i) => { const q = e.puntos[(i + 1) % e.puntos.length]; panel.querySelector(`[data-campo="lado-${i}"]`).value = String(redondear(Math.hypot(q.x - p.x, q.y - p.y))).replace('.', ','); });
    } else if (clave === 'longitud') {
      const d = Math.hypot(e.ancho, e.largo) || 1;
      cambiar(() => { e.ancho = redondear(e.ancho / d * valor); e.largo = redondear(e.largo / d * valor); }, true);
      for (const k of ['ancho', 'largo']) panel.querySelector(`[data-campo="${k}"]`).value = String(e[k]).replace('.', ',');
    } else cambiar(() => { if (CAJAS.includes(e.tipo) && ['ancho', 'largo'].includes(clave)) fijarCaja(e, clave, valor); else if (clave === 'z' && valor === '') delete e.z; else e[clave] = valor; if (POSICIONES.includes(e.tipo) && ['x', 'y'].includes(clave)) delete e.propuesta; }, true);
    if (numerico) encajar();
    if (clave === 'rotulo' && (prefijos[e.tipo] || e.tipo === 'fuente')) panel.querySelector('h2').textContent = `${CORTOS[e.tipo]} ${e.rotulo}`;
  });

  const posicion = ev => { const b = svg.getBoundingClientRect(); return { x: (ev.clientX - b.left) * anchoVista / b.width, y: (ev.clientY - b.top) * altoVista / b.height }; };
  /** Endereza el final de una línea si va casi horizontal o vertical. */
  const recto = (a, b) => { const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y); return dy < dx * .2 ? { x: b.x, y: a.y } : dx < dy * .2 ? { x: a.x, y: b.y } : b; };
  const media = () => { const [a, b] = [...punteros.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distancia: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)) }; };
  let guiaTrazo = null;
  function pintarTrazo(pts) {
    if (!guiaTrazo?.isConnected) { guiaTrazo = document.createElementNS(NS, 'path'); guiaTrazo.setAttribute('class', 'cq-trazo'); svg.append(guiaTrazo); }
    guiaTrazo.setAttribute('d', 'M' + pts.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L'));
  }
  const borrarTrazo = () => { guiaTrazo?.remove(); guiaTrazo = null; };
  escuchar(svg, 'pointerdown', ev => {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    delete raiz.dataset.teclado; svg.focus({ preventScroll: true }); svg.setPointerCapture(ev.pointerId);
    if (hoja) abrirHoja(null, false);
    const p = posicion(ev); punteros.set(ev.pointerId, p);
    if (punteros.size === 2) {
      if (gesto?.antes) estado = copiar(gesto.antes);
      borrarTrazo(); gesto = null; multiples = true; pinza = { ...media(), camara: { ...camara } }; pintar(); return;
    }
    if (punteros.size !== 1 || multiples) return;
    const id = ev.target.closest('[data-elemento]')?.dataset.elemento, handle = ev.target.closest('[data-tirador]')?.dataset.tirador;
    const e = estado.elementos.find(e => e.id === id), ya = !!id && id === seleccionado;
    gesto = { puntero: ev.pointerId, inicio: p, movido: false, id, handle, ya, rotulo: !!ev.target.closest('[data-rotulo]'), medida: ev.target.closest('[data-medida]')?.dataset.medida, antes: copiar(estado), camara: { ...camara } };
    if (soloLectura) return;
    if (herramienta === 'dibujar') gesto.trazo = [p];
    // Un recinto solo se arrastra si ya está elegido; si no, el gesto desplaza el plano.
    gesto.arrastra = !!id && (!!handle || ya || !['recinto', 'poligono'].includes(e?.tipo));
    if (herramienta === 'seleccionar' && gesto.arrastra && !ya) { seleccionado = id; pintar(); }
  });
  escuchar(svg, 'pointermove', ev => {
    if (!punteros.has(ev.pointerId)) return;
    const p = posicion(ev); punteros.set(ev.pointerId, p);
    if (pinza && punteros.size >= 2) {
      const m = media(), c = pinza.camara;
      const escala = Math.max(.05, Math.min(1200, c.escala * m.distancia / pinza.distancia));
      camara = { escala, x: c.x + (pinza.x - anchoVista / 2) / c.escala - (m.x - anchoVista / 2) / escala, y: c.y + (pinza.y - altoVista / 2) / c.escala - (m.y - altoVista / 2) / escala }; escena(); return;
    }
    if (!gesto || multiples || gesto.puntero !== ev.pointerId) return;
    const g = gesto; if (Math.hypot(p.x - g.inicio.x, p.y - g.inicio.y) > 5) g.movido = true;
    if (!g.movido) return;
    const dx = (p.x - g.inicio.x) / camara.escala, dy = (p.y - g.inicio.y) / camara.escala;
    if (g.trazo) {
      for (const c of ev.getCoalescedEvents?.() ?? []) g.trazo.push(posicion(c));
      g.trazo.push(p); pintarTrazo(g.trazo); raiz.querySelector('.cq-vacio').hidden = true; return;
    }
    if (soloLectura || (herramienta === 'seleccionar' && !g.arrastra)) {
      g.pan = true; camara.x = g.camara.x - dx; camara.y = g.camara.y - dy; escena(); return;
    }
    if (LINEAS.includes(herramienta)) { pintarTrazo([g.inicio, recto(g.inicio, p)]); return; }
    if (CAJAS.includes(herramienta)) { const a = g.inicio; pintarTrazo([a, { x: p.x, y: a.y }, p, { x: a.x, y: p.y }, a]); return; }
    if (!['seleccionar', 'origen'].includes(herramienta)) return;
    if (g.id === 'origen' || herramienta === 'origen') {
      estado = copiar(g.antes); moverOrigen(iman(g.antes.origen.x + dx), iman(g.antes.origen.y + dy)); escena(); return;
    }
    const e = estado.elementos.find(e => e.id === g.id), original = g.antes.elementos.find(e => e.id === g.id);
    if (!e || !original) return;
    if (g.handle === 'giro') {
      const centro = proyectar(e.x + estado.origen.x, e.y + estado.origen.y);
      e.angulo = redondear((Math.atan2(p.x - centro.x, centro.y - p.y) * 180 / Math.PI + 360) % 360);
    } else if (e.tipo === 'poligono' && g.handle) {
      const i = Number(g.handle.slice(1)), n = e.puntos.length, q = original.puntos[i];
      let x = iman(q.x + dx), y = iman(q.y + dy);
      for (const v of [original.puntos[(i + 1) % n], original.puntos[(i - 1 + n) % n]]) { if (Math.abs(v.x - x) * camara.escala < 8) x = v.x; if (Math.abs(v.y - y) * camara.escala < 8) y = v.y; }
      e.puntos[i] = { x, y };
    } else if (g.handle && CAJAS.includes(e.tipo)) {
      let x1 = original.x, y1 = original.y, x2 = x1 + original.ancho, y2 = y1 + original.largo;
      if (g.handle.includes('o')) x1 = Math.min(iman(original.x + dx), x2 - .1);
      if (g.handle.includes('e')) x2 = Math.max(iman(original.x + original.ancho + dx), x1 + .1);
      if (g.handle.includes('n')) y1 = Math.min(iman(original.y + dy), y2 - .1);
      if (g.handle.includes('s')) y2 = Math.max(iman(original.y + original.largo + dy), y1 + .1);
      Object.assign(e, { x: redondear(x1), y: redondear(y1), ancho: redondear(x2 - x1), largo: redondear(y2 - y1) });
    } else if (g.handle === 'fin') {
      e.ancho = iman(original.ancho + dx); e.largo = iman(original.largo + dy);
    } else if (g.handle === 'inicio') {
      e.x = iman(original.x + dx); e.y = iman(original.y + dy);
      e.ancho = redondear(original.x + original.ancho - e.x); e.largo = redondear(original.y + original.largo - e.y);
    } else { e.x = iman(original.x + dx); e.y = iman(original.y + dy); }
    escena();
  });
  function terminar(ev, cancelar = false) {
    if (!punteros.has(ev.pointerId)) return;
    punteros.delete(ev.pointerId);
    if (svg.hasPointerCapture(ev.pointerId)) svg.releasePointerCapture(ev.pointerId);
    if (multiples) { if (!punteros.size) { multiples = false; pinza = null; gesto = null; } return; }
    const g = gesto; gesto = null; borrarTrazo(); if (!g) return;
    if (cancelar) { estado = g.antes; pintar(); return; }
    if (g.pan) return;
    const fin = posicion(ev), p = relativo(fin);
    if (g.trazo && g.movido) {
      g.trazo.push(fin); const f = reconocer(g.trazo);
      if (f?.tipo !== 'toque') { colocarForma(f); if (!f) actualizarVacio(); return; }
    } else if (g.movido && (LINEAS.includes(herramienta) || CAJAS.includes(herramienta))) {
      const tipo = herramienta, a = relativo(g.inicio), b = relativo(recto(g.inicio, fin));
      cambiar(() => {
        if (LINEAS.includes(tipo)) agregarLinea(tipo, a, b);
        else agregarCaja(tipo, { x: Math.min(a.x, p.x), y: Math.min(a.y, p.y) }, Math.abs(p.x - a.x), Math.abs(p.y - a.y));
        herramienta = 'seleccionar';
      });
      return;
    } else if (g.movido) {
      // Moverla a su sitio es confirmarla.
      const e = herramienta === 'seleccionar' && estado.elementos.find(e => e.id === g.id), confirma = e && POSICIONES.includes(e.tipo) && e.propuesta;
      if (confirma) delete e.propuesta;
      recordar(g.antes); propiedades(); if (confirma) avisar(`${e.rotulo} confirmado aquí`); return;
    }
    if (soloLectura) return;
    if (herramienta === 'origen') { cambiar(() => { moverOrigen(iman(p.x + estado.origen.x), iman(p.y + estado.origen.y)); seleccionado = 'origen'; herramienta = 'seleccionar'; }); return; }
    if (NOMBRES[herramienta]) { cambiar(() => { agregar(herramienta, p); herramienta = 'seleccionar'; }); return; }
    seleccionado = g.id || null; pintar();
    if (g.medida && g.id) editarCampo(g.medida);
    else if (g.rotulo && g.ya) editarCampo(g.id === 'origen' ? 'nombre-origen' : 'rotulo');
  }
  // Sin esto Chrome trata el trazo como un desplazamiento: descarta el toque siguiente
  // y su ratón simulado quita el foco al campo recién abierto.
  escuchar(svg, 'touchstart', ev => ev.preventDefault(), { passive: false });
  escuchar(svg, 'pointerup', ev => terminar(ev));
  escuchar(svg, 'pointercancel', ev => terminar(ev, true));
  escuchar(svg, 'lostpointercapture', ev => { if (punteros.has(ev.pointerId)) terminar(ev, true); });
  escuchar(raiz, 'keydown', ev => {
    raiz.dataset.teclado = '1';
    if (ev.key === 'Escape') { ev.preventDefault(); if (hoja) abrirHoja(null); else elegir('seleccionar'); }
    if (ev.target !== svg) return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); deshacer(ev.shiftKey); }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && actual()) { ev.preventDefault(); cambiar(() => { estado.elementos = estado.elementos.filter(e => e.id !== seleccionado); seleccionado = null; }); }
  });
  let medido = false;
  const observador = new ResizeObserver(() => {
    const b = svg.getBoundingClientRect(), w = Math.max(100, b.width), h = Math.max(100, b.height), reencuadrar = !medido || Math.abs(w - anchoVista) > 1;
    // Si solo cambia el alto (barra del navegador), el plano no salta.
    if (!reencuadrar) camara.y -= (altoVista - h) / 2 / camara.escala;
    anchoVista = w; altoVista = h; medido = true;
    if (reencuadrar) ajustar(); else escena();
  });
  anchoVista = 360; altoVista = 640; pintar(); ajustar(); observador.observe(svg);
  // El teclado de Android tapa lo que está pegado abajo: la hoja sube con él.
  if (completo && window.visualViewport) {
    const teclado = () => raiz.style.setProperty('--cq-teclado', `${Math.max(0, Math.round(innerHeight - visualViewport.height - visualViewport.offsetTop))}px`);
    escuchar(visualViewport, 'resize', teclado); escuchar(visualViewport, 'scroll', teclado); teclado();
  }

  function exportarSVG() {
    if (destruido) throw new Error('El editor está destruido.');
    const b = limites(), margen = 110, dibujoAncho = 1380, dibujoAlto = 960;
    const escala = Math.min(dibujoAncho / b.ancho, dibujoAlto / b.largo, 140);
    const proy = (x, y) => ({ x: margen + (dibujoAncho - b.ancho * escala) / 2 + (x - b.x) * escala, y: margen + (y - b.y) * escala });
    const plano = estado.elementos.map(e => dibujar(e, proy, escala, true)).join('') + dibujarOrigen(proy, true);
    // Medir también textos y arcos girados: las posiciones por sí solas no
    // incluyen el vuelo de una puerta ni un rótulo que sobresale del recinto.
    const medida = document.createElementNS(NS, 'svg');
    medida.setAttribute('aria-hidden', 'true');
    medida.classList.add('cq-medida');
    medida.innerHTML = `<g font-family="Manrope, Arial, sans-serif">${plano}</g>`;
    raiz.append(medida);
    const caja = medida.firstElementChild.getBBox(); medida.remove();
    const factor = Math.min(1, 1400 / Math.max(1, caja.width));
    const norteSuelto = !estado.elementos.some(e => e.tipo === 'norte');
    // La hoja se ciñe al dibujo para que en el documento no salga pequeño entre márgenes.
    const ancho = Math.round(Math.max(1120, Math.min(1600, caja.width * factor + 200 + (norteSuelto ? 200 : 0))));
    const trasladarX = (ancho - caja.width * factor) / 2 - caja.x * factor;
    const trasladarY = 80 - caja.y * factor;
    const zonaAlto = Math.max(480, caja.height * factor + 160);
    const planoAjustado = `<g transform="translate(${trasladarX} ${trasladarY}) scale(${factor})">${plano}</g>`;
    const tipos = [...new Set([...estado.elementos.map(e => e.tipo === 'poligono' ? 'recinto' : e.tipo), 'norte'])];
    const fuentesPlano = estado.elementos.filter(e => e.tipo === 'fuente');
    const filas = tipos.filter(t => t !== 'fuente').map(t => ({ tipo: t, texto: NOMBRES[t] }));
    const puestas = fuentesPlano.filter((e, i) => fuentesPlano.findIndex(o => o.rotulo === e.rotulo && o.descripcion === e.descripcion) === i);
    if (puestas.length) filas.push(...puestas.map(e => ({ tipo: 'fuente', texto: `${e.rotulo} — ${e.descripcion || 'Fuente de ruido'}`, rotulo: e.rotulo })));
    if (sinConfirmar(estado)) filas.push({ tipo: 'microfono', texto: 'En discontinuo: posición sin confirmar', propuesta: true });
    // Dos columnas si todo cabe en media hoja; si hay descripciones largas, una y con líneas partidas.
    const columnas = filas.length > 3 && filas.every(f => String(f.texto).length * 10.5 < ancho / 2 - 175) ? 2 : 1, porColumna = Math.ceil(filas.length / columnas);
    const leyenda = []; let ly = zonaAlto + 100, fondo = ly;
    for (const [i, fila] of filas.entries()) {
      if (i && i % porColumna === 0) ly = zonaAlto + 100;
      const lx = i < porColumna ? 0 : ancho / 2 - 80;
      const palabras = String(fila.texto).split(/\s+/); let lineas = [''];
      for (const palabra of palabras) { if (lineas.at(-1).length + palabra.length > (ancho - 280) / 11) lineas.push(''); lineas[lineas.length - 1] += (lineas.at(-1) ? ' ' : '') + palabra; }
      const muestra = { id: 'leyenda', tipo: fila.tipo, x: 0, y: 0, rotulo: fila.tipo === 'fuente' ? fila.rotulo : '', ancho: .35, largo: CAJAS.includes(fila.tipo) ? .18 : 0, angulo: 0, valor: '', propuesta: fila.propuesta };
      // Muestras compactas: el recinto se representa como contorno sin cotas.
      if (fila.tipo === 'recinto') muestra.tipo = 'zona';
      if (fila.tipo === 'texto') muestra.rotulo = 'T';
      const y = ly;
      leyenda.push(dibujar(muestra, () => ({ x: lx + 115, y }), 65, true));
      leyenda.push(...lineas.map((s, i) => `<text x="${lx + 190}" y="${y + i * 25 + 6}" font-size="20">${escapar(s)}</text>`));
      ly += Math.max(['norte', 'viento'].includes(fila.tipo) ? 80 : 56, lineas.length * 25 + 16);
      fondo = Math.max(fondo, ly);
    }
    ly = fondo;
    const nombreOrigen = String(estado.origen.nombre || 'Origen indicado en plano');
    const altura = ly + 100;
    const norte = !norteSuelto ? '' : `<g transform="translate(${ancho - 90} 100)" stroke="#000" fill="none" stroke-width="2"><path d="M0 24V-24m-7 10 7-10 7 10"/><text x="0" y="47" fill="#000" stroke="none" text-anchor="middle" font-size="18">N*</text></g>`;
    const nortes = estado.elementos.filter(e => e.tipo === 'norte');
    const propuesta = !nortes.length || nortes.some(e => e.propuesta !== false);
    return `<svg xmlns="${NS}" width="${ancho}" height="${altura}" viewBox="0 0 ${ancho} ${altura}"><rect width="100%" height="100%" fill="#fff"/><g font-family="Manrope, Arial, sans-serif" fill="#000">${planoAjustado}${norte}<path d="M80 ${zonaAlto + 12}H${ancho - 80}" stroke="#000"/><text x="80" y="${zonaAlto + 49}" font-size="22" font-weight="700">Leyenda · medidas en metros</text>${leyenda.join('')}<text x="80" y="${ly + 12}" font-size="18">Origen O (0, 0): ${escapar(nombreOrigen.slice(0, 115))} · +X derecha · +Y abajo.</text><text x="80" y="${ly + 44}" font-size="18">${propuesta ? 'Norte: orientación pendiente de indicar en visita.' : 'Orientación del norte indicada por el técnico.'}</text></g></svg>`;
  }
  return {
    huecos: { izquierda: raiz.querySelector('.cq-hueco-izquierda'), derecha: raiz.querySelector('.cq-hueco-derecha') },
    obtenerDatos() { return copiar(estado); },
    exportarSVG,
    async exportarPNG({ ancho = 1600 } = {}) {
      if (!Number.isFinite(ancho) || ancho < 1 || ancho > 8192) throw new RangeError('El ancho debe estar entre 1 y 8192 píxeles.');
      const contenido = exportarSVG(), blob = new Blob([contenido], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      try {
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('No se ha podido dibujar el SVG.')); img.src = url; });
        const canvas = document.createElement('canvas'); canvas.width = Math.round(ancho); canvas.height = Math.round(ancho * img.naturalHeight / img.naturalWidth);
        if (canvas.height > 16384 || canvas.width * canvas.height > 100000000) throw new RangeError('Croquis demasiado grande para exportar como imagen.');
        const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Canvas no disponible.');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return await new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error('No se ha podido generar el PNG.')), 'image/png'));
      } finally { URL.revokeObjectURL(url); }
    },
    onCambio(fn) { if (typeof fn !== 'function') throw new TypeError('onCambio espera una función.'); oyentes.add(fn); return () => oyentes.delete(fn); },
    destruir() { if (destruido) return; destruido = true; clearTimeout(relojAviso); observador.disconnect(); abort.abort(); punteros.clear(); oyentes.clear(); raiz.remove(); }
  };
}
