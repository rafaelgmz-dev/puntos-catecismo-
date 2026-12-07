// Reglas de puntos del catecismo.
// Si cambias un número aquí, cambia también el mismo número en supabase/schema.sql
// (vista v_historial), que es la que usarán los alumnos para ver sus puntos.

export const ACTIVIDADES = [
  { k: 'clase',   n: 'Clase',              p: 10, clase: true },
  { k: 'misa',    n: 'Misa dominical',     p: 10 },
  { k: 'misaesp', n: 'Misa especial',      p: 10 },
  { k: 'retiro',  n: 'Retiro',             p: 30, grupo: true },
  { k: 'conviv',  n: 'Convivencia',        p: 20 },
  { k: 'serv',    n: 'Servicio',           p: 15, servicio: true, grupo: true },
  { k: 'servx',   n: 'Servicio fuera',     p: 25, servicio: true, grupo: true },
  { k: 'aux',     n: 'Auxiliar con niños', p: 25, servicio: true },
];
export const ACT = Object.fromEntries(ACTIVIDADES.map(a => [a.k, a]));

export const PUNTUAL = 2;          // extra por llegar puntual a clase
export const JUSTIFICADA = 5;      // falta justificada a clase
export const CONDUCTA_MAX = 10;    // tope de conducta por clase
export const SERVICIOS_MES = 3;    // servicios con puntos por mes
export const BONO_GRUPO = 10;      // si asiste el 80% a un retiro o servicio
export const GRUPO_PORCENTAJE = 0.8;

// Conceptos rápidos para sumar, descontar o canjear a mano.
export const CONCEPTOS = {
  suma: [['Reflexión o proyecto personal', 10], ['Acto de caridad', 5], ['Bono de racha (4 semanas)', 20], ['Otro', 0]],
  desc: [['Celular después de un aviso', 3], ['Falta de respeto grave', 10], ['Firma o asistencia falsa', 20], ['Faltar a un servicio comprometido', 10], ['Otro', 0]],
  canje: [['Premio pequeño', 150], ['Premio mediano', 350], ['Premio grande', 600], ['Premio especial', 800], ['Otro', 0]],
};

// Niveles de premios de la tienda (para la barra de progreso).
export const NIVELES = [
  { n: 'Pequeño', min: 100 },
  { n: 'Mediano', min: 300 },
  { n: 'Grande', min: 500 },
  { n: 'Especial', min: 800 },
];

export const FECHA_INICIO = '2027-01-01';

/** Puntos de una marca de pase de lista, sin contar el tope de servicios ni el bono de grupo. */
export function puntosMarca(act, m) {
  const A = ACT[act];
  if (!A || !m) return 0;
  if (m.a === 1) return A.p + (A.clase ? (m.p ? PUNTUAL : 0) + Math.min(CONDUCTA_MAX, m.c || 0) : 0);
  if (m.a === 2 && A.clase) return JUSTIFICADA;
  return 0;
}

/**
 * Calcula saldo e historial de cada alumno.
 * alumnos: [{id, activo}], marcas: [{fecha, act, alumno_id, a, p, c}],
 * movs: [{id, alumno_id, tipo, concepto, nota, puntos, fecha}]
 */
export function calcular({ alumnos, marcas, movs, inicio = FECHA_INICIO }) {
  const por = {};
  for (const a of alumnos) por[a.id] = { saldo: 0, canjeados: 0, hist: [] };
  const activos = alumnos.filter(a => a.activo !== false).length;

  // Agrupar marcas por sesión (fecha + actividad).
  const sesiones = new Map();
  for (const m of marcas) {
    if (!ACT[m.act] || !por[m.alumno_id] || m.fecha < inicio) continue;
    const k = m.fecha + '_' + m.act;
    if (!sesiones.has(k)) sesiones.set(k, { fecha: m.fecha, act: m.act, marcas: [] });
    sesiones.get(k).marcas.push(m);
  }
  const orden = [...sesiones.values()].sort((x, y) => x.fecha < y.fecha ? -1 : x.fecha > y.fecha ? 1 : x.act < y.act ? -1 : x.act > y.act ? 1 : 0);

  const servicios = {};
  for (const s of orden) {
    const A = ACT[s.act];
    const presentes = s.marcas.filter(m => m.a === 1).length;
    const grupo = A.grupo && activos > 0 && presentes >= Math.ceil(activos * GRUPO_PORCENTAJE);
    for (const m of s.marcas) {
      const d = [];
      let p = 0;
      if (m.a === 1) {
        let base = A.p;
        if (A.servicio) {
          const k = m.alumno_id + s.fecha.slice(0, 7);
          servicios[k] = (servicios[k] || 0) + 1;
          if (servicios[k] > SERVICIOS_MES) { base = 0; d.push('ya tenía ' + SERVICIOS_MES + ' servicios en el mes'); }
        }
        p = base;
        if (A.clase) {
          if (m.p) { p += PUNTUAL; d.push('puntual'); }
          const c = Math.min(CONDUCTA_MAX, m.c || 0);
          if (c) { p += c; d.push('conducta ' + c); }
        }
        if (grupo) { p += BONO_GRUPO; d.push('bono de grupo'); }
      } else if (m.a === 2 && A.clase) {
        p = JUSTIFICADA; d.push('falta justificada');
      } else continue;
      por[m.alumno_id].saldo += p;
      por[m.alumno_id].hist.push({ fecha: s.fecha, texto: A.n + (d.length ? ' (' + d.join(', ') + ')' : ''), puntos: p, sesion: s.fecha + '_' + s.act });
    }
  }

  for (const m of movs) {
    const r = por[m.alumno_id];
    if (!r || m.fecha < inicio) continue;
    r.saldo += m.puntos;
    if (m.tipo === 'canje') r.canjeados -= m.puntos;
    r.hist.push({ fecha: m.fecha, texto: m.concepto + (m.nota ? ' · ' + m.nota : ''), puntos: m.puntos, mov: m.id, tipo: m.tipo });
  }
  for (const id in por) por[id].hist.sort((x, y) => (y.fecha > x.fecha) - (y.fecha < x.fecha));
  return por;
}

/** Siguiente nivel de premio y cuánto falta. */
export function siguienteNivel(saldo) {
  const sig = NIVELES.find(n => saldo < n.min);
  const prev = [...NIVELES].reverse().find(n => saldo >= n.min);
  return { actual: prev || null, siguiente: sig || null, faltan: sig ? sig.min - saldo : 0 };
}

const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** Código personal de 6 caracteres, sin letras que se confunden (0/O, 1/I/L). */
export function nuevoCodigo(usados = new Set()) {
  for (;;) {
    const a = new Uint32Array(6);
    crypto.getRandomValues(a);
    const c = [...a].map(n => LETRAS[n % LETRAS.length]).join('');
    if (!usados.has(c)) return c;
  }
}
