import { validateSketch } from '../js/validate.js';
import { PLANTILLAS, dimensionarPlantilla } from './plantillas.js';
export { PLANTILLAS };

const NS = 'http://www.w3.org/2000/svg';
const ROJO = '#B42318'; // Convención técnica del croquis: fuente, no estado de interfaz.
const copiar = v => JSON.parse(JSON.stringify(v));
const escapar = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const redondear = n => Math.round(n * 10000) / 10000;
const numero = s => String(s).trim() === '' ? NaN : Number(String(s).replace(',', '.'));
const metros = n => `${Number(n.toFixed(2)).toLocaleString('es-ES', { maximumFractionDigits: 2 })} m`;
const NOMBRES = { recinto: 'Recinto', pared: 'Tabique o pared', puerta: 'Puerta', ventana: 'Ventana', zona: 'Mueble o zona', fuente: 'Fuente de ruido', microfono: 'Micrófono', altavoz: 'Altavoz', martillos: 'Máquina de martillos', cota: 'Cota', texto: 'Texto', norte: 'Norte', viento: 'Viento', particion: 'Partición común', suelo: 'Limitación del área del suelo' };
const CAJAS = ['recinto', 'zona', 'suelo'];
const LINEAS = ['pared', 'particion', 'cota'];
const GIRABLES = ['puerta', 'ventana', 'norte', 'viento'];
const prefijos = { fuente: 'F', microfono: 'P', altavoz: 'A', martillos: 'MM' };
let instancia = 0;
const icono = contenido => `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8">${contenido}</svg>`;
const ICONOS = {
  fuente: icono('<rect x="4" y="4" width="16" height="16"/><path d="M9 17V7h7M9 12h5"/>'),
  microfono: icono('<circle cx="12" cy="12" r="8"/><path d="m7 7 10 10M7 17 17 7"/>'),
  cota: icono('<path d="M3 7v10M21 7v10M3 12h18m-14-3-4 3 4 3m10-6 4 3-4 3"/>'),
  deshacer: icono('<path d="m9 4-6 6 6 6M3 10h10a7 7 0 0 1 7 7v3"/>'),
  rehacer: icono('<path d="m15 4 6 6-6 6m6-6H11a7 7 0 0 0-7 7v3"/>')
};
function campo(nombre, clave, valor, numerico = false, extra = '') {
  return `<label class="field"><span class="field-box"><span class="cq-field-content"><span class="field-label">${escapar(nombre)}</span><input data-campo="${clave}" aria-label="${escapar(nombre)}" value="${escapar(valor)}" ${numerico ? 'inputmode="decimal"' : ''} ${extra}></span></span></label>`;
}

/** Monta una instancia independiente. No modifica datos recibidos ni realiza E/S. */
export function abrirCroquis(contenedor, { datos = null, soloLectura = false } = {}) {
  if (!(contenedor instanceof Element)) throw new TypeError('Falta el contenedor del croquis.');
  let estado = copiar(datos ?? PLANTILLAS[0].datos);
  validateSketch(estado);
  if (estado?.version !== 1 || !estado.origen || !Array.isArray(estado.elementos)) throw new TypeError('Formato de croquis incompatible (se espera version: 1).');
  let seleccionado = null, herramienta = 'seleccionar', destruido = false;
  let anchoVista = 328, altoVista = 336, camara = { x: 0, y: 0, escala: 25 };
  let historial = [], futuro = [], gesto = null, pinza = null, multiples = false;
  let serial = 0;
  const idRejilla = `cq-rejilla-${++instancia}`;
  let rejillaLectura = !!estado.rejilla;
  const oyentes = new Set(), punteros = new Map(), abort = new AbortController();
  const raiz = document.createElement('section');
  raiz.className = 'cq-editor'; raiz.setAttribute('aria-label', soloLectura ? 'Croquis en solo lectura' : 'Editor de croquis');
  raiz.innerHTML = `
    <div class="cq-historial row">
      <button type="button" class="icon-btn icon-tonal" data-accion="deshacer" aria-label="Deshacer" title="Deshacer">${ICONOS.deshacer}</button>
      <button type="button" class="icon-btn icon-tonal" data-accion="rehacer" aria-label="Rehacer" title="Rehacer">${ICONOS.rehacer}</button>
      <button type="button" class="btn btn-outlined grow" data-accion="ajustar">Ajustar a pantalla</button>
    </div>
    <div class="cq-edicion" ${soloLectura ? 'hidden' : ''}>
      <div class="cq-principales" role="toolbar" aria-label="Colocación rápida">
        ${['fuente', 'microfono', 'cota'].map(t => `<button type="button" class="btn btn-tonal" data-herramienta="${t}" aria-pressed="false">${ICONOS[t]}${t === 'microfono' ? 'Micrófono' : NOMBRES[t].split(' ')[0]}</button>`).join('')}
      </div>
      <div class="row">
        <button type="button" class="btn btn-tonal grow" data-accion="plantillas" aria-expanded="false">Plantilla</button>
        <button type="button" class="btn btn-outlined grow" data-accion="herramientas" aria-expanded="false">Más elementos</button>
      </div>
      <div class="cq-mas card" hidden role="toolbar" aria-label="Más herramientas">
        ${['seleccionar', ...Object.keys(NOMBRES).filter(t => !['fuente', 'microfono', 'cota'].includes(t)), 'origen', 'desplazar'].map(t => `<button type="button" class="btn btn-tonal" data-herramienta="${t}" aria-pressed="${t === 'seleccionar'}">${NOMBRES[t] || { seleccionar: 'Seleccionar', origen: 'Mover origen', desplazar: 'Desplazar' }[t]}</button>`).join('')}
      </div>
      <form class="cq-plantillas card stack" hidden aria-label="Elegir plantilla">
        <label class="field"><span class="field-box"><span class="cq-field-content"><span class="field-label">Plantilla</span><select name="plantilla" aria-label="Tipo de plantilla">${PLANTILLAS.map(p => `<option value="${p.id}">${p.nombre}</option>`).join('')}</select></span></span></label>
        <div class="g2">${campo('Ancho (m)', 'ancho-plantilla', 10, true, 'name="ancho"')}${campo('Largo (m)', 'largo-plantilla', 8, true, 'name="largo"')}</div>
        <p class="caption">Distribución y norte propuestos: ajústalos a la visita. Sustituye el dibujo actual; puedes deshacer.</p>
        <p class="cq-error caption" role="alert"></p>
        <button type="submit" class="btn btn-filled">Usar plantilla</button>
      </form>
    </div>
    <p class="cq-indicacion caption" role="status" aria-live="polite"></p>
    <div class="cq-lienzo"><svg xmlns="${NS}" class="cq-svg" role="img" aria-label="Plano en metros; origen visible. Dos dedos para ampliar o desplazar." tabindex="0"></svg></div>
    <div class="cq-vista row wrap">
      <button type="button" class="icon-btn icon-outlined" data-accion="menos" aria-label="Alejar">−</button>
      <button type="button" class="icon-btn icon-outlined" data-accion="mas" aria-label="Acercar">+</button>
      <label class="cq-check"><input type="checkbox" data-ajuste="rejilla">Rejilla</label>
      <label class="cq-check"><input type="checkbox" data-ajuste="iman" ${soloLectura ? 'disabled' : ''}>Imán 0,1 m</label>
    </div>
    <p class="caption cq-ayuda">Dos dedos: ampliar y desplazar. Desliza fuera del plano para bajar.</p>
    <div class="cq-panel card card-filled" aria-label="Propiedades del elemento"></div>`;
  contenedor.append(raiz);
  const svg = raiz.querySelector('.cq-svg'), panel = raiz.querySelector('.cq-panel'), indicacion = raiz.querySelector('.cq-indicacion');
  const escuchar = (el, evento, fn, opciones = {}) => el.addEventListener(evento, fn, { ...opciones, signal: abort.signal });
  const actual = () => estado.elementos.find(e => e.id === seleccionado);
  const notificar = () => { for (const fn of [...oyentes]) fn(); };
  const proyectar = (x, y) => ({ x: anchoVista / 2 + (x - camara.x) * camara.escala, y: altoVista / 2 + (y - camara.y) * camara.escala });
  const relativo = p => ({ x: (p.x - anchoVista / 2) / camara.escala + camara.x - estado.origen.x, y: (p.y - altoVista / 2) / camara.escala + camara.y - estado.origen.y });
  const iman = n => redondear(estado.iman ? Math.round(n * 10) / 10 : n);
  function recordar(antes, conservarPanel = false) {
    if (JSON.stringify(antes) === JSON.stringify(estado)) return false;
    historial.push(antes); if (historial.length > 100) historial.shift(); futuro = [];
    if (conservarPanel) { escena(); actualizarControles(); } else pintar();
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
      pts.push({ x, y }, { x: x + (e.ancho || 0), y: y + (e.largo || 0) });
    }
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    return { x: Math.min(...xs), y: Math.min(...ys), ancho: Math.max(2, Math.max(...xs) - Math.min(...xs)), largo: Math.max(2, Math.max(...ys) - Math.min(...ys)) };
  }
  function ajustar() {
    const b = limites();
    camara = { x: b.x + b.ancho / 2, y: b.y + b.largo / 2, escala: Math.max(.05, Math.min((anchoVista - 110) / b.ancho, (altoVista - 120) / b.largo)) };
    escena();
  }
  function elegir(t) {
    herramienta = t; seleccionado = t === 'origen' ? 'origen' : null;
    raiz.querySelector('.cq-mas').hidden = true;
    raiz.querySelector('[data-accion="herramientas"]').setAttribute('aria-expanded', 'false');
    pintar();
  }
  function nuevo(tipo, p) {
    const prefijo = prefijos[tipo]; let rotulo = NOMBRES[tipo];
    if (prefijo) { let n = 1; while (estado.elementos.some(e => e.rotulo === prefijo + n)) n++; rotulo = prefijo + n; }
    let id; do { id = `e-${++serial}`; } while (estado.elementos.some(e => e.id === id));
    const e = { id, tipo, x: iman(p.x), y: iman(p.y), rotulo };
    if (CAJAS.includes(tipo)) Object.assign(e, { ancho: tipo === 'recinto' ? 4 : 2, largo: tipo === 'recinto' ? 3 : 1.5 });
    if (LINEAS.includes(tipo)) Object.assign(e, { ancho: 2, largo: 0 });
    if (tipo === 'cota') e.valor = '';
    if (tipo === 'microfono') e.z = 1.5;
    if (tipo === 'fuente') e.descripcion = 'Fuente de ruido';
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
    const f = informe ? 17 : 12, sw = informe ? 2 : 1.7, r = informe ? 13 : 10;
    const linea = (x1, y1, x2, y2, extra = '') => `<path d="M${x1} ${y1}L${x2} ${y2}" ${extra}/>`;
    const texto = (tx, ty, valor, extra = '') => `<text data-rotulo="true" x="${tx}" y="${ty}" font-size="${f}" fill="currentColor" stroke="${extra.includes('paint-order')?'#fff':'none'}" ${extra}>${escapar(valor)}</text>`;
    const rotuloCaja = () => {
      if (e.tipo === 'recinto') return texto(x + w / 2, y + f + 9, e.rotulo, 'text-anchor="middle"');
      if (w < 55 && h > w * 1.8) return texto(x + w / 2, y + h / 2, e.rotulo, `text-anchor="middle" dominant-baseline="middle" transform="rotate(-90 ${x + w / 2} ${y + h / 2})"`);
      const capacidad = Math.max(3, Math.floor(Math.abs(w) / (f * .6)));
      const palabras = String(e.rotulo).split(/\s+/), filas = [''];
      for (const palabra of palabras) {
        if (filas.at(-1).length && filas.at(-1).length + palabra.length + 1 > capacidad) filas.push('');
        filas[filas.length - 1] += (filas.at(-1) ? ' ' : '') + palabra;
      }
      return filas.map((fila, i) => texto(x + w / 2, y + h / 2 + (i - (filas.length - 1) / 2) * (f + 2), fila, 'text-anchor="middle" dominant-baseline="middle"')).join('');
    };
    let contenido = '', color = e.tipo === 'fuente' ? ROJO : '#000000';
    if (CAJAS.includes(e.tipo)) {
      contenido = `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" ${informe ? '' : 'fill="transparent" pointer-events="all"'} ${e.tipo === 'suelo' ? 'stroke-dasharray="7 5"' : ''}/>${rotuloCaja()}`;
      if (e.tipo === 'recinto') {
        contenido += linea(x, y - 21, x + w, y - 21) + linea(x, y - 27, x, y - 15) + linea(x + w, y - 27, x + w, y - 15) + texto(x + w / 2, y - 28, metros(e.ancho), 'text-anchor="middle"');
        contenido += linea(x - 22, y, x - 22, y + h) + linea(x - 28, y, x - 16, y) + linea(x - 28, y + h, x - 16, y + h) + texto(x - 29, y + h / 2, metros(e.largo), `text-anchor="middle" transform="rotate(-90 ${x - 29} ${y + h / 2})"`);
      }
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
      contenido = `<circle cx="${x}" cy="${y}" r="${r}" fill="${e.tipo === 'martillos' ? '#000' : '#fff'}"/>`;
      if (e.tipo === 'microfono') contenido += linea(x - r * .7, y - r * .7, x + r * .7, y + r * .7) + linea(x - r * .7, y + r * .7, x + r * .7, y - r * .7);
      contenido += texto(x + r + 6, y + 4, e.rotulo);
    } else if (['norte', 'viento'].includes(e.tipo)) {
      contenido = linea(x, y + 18, x, y - 18) + `<path d="m${x - 6} ${y - 9} 6-9 6 9"/>` + texto(x, y + 36, e.tipo === 'norte' ? 'N' : `${e.rotulo} ${Math.round(e.angulo || 0)}°`, 'text-anchor="middle"');
    } else if (e.tipo === 'texto') {
      contenido = String(e.rotulo).split('\n').map((s, i) => texto(x, y + i * (f + 3), s)).join('');
    }
    const angulo = GIRABLES.includes(e.tipo) ? (e.angulo || 0) : 0;
    let hit = informe || CAJAS.includes(e.tipo) ? '' : `<rect x="${x - 24}" y="${y - 24}" width="48" height="48" stroke="none" fill="transparent"/>`;
    if (!informe && (LINEAS.includes(e.tipo) || ['puerta', 'ventana'].includes(e.tipo))) hit += linea(x, y, x + w, y + h, 'stroke="transparent" stroke-width="44"');
    return `<g data-elemento="${escapar(e.id)}" color="${color}" stroke="currentColor" stroke-width="${sw}" fill="none" stroke-linejoin="round" transform="rotate(${Number(angulo)} ${x} ${y})">${hit}${contenido}</g>`;
  }
  function dibujarOrigen(proy, informe = false) {
    const p = proy(estado.origen.x, estado.origen.y), f = informe ? 17 : 12;
    return `<g data-elemento="origen" stroke="#000" stroke-width="1.5" fill="none">${informe ? '' : `<rect x="${p.x - 24}" y="${p.y - 24}" width="48" height="48" fill="transparent" stroke="none"/>`}<circle cx="${p.x}" cy="${p.y}" r="5"/><path d="M${p.x - 9} ${p.y}h32m-5-4 5 4-5 4M${p.x} ${p.y - 9}v32m-4-5 4 5 4-5"/><text x="${p.x + 27}" y="${p.y + 5}" font-size="${f}" fill="#000" stroke="none">X</text><text x="${p.x - 4}" y="${p.y + 39}" font-size="${f}" fill="#000" stroke="none">Y</text><text data-rotulo="true" x="${p.x}" y="${p.y - 43}" font-size="${f}" fill="#000" stroke="none">O (0, 0)</text></g>`;
  }
  function tiradores() {
    if (soloLectura || !seleccionado) return '';
    const e = actual(), p = seleccionado === 'origen' ? proyectar(estado.origen.x, estado.origen.y) : e && proyectar(e.x + estado.origen.x, e.y + estado.origen.y);
    if (!p) return '';
    const handle = (x, y, nombre) => `<g data-tirador="${nombre}" data-elemento="${escapar(seleccionado)}"><rect x="${x - 24}" y="${y - 24}" width="48" height="48" fill="transparent"/><circle cx="${x}" cy="${y}" r="7" fill="#fff" stroke="#000" stroke-width="2"/></g>`;
    if (e && CAJAS.includes(e.tipo)) {
      const w = e.ancho * camara.escala, h = e.largo * camara.escala;
      return `<rect x="${p.x - 4}" y="${p.y - 4}" width="${w + 8}" height="${h + 8}" fill="none" stroke="#000" stroke-dasharray="3 3"/>` + handle(p.x, p.y, 'no') + handle(p.x + w, p.y, 'ne') + handle(p.x, p.y + h, 'so') + handle(p.x + w, p.y + h, 'se');
    }
    if (e && LINEAS.includes(e.tipo)) return handle(p.x, p.y, 'inicio') + handle(p.x + e.ancho * camara.escala, p.y + e.largo * camara.escala, 'fin');
    let s = `<circle cx="${p.x}" cy="${p.y}" r="23" fill="none" stroke="#000" stroke-dasharray="3 3"/>`;
    if (e && GIRABLES.includes(e.tipo)) {
      const a = (e.angulo || 0) * Math.PI / 180;
      s += handle(p.x + Math.sin(a) * 61, p.y - Math.cos(a) * 61, 'giro');
    }
    return s;
  }
  function escena() {
    if (destruido) return;
    svg.setAttribute('viewBox', `0 0 ${anchoVista} ${altoVista}`);
    const o = proyectar(estado.origen.x, estado.origen.y), paso = camara.escala * (camara.escala >= 70 ? .1 : 1);
    // Solo el fondo usa un patrón; el documento exportado nunca contiene rejilla.
    svg.innerHTML = `<defs><pattern id="${idRejilla}" x="${o.x}" y="${o.y}" width="${paso}" height="${paso}" patternUnits="userSpaceOnUse"><path d="M${paso} 0H0V${paso}" fill="none" stroke="#e2e2e2" stroke-width=".7"/></pattern></defs><rect width="100%" height="100%" fill="#fff"/>${(soloLectura ? rejillaLectura : estado.rejilla) ? `<rect width="100%" height="100%" fill="url(#${idRejilla})"/>` : ''}<g font-family="Manrope, sans-serif">${estado.elementos.map(e => dibujar(e, proyectar, camara.escala)).join('')}${dibujarOrigen(proyectar)}${tiradores()}</g>`;
  }
  function propiedades() {
    const e = actual();
    if (soloLectura) {
      panel.innerHTML = `<p class="t-label">Solo lectura</p><p class="meta">Origen: ${escapar(estado.origen.nombre)} · X hacia la derecha, Y hacia abajo. Medidas en metros.</p>`;
      return;
    }
    if (seleccionado === 'origen') {
      panel.innerHTML = `<div class="stack"><h3 class="t-body"><strong>Origen de coordenadas</strong></h3>${campo('Referencia del origen', 'nombre-origen', estado.origen.nombre)}<p class="caption">Arrastra O o toca su nueva posición. El dibujo permanece en su sitio; sus coordenadas se recalculan. +X derecha · +Y abajo.</p></div>`;
      return;
    }
    if (!e) { panel.innerHTML = `<p class="meta">Toca un elemento para editarlo o arrastrarlo.</p><p class="caption">Origen: ${escapar(estado.origen.nombre)} · +X derecha · +Y abajo. Todo en metros.</p>`; return; }
    const xy = campo('X (m)', 'x', e.x, true) + campo('Y (m)', 'y', e.y, true) + (e.tipo === 'microfono' ? campo('Z (m)', 'z', e.z, true) : '');
    let extra = '';
    if (CAJAS.includes(e.tipo)) extra += `<div class="g2">${campo('Ancho (m)', 'ancho', e.ancho, true)}${campo('Largo (m)', 'largo', e.largo, true)}</div>`;
    if (LINEAS.includes(e.tipo)) extra += `<div class="g2">${campo('ΔX (m)', 'ancho', e.ancho, true)}${campo('ΔY (m)', 'largo', e.largo, true)}</div>`;
    if (['puerta', 'ventana'].includes(e.tipo)) extra += campo('Ancho (m)', 'ancho', e.ancho, true);
    if (e.tipo === 'cota') extra += campo('Valor de cota (m)', 'valor', e.valor ?? '', true, `placeholder="${escapar(metros(Math.hypot(e.ancho, e.largo)))} · auto"`) + '<p class="caption">Vacío: longitud de la línea. Puedes anotar otro valor medido.</p>';
    if (GIRABLES.includes(e.tipo)) extra += campo(e.tipo === 'viento' ? 'Dirección del viento (° hacia)' : 'Giro (° horario)', 'angulo', e.angulo || 0, true) + '<p class="caption">0° hacia arriba · 90° derecha · 180° abajo · 270° izquierda.</p>';
    if (e.tipo === 'fuente') extra += campo('Descripción para leyenda', 'descripcion', e.descripcion || '');
    if (e.tipo === 'norte') extra += `<label class="cq-check"><input type="checkbox" data-confirmar-norte ${e.propuesta === false ? 'checked' : ''}>Orientación confirmada en visita</label>`;
    panel.innerHTML = `<div class="stack"><div class="row between"><h3 class="t-body"><strong>${NOMBRES[e.tipo]} ${prefijos[e.tipo] ? escapar(e.rotulo) : ''}</strong></h3><button type="button" class="btn btn-outlined" data-accion="borrar">Borrar</button></div>${campo('Rótulo', 'rotulo', e.rotulo || '')}<div class="${e.tipo === 'microfono' ? 'g3' : 'g2'}">${xy}</div>${extra}<p class="caption" role="alert" data-error-campo></p></div>`;
  }
  function pintar() {
    escena(); propiedades();
    actualizarControles();
  }
  function actualizarControles() {
    raiz.querySelector('[data-accion="deshacer"]').disabled = soloLectura || !historial.length;
    raiz.querySelector('[data-accion="rehacer"]').disabled = soloLectura || !futuro.length;
    raiz.querySelectorAll('[data-herramienta]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.herramienta === herramienta)));
    raiz.querySelector('[data-ajuste="rejilla"]').checked = soloLectura ? rejillaLectura : !!estado.rejilla;
    raiz.querySelector('[data-ajuste="iman"]').checked = !!estado.iman;
    indicacion.textContent = soloLectura ? 'Solo lectura · medidas en metros' : herramienta === 'seleccionar' ? 'Toca y arrastra para editar' : herramienta === 'origen' ? 'Toca la nueva posición del origen' : herramienta === 'desplazar' ? 'Arrastra para desplazar el plano' : `${NOMBRES[herramienta]}: toca donde va`;
  }
  function deshacer(rehacer = false) {
    if (soloLectura) return;
    const desde = rehacer ? futuro : historial, hacia = rehacer ? historial : futuro;
    if (!desde.length) return;
    hacia.push(copiar(estado)); estado = desde.pop(); seleccionado = null; pintar(); notificar();
  }
  escuchar(raiz, 'click', ev => {
    const boton = ev.target.closest('button'); if (!boton || !raiz.contains(boton)) return;
    if (boton.dataset.herramienta) { elegir(boton.dataset.herramienta); return; }
    const accion = boton.dataset.accion;
    if (accion === 'ajustar') ajustar();
    if (accion === 'deshacer') deshacer();
    if (accion === 'rehacer') deshacer(true);
    if (accion === 'mas' || accion === 'menos') { camara.escala = Math.max(.05, Math.min(1200, camara.escala * (accion === 'mas' ? 1.4 : 1 / 1.4))); escena(); }
    if (accion === 'plantillas' || accion === 'herramientas') {
      const el = raiz.querySelector(accion === 'plantillas' ? '.cq-plantillas' : '.cq-mas'); el.hidden = !el.hidden;
      boton.setAttribute('aria-expanded', String(!el.hidden));
    }
    if (accion === 'borrar') cambiar(() => { estado.elementos = estado.elementos.filter(e => e.id !== seleccionado); seleccionado = null; });
  });
  escuchar(raiz.querySelector('.cq-plantillas'), 'submit', ev => {
    ev.preventDefault(); const form = ev.currentTarget;
    const ancho = numero(form.elements.ancho.value), largo = numero(form.elements.largo.value);
    if (!Number.isFinite(ancho) || !Number.isFinite(largo) || ancho <= 0 || largo <= 0) { form.querySelector('.cq-error').textContent = 'Indica ancho y largo positivos en metros.'; return; }
    cambiar(() => { estado = dimensionarPlantilla(form.elements.plantilla.value, ancho, largo); seleccionado = null; herramienta = 'seleccionar'; });
    form.hidden = true; form.querySelector('.cq-error').textContent = ''; raiz.querySelector('[data-accion="plantillas"]').setAttribute('aria-expanded', 'false'); ajustar();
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
    const valor = numerico ? (clave === 'valor' && input.value.trim() === '' ? '' : numero(input.value)) : input.value;
    if (numerico && valor !== '' && (!Number.isFinite(valor) || (['ancho', 'largo'].includes(clave) && !LINEAS.includes(e.tipo) && valor <= 0))) {
      input.setAttribute('aria-invalid', 'true'); panel.querySelector('[data-error-campo]').textContent = 'Escribe una medida válida (puedes usar coma decimal).'; return;
    }
    input.removeAttribute('aria-invalid'); panel.querySelector('[data-error-campo]').textContent = '';
    cambiar(() => { e[clave] = valor; }, true);
    if (clave === 'rotulo') panel.querySelector('h3 strong').textContent = `${NOMBRES[e.tipo]} ${prefijos[e.tipo] ? e.rotulo : ''}`;
  });

  const posicion = ev => { const b = svg.getBoundingClientRect(); return { x: (ev.clientX - b.left) * anchoVista / b.width, y: (ev.clientY - b.top) * altoVista / b.height }; };
  const media = () => { const [a, b] = [...punteros.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distancia: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)) }; };
  escuchar(svg, 'pointerdown', ev => {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    svg.focus({ preventScroll: true }); svg.setPointerCapture(ev.pointerId);
    const p = posicion(ev); punteros.set(ev.pointerId, p);
    if (punteros.size === 2) {
      if (gesto?.antes) estado = copiar(gesto.antes);
      gesto = null; multiples = true; pinza = { ...media(), camara: { ...camara } }; pintar(); return;
    }
    if (punteros.size !== 1 || multiples) return;
    const target = ev.target.closest('[data-elemento]');
    const id = target?.dataset.elemento, handle = ev.target.closest('[data-tirador]')?.dataset.tirador;
    gesto = { puntero: ev.pointerId, inicio: p, previo: p, movido: false, id, handle, rotulo: !!ev.target.closest('[data-rotulo]'), antes: copiar(estado), camara: { ...camara } };
    if (!soloLectura && herramienta === 'seleccionar') { seleccionado = id || null; pintar(); }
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
    if (herramienta === 'desplazar' || (soloLectura && !g.id)) {
      camara.x = g.camara.x - dx; camara.y = g.camara.y - dy; escena(); return;
    }
    if (soloLectura || !['seleccionar', 'origen'].includes(herramienta)) return;
    if (g.id === 'origen' || herramienta === 'origen') {
      estado = copiar(g.antes); moverOrigen(iman(g.antes.origen.x + dx), iman(g.antes.origen.y + dy)); escena(); return;
    }
    const e = estado.elementos.find(e => e.id === g.id), original = g.antes.elementos.find(e => e.id === g.id);
    if (!e || !original) return;
    if (g.handle === 'giro') {
      const centro = proyectar(e.x + estado.origen.x, e.y + estado.origen.y);
      e.angulo = redondear((Math.atan2(p.x - centro.x, centro.y - p.y) * 180 / Math.PI + 360) % 360);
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
    const g = gesto; gesto = null; if (!g) return;
    if (cancelar) { estado = g.antes; pintar(); return; }
    if (g.movido) { recordar(g.antes); propiedades(); return; }
    if (soloLectura) return;
    const p = relativo(posicion(ev));
    if (herramienta === 'origen') { cambiar(() => { moverOrigen(iman(p.x + estado.origen.x), iman(p.y + estado.origen.y)); seleccionado = 'origen'; herramienta = 'seleccionar'; }); return; }
    if (NOMBRES[herramienta]) {
      cambiar(() => { const e = nuevo(herramienta, p); estado.elementos.push(e); seleccionado = e.id; herramienta = 'seleccionar'; }); return;
    }
    if (g.rotulo && g.id) { const input = panel.querySelector('[data-campo="rotulo"], [data-campo="nombre-origen"]'); input?.focus(); input?.select(); }
  }
  escuchar(svg, 'pointerup', ev => terminar(ev));
  escuchar(svg, 'pointercancel', ev => terminar(ev, true));
  escuchar(svg, 'lostpointercapture', ev => { if (punteros.has(ev.pointerId)) terminar(ev, true); });
  escuchar(svg, 'keydown', ev => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); deshacer(ev.shiftKey); }
    if (ev.key === 'Escape') { elegir('seleccionar'); }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && actual()) { ev.preventDefault(); cambiar(() => { estado.elementos = estado.elementos.filter(e => e.id !== seleccionado); seleccionado = null; }); }
  });
  const observador = new ResizeObserver(() => {
    const b = svg.getBoundingClientRect(); const redimensionado = anchoVista !== b.width || altoVista !== b.height;
    anchoVista = Math.max(100, b.width); altoVista = Math.max(100, b.height);
    if (redimensionado) ajustar(); else escena();
  });
  observador.observe(svg); pintar(); ajustar();

  function exportarSVG() {
    if (destruido) throw new Error('El editor está destruido.');
    const b = limites(), margen = 110, dibujoAncho = 1380, dibujoAlto = 960;
    const escala = Math.min(dibujoAncho / b.ancho, dibujoAlto / b.largo, 140);
    const ancho = 1600;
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
    const trasladarX = (ancho - caja.width * factor) / 2 - caja.x * factor;
    const trasladarY = 80 - caja.y * factor;
    const zonaAlto = Math.max(480, caja.height * factor + 160);
    const planoAjustado = `<g transform="translate(${trasladarX} ${trasladarY}) scale(${factor})">${plano}</g>`;
    const tipos = [...new Set([...estado.elementos.map(e => e.tipo), 'norte'])];
    const fuentes = estado.elementos.filter(e => e.tipo === 'fuente');
    const filas = tipos.filter(t => t !== 'fuente').map(t => ({ tipo: t, texto: NOMBRES[t] }));
    if (fuentes.length) filas.push(...fuentes.map(e => ({ tipo: 'fuente', texto: `${e.rotulo} — ${e.descripcion || 'Fuente de ruido'}`, rotulo: e.rotulo })));
    const leyenda = []; let ly = zonaAlto + 100;
    // Una columna y líneas partidas evitan cortar descripciones largas en el informe.
    for (const fila of filas) {
      const palabras = String(fila.texto).split(/\s+/); let lineas = [''];
      for (const palabra of palabras) { if (lineas.at(-1).length + palabra.length > 100) lineas.push(''); lineas[lineas.length - 1] += (lineas.at(-1) ? ' ' : '') + palabra; }
      const muestra = { id: 'leyenda', tipo: fila.tipo, x: 0, y: 0, rotulo: fila.tipo === 'fuente' ? fila.rotulo : '', ancho: .35, largo: CAJAS.includes(fila.tipo) ? .18 : 0, angulo: 0, valor: '' };
      // Muestras compactas: el recinto se representa como contorno sin cotas.
      if (fila.tipo === 'recinto') muestra.tipo = 'zona';
      if (fila.tipo === 'texto') muestra.rotulo = 'T';
      const y = ly;
      leyenda.push(dibujar(muestra, () => ({ x: 115, y }), 65, true));
      leyenda.push(...lineas.map((s, i) => `<text x="190" y="${y + i * 25 + 6}" font-size="20">${escapar(s)}</text>`));
      ly += Math.max(['norte', 'viento'].includes(fila.tipo) ? 80 : 56, lineas.length * 25 + 16);
    }
    const nombreOrigen = String(estado.origen.nombre || 'Origen indicado en plano');
    const altura = ly + 100;
    const norte = estado.elementos.some(e => e.tipo === 'norte') ? '' : `<g transform="translate(1480 100)" stroke="#000" fill="none" stroke-width="2"><path d="M0 24V-24m-7 10 7-10 7 10"/><text x="0" y="47" fill="#000" stroke="none" text-anchor="middle" font-size="18">N*</text></g>`;
    const nortes = estado.elementos.filter(e => e.tipo === 'norte');
    const propuesta = !nortes.length || nortes.some(e => e.propuesta !== false);
    return `<svg xmlns="${NS}" width="${ancho}" height="${altura}" viewBox="0 0 ${ancho} ${altura}"><rect width="100%" height="100%" fill="#fff"/><g font-family="Manrope, Arial, sans-serif" fill="#000">${planoAjustado}${norte}<path d="M80 ${zonaAlto + 12}H1520" stroke="#000"/><text x="80" y="${zonaAlto + 49}" font-size="22" font-weight="700">Leyenda · medidas en metros</text>${leyenda.join('')}<text x="80" y="${ly + 12}" font-size="18">Origen O (0, 0): ${escapar(nombreOrigen.slice(0, 115))} · +X derecha · +Y abajo.</text><text x="80" y="${ly + 44}" font-size="18">${propuesta ? 'Norte propuesto: orientación pendiente de confirmar en visita.' : 'Orientación del norte indicada por el técnico.'}</text></g></svg>`;
  }
  return {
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
    destruir() { if (destruido) return; destruido = true; observador.disconnect(); abort.abort(); punteros.clear(); oyentes.clear(); raiz.remove(); }
  };
}
