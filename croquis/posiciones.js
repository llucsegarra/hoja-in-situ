// Posiciones de micrófonos, altavoces y máquina de impactos. Solo propone dónde caben:
// quedan sin confirmar hasta que el técnico las mueve o las confirma en la visita.
// Distancias mínimas en metros, de la tabla resumen del laboratorio (16283-1, -2 y -3).
export const DISTANCIAS = {
  microPared: .5, microMicro: .7, microAltavoz: 1, microForjadoImpactos: 1,
  altavozPared: .5, altavozSeparacion: 1, altavozAltavoz: 1.4, altavozPlanos: .7,
  martillosBorde: .5
};
export const POSICIONES = ['microfono', 'altavoz', 'martillos'];
/** Qué lleva cada recinto según el ensayo. El número de micrófonos lo elige el técnico. */
const REPARTO = {
  F: { emisor: { altavoz: 2, micros: true }, receptor: { micros: true } },
  M: { emisor: { altavoz: 2, micros: true }, receptor: { micros: true } },
  I: { emisor: { martillos: 4 }, receptor: { micros: true, techo: 1 } },
  FA: { receptor: { micros: true } }
};
export const papeles = tipo => Object.keys(REPARTO[tipo] || {});
export const reparto = (tipo, papel) => REPARTO[tipo]?.[papel] || null;
export const esRecinto = e => e.tipo === 'recinto' || e.tipo === 'poligono';
const EPS = 1e-6, redondear = n => Math.round(n * 100) / 100;
const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function contorno(e) {
  if (e.tipo === 'poligono') return e.puntos.map(p => ({ x: e.x + p.x, y: e.y + p.y }));
  return [{ x: e.x, y: e.y }, { x: e.x + e.ancho, y: e.y }, { x: e.x + e.ancho, y: e.y + e.largo }, { x: e.x, y: e.y + e.largo }];
}
function aSegmento(p, a, b) {
  const d2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / d2));
  return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y));
}
export const aPared = (pts, p) => Math.min(...pts.map((a, i) => aSegmento(p, a, pts[(i + 1) % pts.length])));
export function dentroDe(pts, p) {
  if (aPared(pts, p) < .02) return true;
  let si = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) si = !si;
  }
  return si;
}
const superficie = pts => Math.abs(pts.reduce((t, a, i) => { const b = pts[(i + 1) % pts.length]; return t + a.x * b.y - b.x * a.y; }, 0)) / 2;

/** Desde dónde se miden las coordenadas: O si está en el recinto; si no, su propia esquina. */
export function referencia(recinto) {
  if (!recinto) return { nombre: 'O', x: 0, y: 0 };
  const pts = contorno(recinto);
  if (dentroDe(pts, { x: 0, y: 0 })) return { nombre: 'O', x: 0, y: 0 };
  const e = pts.reduce((m, p) => p.y < m.y - EPS || (Math.abs(p.y - m.y) < EPS && p.x < m.x) ? p : m);
  return { nombre: recinto.papel === 'receptor' ? 'O2' : 'O1', x: e.x, y: e.y };
}
/** El recinto con papel más pequeño que contiene el punto. */
export function recintoDe(elementos, p) {
  return elementos.filter(e => e.papel && esRecinto(e)).map(e => [e, contorno(e)]).filter(([, pts]) => dentroDe(pts, p)).sort((a, b) => superficie(a[1]) - superficie(b[1]))[0]?.[0] || null;
}

function candidatos(pts, margen, paso) {
  // Incluye siempre los dos extremos, para poder usar todas las esquinas.
  const eje = v => { const a = Math.min(...v) + margen, b = Math.max(...v) - margen, r = []; for (let n = a; n < b - EPS; n += paso) r.push(n); if (b >= a - EPS) r.push(b); return r; };
  const xs = eje(pts.map(p => p.x)), ys = eje(pts.map(p => p.y)), salida = [];
  for (const y of ys) for (const x of xs) {
    const p = { x: redondear(x), y: redondear(y) };
    if (dentroDe(pts, p) && aPared(pts, p) >= margen - EPS) salida.push(p);
  }
  return salida;
}
/** Reparte n puntos a `minima` o más entre sí y de `fijos`, lo más separados posible. */
function repartir(lista, n, minima, fijos, pared) {
  let mejor = [], mejorNota = -1;
  const libres = lista.filter(p => fijos.every(f => distancia(p, f) >= minima - EPS));
  if (!libres.length || n <= 0) return [];
  const probar = (puntos, nota) => { if (puntos.length > mejor.length || (puntos.length === mejor.length && nota > mejorNota)) { mejor = puntos; mejorNota = nota; } };
  const muros = libres.map(p => 2 * pared(p));
  for (let k = 0; k < 14; k++) {
    const cerca = libres.map((p, i) => Math.min(muros[i], ...fijos.map(f => distancia(p, f)))), sep = libres.map(p => Math.min(Infinity, ...fijos.map(f => distancia(p, f)))), puestos = [];
    let i = Math.floor((k * .618034 + .31) % 1 * libres.length), nota = Infinity;
    while (puestos.length < n) {
      const q = libres[i]; puestos.push(q); nota = Math.min(nota, cerca[i]);
      let sig = -1;
      libres.forEach((p, j) => { const d = distancia(p, q); sep[j] = Math.min(sep[j], d); cerca[j] = Math.min(cerca[j], d); if (sep[j] >= minima - EPS && (sig < 0 || cerca[j] > cerca[sig])) sig = j; });
      if (sig < 0) break;
      i = sig;
    }
    probar(puestos, nota);
  }
  // Recintos justos: colocados en fila caben más que repartidos.
  if (mejor.length < n) for (const orden of [(a, b) => a.y - b.y || a.x - b.x, (a, b) => a.x - b.x || a.y - b.y]) {
    const puestos = [];
    for (const p of [...libres].sort(orden)) { if (puestos.length === n) break; if (puestos.every(q => distancia(p, q) >= minima - EPS)) puestos.push(p); }
    probar(puestos, 0);
  }
  return mejor;
}
function pareja(lista, fijos, n) {
  const vale = (a, b) => distancia(a, b) >= DISTANCIAS.altavozAltavoz - EPS && Math.abs(a.x - b.x) >= DISTANCIAS.altavozPlanos - EPS && Math.abs(a.y - b.y) >= DISTANCIAS.altavozPlanos - EPS;
  const puestos = [];
  if (!fijos.length && n === 2) {
    let mejor = null, d = 0;
    for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) { const s = distancia(lista[i], lista[j]); if (s > d + EPS && vale(lista[i], lista[j])) { mejor = [lista[i], lista[j]]; d = s; } }
    if (mejor) return mejor;
  }
  while (puestos.length < n) {
    const todos = [...fijos, ...puestos], libres = lista.filter(p => todos.every(q => vale(p, q)));
    if (!libres.length) break;
    puestos.push(todos.length ? libres.reduce((m, p) => Math.min(...todos.map(q => distancia(p, q))) > Math.min(...todos.map(q => distancia(m, q))) ? p : m) : libres[0]);
  }
  return puestos;
}
/** Numera siguiendo el recorrido más corto desde la esquina de referencia. */
function recorrido(puntos, desde) {
  const quedan = [...puntos], salida = []; let p = desde;
  while (quedan.length) { const i = quedan.reduce((m, q, j) => distancia(q, p) < distancia(quedan[m], p) - EPS ? j : m, 0); p = quedan.splice(i, 1)[0]; salida.push(p); }
  return salida;
}

/**
 * Propone posiciones en un recinto. Lo ya confirmado dentro se respeta y cuenta para el total.
 * Devuelve { quitar: [id], poner: [{ tipo, x, y }], pedidos, totales } sin modificar nada.
 */
export function proponer(elementos, recinto, tipo, micros) {
  const plan = reparto(tipo, recinto.papel), pts = contorno(recinto), area = superficie(pts);
  const suyos = elementos.filter(e => POSICIONES.includes(e.tipo) && recintoDe(elementos, e) === recinto);
  const quedan = suyos.filter(e => !e.propuesta), de = t => quedan.filter(e => e.tipo === t);
  const muros = elementos.filter(e => ['pared', 'particion'].includes(e.tipo)).map(e => ({ tipo: e.tipo, a: e, b: { x: e.x + e.ancho, y: e.y + e.largo } }));
  const lejos = (p, d, t) => muros.every(m => (t && m.tipo !== t) || aSegmento(p, m.a, m.b) >= d - EPS);
  const muebles = elementos.filter(e => ['zona', 'circulo'].includes(e.tipo)), sobreMueble = p => muebles.some(m => p.x > m.x - .2 && p.x < m.x + m.ancho + .2 && p.y > m.y - .2 && p.y < m.y + m.largo + .2);
  // Primero sin pisar muebles; si no cabe todo, también sobre ellos.
  const conHueco = (lista, n, hacer) => { const a = hacer(lista.filter(p => !sobreMueble(p))); return a.length >= n ? a : (b => b.length > a.length ? b : a)(hacer(lista)); };
  const pedidos = { altavoz: plan.altavoz || 0, martillos: plan.martillos || 0, microfono: plan.micros ? micros : 0 }, poner = [], inicio = referencia(recinto);
  const anadir = (t, puntos) => { for (const p of recorrido(puntos, inicio)) poner.push({ tipo: t, x: p.x, y: p.y }); };
  if (plan.altavoz) {
    const n = plan.altavoz - de('altavoz').length, paso = Math.max(.1, Math.ceil(Math.sqrt(area / 500) * 10) / 10);
    const base = candidatos(pts, DISTANCIAS.altavozPared, paso).filter(p => lejos(p, DISTANCIAS.altavozPared) && quedan.every(e => e.tipo !== 'microfono' || distancia(e, p) >= DISTANCIAS.microAltavoz - EPS));
    const separados = base.filter(p => lejos(p, DISTANCIAS.altavozSeparacion, 'particion'));
    let puntos = conHueco(separados, n, l => pareja(l, de('altavoz'), n));
    if (puntos.length < n) { const otra = conHueco(base, n, l => pareja(l, de('altavoz'), n)); if (otra.length > puntos.length) puntos = otra; }
    anadir('altavoz', puntos);
  }
  if (plan.martillos) {
    const n = plan.martillos - de('martillos').length, paso = Math.max(.1, Math.ceil(Math.sqrt(area / 2500) * 10) / 10);
    const base = candidatos(pts, DISTANCIAS.martillosBorde, paso).filter(p => lejos(p, DISTANCIAS.martillosBorde));
    anadir('martillos', conHueco(base, n, l => repartir(l, n, .1, de('martillos'), p => aPared(pts, p))));
  }
  if (plan.micros) {
    const n = micros - de('microfono').length, paso = area < 16 ? .05 : Math.max(.1, Math.ceil(Math.sqrt(area / 2500) * 10) / 10);
    const altavoces = [...de('altavoz'), ...poner.filter(p => p.tipo === 'altavoz')];
    const base = candidatos(pts, DISTANCIAS.microPared, paso).filter(p => lejos(p, DISTANCIAS.microPared) && altavoces.every(a => distancia(a, p) >= DISTANCIAS.microAltavoz - EPS));
    anadir('microfono', conHueco(base, n, l => repartir(l, n, DISTANCIAS.microMicro, de('microfono'), p => aPared(pts, p))));
  }
  const totales = Object.fromEntries(POSICIONES.map(t => [t, de(t).length + poner.filter(p => p.tipo === t).length]));
  return { quitar: suyos.filter(e => e.propuesta).map(e => e.id), poner, pedidos, totales };
}

const metros = n => n === undefined || n === '' ? '' : Number(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TURNO = { altavoz: 0, martillos: 1, microfono: 2 }, orden = (a, b) => TURNO[a.tipo] - TURNO[b.tipo] || a.rotulo.localeCompare(b.rotulo, 'es', { numeric: true });
/** Tabla XYZ por recinto. X a la derecha, Y hacia abajo, Z desde el suelo del recinto. */
export function tablaPosiciones(datos) {
  const grupos = new Map();
  for (const e of datos?.elementos || []) {
    if (!POSICIONES.includes(e.tipo)) continue;
    const recinto = recintoDe(datos.elementos, e), clave = recinto?.id || '';
    if (!grupos.has(clave)) {
      const ref = referencia(recinto), papel = { emisor: 'Emisor', receptor: 'Receptor' }[recinto?.papel];
      grupos.set(clave, { orden: !recinto ? 2 : recinto.papel === 'emisor' ? 0 : 1, titulo: recinto ? papel + (recinto.rotulo ? ' · ' + recinto.rotulo : '') : 'Posiciones', ref, filas: [] });
    }
    const g = grupos.get(clave);
    g.filas.push({ id: e.id, tipo: e.tipo, rotulo: String(e.rotulo || ''), x: metros(e.x - g.ref.x), y: metros(e.y - g.ref.y), z: metros(e.z), confirmada: !e.propuesta });
  }
  return [...grupos.values()].sort((a, b) => a.orden - b.orden).map(({ orden: _, ...g }) => ({ ...g, filas: g.filas.sort(orden) }));
}
export const sinConfirmar = datos => (datos?.elementos || []).filter(e => POSICIONES.includes(e.tipo) && e.propuesta).length;
