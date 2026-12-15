// Reconoce un trazo a mano alzada. Entrada y salida en píxeles de pantalla: la
// tolerancia depende del dedo, no de la escala del plano. Solo geometría.
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const largoDe = pts => pts.reduce((n, p, i) => i ? n + dist(pts[i - 1], p) : 0, 0);
const media = ns => ns.reduce((a, b) => a + b, 0) / ns.length;

function remuestrear(pts, n = 96) {
  const paso = largoDe(pts) / (n - 1), salida = [pts[0]];
  let resto = paso, a = pts[0];
  for (let i = 1; i < pts.length;) {
    const d = dist(a, pts[i]);
    if (d >= resto && d > 0) {
      a = { x: a.x + (pts[i].x - a.x) * resto / d, y: a.y + (pts[i].y - a.y) * resto / d };
      salida.push(a); resto = paso;
    } else { resto -= d; a = pts[i++]; }
  }
  while (salida.length < n) salida.push(pts.at(-1));
  return salida.slice(0, n);
}
function aSegmento(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
  const t = d2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / d2)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
function simplificar(pts, tol) {
  if (pts.length < 3) return pts.slice();
  let peor = 0, k = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = aSegmento(pts[i], pts[0], pts.at(-1)); if (d > peor) { peor = d; k = i; } }
  if (peor <= tol) return [pts[0], pts.at(-1)];
  return [...simplificar(pts.slice(0, k + 1), tol).slice(0, -1), ...simplificar(pts.slice(k), tol)];
}
const areaDe = pts => Math.abs(pts.reduce((n, p, i) => { const q = pts[(i + 1) % pts.length]; return n + p.x * q.y - q.x * p.y; }, 0)) / 2;
const girar = (p, c, ang) => { const s = Math.sin(ang), k = Math.cos(ang), x = p.x - c.x, y = p.y - c.y; return { x: c.x + x * k - y * s, y: c.y + x * s + y * k }; };

/** Une principio y fin aunque el dedo se pase o no llegue. Devuelve null si queda abierto. */
function cerrar(pts, diagonal) {
  const n = pts.length, cola = Math.floor(n * .2);
  let mejor = dist(pts[0], pts.at(-1)), a = 0, b = n - 1;
  for (let i = 0; i < cola; i++) for (let j = n - cola; j < n; j++) {
    const d = dist(pts[i], pts[j]);
    if (d < mejor - 1) { mejor = d; a = i; b = j; }
  }
  return mejor < Math.max(22, diagonal * .22) && largoDe(pts) > diagonal * 1.7 ? pts.slice(a, b + 1) : null;
}
/** Rectángulo de menor área que encierra el trazo, con los lados en la media de sus puntos. */
function rectangulo(pts) {
  const c = { x: media(pts.map(p => p.x)), y: media(pts.map(p => p.y)) };
  let mejor = null;
  for (let g = -45; g < 45; g++) {
    const ang = g * Math.PI / 180, r = pts.map(p => girar(p, c, -ang)), xs = r.map(p => p.x), ys = r.map(p => p.y);
    const caja = { x1: Math.min(...xs), x2: Math.max(...xs), y1: Math.min(...ys), y2: Math.max(...ys) };
    const area = (caja.x2 - caja.x1) * (caja.y2 - caja.y1) * (1 + Math.abs(g) / 400); // A igualdad, el más recto.
    if (!mejor || area < mejor.area) mejor = { ...caja, area, ang, r };
  }
  const { r } = mejor, caja = { x1: mejor.x1, x2: mejor.x2, y1: mejor.y1, y2: mejor.y2 };
  const w = caja.x2 - caja.x1, h = caja.y2 - caja.y1, envolvente = w * h, lados = { x1: [], x2: [], y1: [], y2: [] };
  for (const p of r) {
    const ds = [['x1', p.x - caja.x1, p.x, p.y, 'v'], ['x2', caja.x2 - p.x, p.x, p.y, 'v'], ['y1', p.y - caja.y1, p.y, p.x, 'h'], ['y2', caja.y2 - p.y, p.y, p.x, 'h']].sort((a, b) => a[1] - b[1])[0];
    const t = ds[4] === 'v' ? (ds[3] - caja.y1) / h : (ds[3] - caja.x1) / w;
    if (t > .15 && t < .85) lados[ds[0]].push(ds[2]); // Las esquinas redondeadas no cuentan.
  }
  for (const k of Object.keys(lados)) if (lados[k].length > 2) caja[k] = media(lados[k]);
  const esquinas = [{ x: caja.x1, y: caja.y1 }, { x: caja.x2, y: caja.y1 }, { x: caja.x2, y: caja.y2 }, { x: caja.x1, y: caja.y2 }];
  const error = media(r.map(p => Math.min(...esquinas.map((e, i) => aSegmento(p, e, esquinas[(i + 1) % 4])))));
  return { ancho: caja.x2 - caja.x1, largo: caja.y2 - caja.y1, centro: girar({ x: (caja.x1 + caja.x2) / 2, y: (caja.y1 + caja.y2) / 2 }, c, mejor.ang), angulo: mejor.ang, envolvente, esquinas: esquinas.map(e => girar(e, c, mejor.ang)), error };
}
function elipse(pts) {
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const x1 = Math.min(...xs), x2 = Math.max(...xs), y1 = Math.min(...ys), y2 = Math.max(...ys), a = (x2 - x1) / 2, b = (y2 - y1) / 2;
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
  const error = media(pts.map(p => { const d = Math.hypot(p.x - cx, p.y - cy), k = Math.hypot((p.x - cx) / a, (p.y - cy) / b); return k ? Math.abs(d - d / k) : Math.min(a, b); }));
  return { x: x1, y: y1, ancho: a * 2, largo: b * 2, error };
}
/** Quita vértices casi alineados y tramos cortos, y pone rectos los que casi lo están. */
function enderezar(vertices, cerrada, minimo) {
  let v = vertices.map(p => ({ ...p }));
  // Cada vuelta quita un vértice, así que siempre termina.
  const limpiar = () => {
    for (let hecho = true; hecho && v.length > (cerrada ? 3 : 2);) {
      hecho = false;
      for (let i = 0; i < v.length; i++) {
        const extremo = !cerrada && (i === 0 || i === v.length - 1);
        const a = v[(i - 1 + v.length) % v.length], p = v[i], b = v[(i + 1) % v.length];
        if (extremo) { if (dist(p, i ? a : b) < minimo) { v.splice(i, 1); hecho = true; break; } continue; }
        const giro = Math.abs(Math.atan2((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x), (p.x - a.x) * (b.x - p.x) + (p.y - a.y) * (b.y - p.y)));
        if (giro < .4) { v.splice(i, 1); hecho = true; break; }
        if (dist(p, b) < minimo && (cerrada || i + 1 < v.length - 1)) { v[i] = { x: (p.x + b.x) / 2, y: (p.y + b.y) / 2 }; v.splice((i + 1) % v.length, 1); hecho = true; break; }
      }
    }
  };
  limpiar();
  const n = v.length, tramos = cerrada ? n : n - 1, sale = v.map(p => ({ ...p }));
  for (let i = 0; i < tramos; i++) {
    const a = v[i], j = (i + 1) % n, b = v[j], dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
    if (dy < dx * .27) sale[i].y = sale[j].y = (a.y + b.y) / 2;       // Menos de 15°: horizontal.
    else if (dx < dy * .27) sale[i].x = sale[j].x = (a.x + b.x) / 2;  // Menos de 15°: vertical.
  }
  return sale;
}

/**
 * @param {{x:number,y:number}[]} trazo
 * @returns {null | {tipo:'toque'} | {tipo:'linea'|'polilinea'|'poligono', puntos} | {tipo:'rectangulo'|'circulo', x, y, ancho, largo}}
 *          null: no se reconoce.
 */
export function reconocer(trazo) {
  const limpio = trazo.filter((p, i) => !i || dist(p, trazo[i - 1]) > 0);
  if (limpio.length < 2) return { tipo: 'toque' };
  const xs = limpio.map(p => p.x), ys = limpio.map(p => p.y);
  const diagonal = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  if (diagonal < 14) return { tipo: 'toque' };
  const pts = remuestrear(limpio), total = largoDe(pts), tol = Math.max(6, diagonal * .06), minimo = Math.max(14, diagonal * .13);

  const ciclo = cerrar(pts, diagonal);
  if (ciclo) {
    const caja = rectangulo(ciclo);
    if (Math.min(caja.ancho, caja.largo) > Math.max(12, diagonal * .07)) {
      const redondo = elipse(ciclo), limite = diagonal * .042, recta = Math.abs(caja.angulo) < .31; // 18°
      const lleno = areaDe(ciclo) / caja.envolvente > .72; // Un triángulo no llena su caja.
      if (redondo.error < limite && redondo.error < caja.error) {
        const { x, y, ancho, largo } = redondo;
        if (Math.min(ancho, largo) / Math.max(ancho, largo) > .78) { const d = (ancho + largo) / 2; return { tipo: 'circulo', x: x + (ancho - d) / 2, y: y + (largo - d) / 2, ancho: d, largo: d }; }
        return { tipo: 'circulo', x, y, ancho, largo };
      }
      if (lleno && caja.error < limite && recta) {
        let { ancho, largo } = caja;
        if (Math.min(ancho, largo) / Math.max(ancho, largo) > .86) ancho = largo = (ancho + largo) / 2; // Cuadrado perfecto.
        return { tipo: 'rectangulo', x: caja.centro.x - ancho / 2, y: caja.centro.y - largo / 2, ancho, largo };
      }
      if (lleno && caja.error < limite) return { tipo: 'poligono', puntos: caja.esquinas };
      // Partir del punto más lejano al centro: suele ser una esquina de verdad.
      const c = { x: media(ciclo.map(p => p.x)), y: media(ciclo.map(p => p.y)) };
      const k = ciclo.reduce((m, p, i) => dist(p, c) > dist(ciclo[m], c) ? i : m, 0);
      const vuelta = [...ciclo.slice(k), ...ciclo.slice(0, k + 1)], mitad = Math.floor(vuelta.length / 2);
      const vertices = [...simplificar(vuelta.slice(0, mitad + 1), tol).slice(0, -1), ...simplificar(vuelta.slice(mitad), tol).slice(0, -1)];
      const puntos = enderezar(vertices, true, minimo), perimetro = largoDe([...puntos, puntos[0]]);
      if (puntos.length < 3 || puntos.length > 12 || areaDe(puntos) < diagonal * diagonal * .06 || total > perimetro * 1.45) return null;
      return { tipo: 'poligono', puntos };
    }
    // Ida y vuelta sobre la misma línea: cuenta como una sola.
    const ext = pts.reduce((m, p) => dist(p, pts[0]) > dist(m, pts[0]) ? p : m), puntos = enderezar([pts[0], ext], false, 0);
    return total < diagonal * 2.6 ? { tipo: 'linea', puntos } : null;
  }
  const puntos = enderezar(simplificar(pts, tol), false, minimo);
  if (total > largoDe(puntos) * 1.35 || puntos.length > 11) return null;
  return { tipo: puntos.length === 2 ? 'linea' : 'polilinea', puntos };
}
