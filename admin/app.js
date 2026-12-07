import { conectar, MODO_PRUEBA } from '../assets/datos.js';
import { ACTIVIDADES, ACT, CONCEPTOS, CONDUCTA_MAX, calcular, siguienteNivel, NIVELES } from '../assets/reglas.js';
import { ICONOS } from '../assets/iconos.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const fecha = (s, op = { day: 'numeric', month: 'short', year: 'numeric' }) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-MX', op); };
const iniciales = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const COLORES = ['#BFD3FF', '#FFD1B0', '#BDEBCB', '#DCCBFF', '#FDE68A', '#FBCFE8'];
const COLORES_EQUIPO = ['#2563EB', '#DC2626', '#16A34A', '#9333EA', '#EA580C', '#0891B2'];

let api, D = { alumnos: [], marcas: [], movs: [], equipos: [], inicio: '2027-01-01' }, calc = {};
let dia = hoy(), act = 'clase', vista = 'lista', abierto = null, tipoMov = 'suma', busca = '', confirmar = null;

let tAviso;
function aviso(t) { const el = $('#aviso'); el.textContent = t; el.hidden = false; clearTimeout(tAviso); tAviso = setTimeout(() => el.hidden = true, 2800); }
let estadoOk = true;
async function guardar(fn) {
  try { const r = await fn(); if (!estadoOk) { estadoOk = true; pintarCabecera(); } return r; }
  catch (e) { console.error(e); estadoOk = false; aviso('No se pudo guardar. Revisa tu conexión e inténtalo otra vez.'); await recargar(); }
}
async function recargar() { try { D = await api.cargar(); } catch (e) { console.error(e); estadoOk = false; } pintar(); }

const activos = () => D.alumnos.filter(a => a.activo !== false).sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
const equipo = id => D.equipos.find(e => e.id === id);
const color = a => { const e = equipo(a.equipo_id); if (e) return e.color + '33'; let h = 0; for (const c of a.id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORES[h % COLORES.length]; };
const marca = (aid, f = dia, k = act) => D.marcas.find(m => m.fecha === f && m.act === k && m.alumno_id === aid);
const saldo = id => calc[id]?.saldo ?? 0;

function pintar() {
  calc = calcular(D);
  pintarCabecera();
  ({ lista: pintarLista, alumnos: pintarAlumnos, resumen: pintarResumen, ajustes: pintarAjustes })[vista]();
  document.querySelectorAll('.pestanas a').forEach(a => a.classList.toggle('on', a.dataset.v === vista));
  if (abierto) pintarHoja();
}

function pintarCabecera() {
  const estado = `<span class="estado${estadoOk ? '' : ' mal'}"><i></i>${MODO_PRUEBA ? 'Prueba' : estadoOk ? 'Guardado' : 'Sin conexión'}</span>`;
  if (vista !== 'lista') {
    const t = { alumnos: 'Alumnos', resumen: 'Resumen', ajustes: 'Ajustes' }[vista];
    $('#cabecera').innerHTML = `<div class="fila"><h1>${t}</h1>${estado}</div>`;
    return;
  }
  const al = activos(), ses = sesionPuntos();
  const pres = al.filter(a => marca(a.id)?.a === 1).length;
  $('#cabecera').innerHTML = `
  <div class="fila">
    <div><div class="etq">${esc(fecha(dia, { weekday: 'long', day: 'numeric', month: 'long' }))}</div><h1>Pasar lista</h1></div>
    <div style="display:flex;gap:8px;align-items:center">${estado}
      <label class="icono-btn" aria-label="Cambiar fecha">${ICONOS.calendario(20)}<input type="date" id="dia" value="${dia}"></label></div>
  </div>
  ${dia < D.inicio ? `<p class="nota" style="margin:0">Esta fecha es antes del ${esc(fecha(D.inicio))}: se guarda, pero no cuenta puntos.</p>` : ''}
  <div class="chips" role="group" aria-label="Actividad">${ACTIVIDADES.map(a => `<button class="chip${a.k === act ? ' on' : ''}" data-act="${a.k}" aria-pressed="${a.k === act}">${esc(a.n)} ${a.p}</button>`).join('')}</div>
  <div class="cuadros">
    <div class="cuadro azul">${ICONOS.corazon(18)}<div><div class="etq">Presentes</div><b>${pres}/${al.length}</b></div></div>
    <div class="cuadro crema">${ICONOS.moneda(18)}<div><div class="etq">Puntos hoy</div><b>+${ses.total}</b></div></div>
    <button class="btn borde" style="flex:1;font-size:13px" data-accion="todos">Todos presentes</button>
  </div>`;
}

function sesionPuntos() {
  const key = dia + '_' + act, por = {};
  let total = 0;
  for (const id in calc) for (const h of calc[id].hist) if (h.sesion === key) { por[id] = (por[id] || 0) + h.puntos; total += h.puntos; }
  return { por, total };
}

function pintarLista() {
  const al = activos(), A = ACT[act], ses = sesionPuntos();
  if (!al.length) { $('#vista').innerHTML = `<p class="vacio">Aún no hay alumnos. <a href="#alumnos">Agrégalos aquí</a> para empezar.</p>`; return; }
  $('#vista').innerHTML = `
  <div class="encab etq"><span>Alumno</span><span>${A.clase ? 'Asist. · Puntual · Conducta' : 'Asistencia'}</span></div>
  <ul class="lista">${al.map(a => {
    const m = marca(a.id) || {}, si = m.a === 1, j = m.a === 2, p = ses.por[a.id];
    const sub = (si ? (m.p ? 'Puntual' : 'Asistió') : j ? 'Falta justificada' : 'Sin marcar') + (p ? ` · +${p}` : '');
    let h = `<li class="alumno"><span class="av" style="background:${color(a)}">${esc(iniciales(a.nombre))}</span>
      <span class="nom"><b>${esc(a.nombre)}</b><small>${sub}</small></span>
      <button class="asis${si ? ' si' : j ? ' j' : ''}" data-asis="${a.id}" aria-label="Asistencia de ${esc(a.nombre)}: ${si ? 'asistió' : j ? 'falta justificada' : 'sin marcar'}">${si ? ICONOS.palomita(16) : j ? 'J' : ''}</button>`;
    if (A.clase) {
      h += `<button class="punt${m.p ? ' on' : ''}" data-punt="${a.id}" aria-pressed="${!!m.p}" aria-label="Puntual" ${si ? '' : 'disabled'}>+2</button>
      <span class="cond${si ? '' : ' off'}"><button data-cond="${a.id}" data-d="-1" aria-label="Menos conducta" ${si ? '' : 'disabled'}>−</button><span>${ICONOS.estrella(12)}${si ? m.c || 0 : '–'}</span><button data-cond="${a.id}" data-d="1" aria-label="Más conducta" ${si ? '' : 'disabled'}>+</button></span>`;
    }
    return h + '</li>';
  }).join('')}</ul>
  <p class="nota">${A.clase ? 'Toca el cuadro para marcar: asistió, luego falta justificada (J), luego sin marcar. La conducta va de 0 a ' + CONDUCTA_MAX + ' por clase.' : A.servicio ? 'Cada alumno gana puntos en hasta 3 servicios por mes.' : ''}${A.grupo ? ' Si asiste el 80% del grupo, cada asistente gana +10 extra.' : ''} Todo se guarda solo.</p>`;
}

async function cambiarMarca(aid, cambio) {
  const vieja = marca(aid), nueva = { fecha: dia, act, alumno_id: aid, a: 0, p: false, c: 0, ...vieja, ...cambio };
  D.marcas = D.marcas.filter(m => m !== vieja);
  if (nueva.a) { if (nueva.a !== 1) { nueva.p = false; nueva.c = 0; } D.marcas.push(nueva); }
  pintar();
  await guardar(() => nueva.a ? api.guardarMarca(nueva) : api.borrarMarca(nueva));
}

function pintarAlumnos() {
  const t = busca.trim().toLowerCase(), al = activos().filter(a => a.nombre.toLowerCase().includes(t)), ar = D.alumnos.filter(a => a.activo === false);
  const fila = a => `<li><button class="lnk" data-abrir="${a.id}"><span class="av" style="background:${color(a)}">${esc(iniciales(a.nombre))}</span><span class="nom"><b>${esc(a.nombre)}</b>${equipo(a.equipo_id) ? `<small>${esc(equipo(a.equipo_id).nombre)}</small>` : ''}</span><span class="pts">${ICONOS.moneda(14)}${saldo(a.id)}</span></button></li>`;
  $('#vista').innerHTML = `
  <div class="tarjeta"><input id="busca" placeholder="Buscar por nombre" aria-label="Buscar alumno" value="${esc(busca)}">
    <ul class="renglones">${al.length ? al.map(fila).join('') : `<li class="vacio">${D.alumnos.length ? 'Nadie coincide con la búsqueda.' : 'Todavía no hay alumnos.'}</li>`}</ul></div>
  <div class="tarjeta"><h2>Agregar alumnos</h2><p class="nota">Escribe o pega un nombre por renglón. Puedes agregar a todos de una vez. Cada uno recibe su código personal de 6 letras.</p>
    <textarea id="nuevos" rows="5" placeholder="Ana López&#10;Bruno Díaz"></textarea>
    <p><button class="btn pri" data-accion="agregar">Agregar</button></p>
    <details><summary class="nota">Alumnos archivados (${ar.length})</summary><ul class="renglones">${ar.length ? ar.map(fila).join('') : '<li class="nota">Ninguno.</li>'}</ul></details></div>`;
  const b = $('#busca'); b.oninput = () => { busca = b.value; const pos = b.selectionStart; pintarAlumnos(); const n = $('#busca'); n.focus(); n.setSelectionRange(pos, pos); };
}

function pintarResumen() {
  const al = activos(), sal = al.map(a => saldo(a.id)), total = sal.reduce((x, y) => x + y, 0);
  const sesiones = new Map();
  for (const m of D.marcas) { const k = m.fecha + '_' + m.act; const s = sesiones.get(k) || { fecha: m.fecha, act: m.act, n: 0 }; if (m.a === 1) s.n++; sesiones.set(k, s); }
  const ses = [...sesiones.values()].sort((x, y) => (y.fecha + y.act).localeCompare(x.fecha + x.act));
  const orden = [...al].sort((x, y) => saldo(y.id) - saldo(x.id));
  const equipos = D.equipos.map(e => { const m = al.filter(a => a.equipo_id === e.id); const s = m.reduce((x, a) => x + saldo(a.id), 0); return { ...e, n: m.length, prom: m.length ? Math.round(s / m.length) : 0 }; }).sort((x, y) => y.prom - x.prom);
  const canjes = D.movs.filter(m => m.tipo === 'canje').sort((x, y) => y.fecha.localeCompare(x.fecha));
  const nom = id => D.alumnos.find(a => a.id === id)?.nombre || '(alumno borrado)';
  $('#vista').innerHTML = `
  <div class="mosaico">
    <div><b>${al.length}</b><span>alumnos activos</span></div>
    <div><b>${sal.length ? Math.round(total / sal.length) : 0}</b><span>saldo promedio</span></div>
    <div><b>${ses.length}</b><span>sesiones registradas</span></div>
    <div><b>${al.filter(a => saldo(a.id) >= NIVELES[0].min).length}</b><span>ya alcanzan un premio pequeño</span></div>
  </div>
  <div class="tarjeta"><h2>${ICONOS.trofeo(18)} Tabla de puntos</h2><p class="nota">Solo tú ves esta lista completa. Los alumnos verán el top 10 y su propia posición cuando hagamos su vista.</p>
    <ul class="renglones">${orden.length ? orden.map((a, i) => `<li><button class="lnk" data-abrir="${a.id}"><span class="etq" style="width:22px">${i + 1}</span><span class="nom"><b>${esc(a.nombre)}</b></span><span class="pts">${saldo(a.id)}</span></button></li>`).join('') : '<li class="nota">Sin alumnos.</li>'}</ul></div>
  ${equipos.length ? `<div class="tarjeta"><h2>Liga de equipos</h2><p class="nota">Promedio de puntos por integrante, para que los equipos chicos no queden en desventaja.</p><ul class="renglones">${equipos.map(e => `<li><span class="nom" style="flex-direction:row;align-items:center;gap:8px"><i class="punto" style="background:${esc(e.color)}"></i><b>${esc(e.nombre)}</b><small>${e.n} integrantes</small></span><span class="pts">${e.prom}</span></li>`).join('')}</ul></div>` : ''}
  <div class="tarjeta"><h2>Copiar datos</h2><p class="nota">Para pegar en una hoja de cálculo o imprimir los códigos y repartirlos.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-accion="csv">Copiar saldos</button><button class="btn" data-accion="codigos">Copiar códigos</button></div></div>
  <div class="tarjeta"><h2>Canjes</h2><ul class="renglones">${canjes.length ? canjes.map(m => `<li><span>${esc(nom(m.alumno_id))} · ${esc(m.concepto)}${m.nota ? ' · ' + esc(m.nota) : ''}<br><small class="nota">${esc(fecha(m.fecha))}</small></span><span class="pts">${-m.puntos}</span></li>`).join('') : '<li class="nota">Aún no hay canjes. La tienda será en mayo o junio.</li>'}</ul></div>
  <div class="tarjeta"><h2>Sesiones registradas</h2><ul class="renglones">${ses.length ? ses.slice(0, 40).map(s => `<li><button class="lnk" data-ir="${s.fecha}|${s.act}"><span class="nom"><b>${esc(ACT[s.act]?.n || s.act)}</b><small>${esc(fecha(s.fecha))}</small></span><span>${s.n} presentes</span></button></li>`).join('') : '<li class="nota">Todavía no hay sesiones. Empieza en Pasar lista.</li>'}</ul></div>`;
}

function pintarAjustes() {
  $('#vista').innerHTML = `
  <div class="tarjeta"><h2>Inicio del sistema</h2><p class="nota">Solo cuentan los puntos desde esta fecha.</p>
    <label>Fecha de inicio<input type="date" id="inicio" value="${esc(D.inicio)}"></label></div>
  <div class="tarjeta"><h2>Equipos</h2><p class="nota">Opcional. Si creas equipos, podrás asignar a cada alumno desde su ficha y aparecerá la liga de equipos en el Resumen. Si no quieres equipos, deja esto vacío.</p>
    <ul class="renglones">${D.equipos.map(e => `<li><span class="nom" style="flex-direction:row;align-items:center;gap:8px"><i class="punto" style="background:${esc(e.color)}"></i><b>${esc(e.nombre)}</b><small>${D.alumnos.filter(a => a.equipo_id === e.id && a.activo !== false).length} alumnos</small></span><button class="btn chico peligro" data-borrar-equipo="${e.id}">${confirmar === 'eq' + e.id ? '¿Seguro?' : 'Quitar'}</button></li>`).join('') || '<li class="nota">Sin equipos.</li>'}</ul>
    <div class="dos" style="margin-top:10px"><label>Nombre del equipo<input id="nuevo-equipo" maxlength="40" placeholder="Ej. San Miguel"></label>
    <label>Color<select id="color-equipo">${COLORES_EQUIPO.map((c, i) => `<option value="${c}">${['Azul', 'Rojo', 'Verde', 'Morado', 'Naranja', 'Turquesa'][i]}</option>`).join('')}</select></label></div>
    <p><button class="btn" data-accion="equipo">Agregar equipo</button></p></div>
  <div class="tarjeta"><h2>Reglas que aplica la página</h2><ul class="nota" style="padding-left:18px;margin:0">
    <li>${ACTIVIDADES.map(a => a.n + ' ' + a.p).join(', ')}.</li>
    <li>En clase: puntual +2, conducta de 0 a 10, falta justificada 5.</li>
    <li>Solo 3 servicios con puntos por mes; los demás quedan registrados sin puntos.</li>
    <li>Bono de grupo: si asiste el 80% a un retiro o servicio, cada asistente gana +10.</li>
    <li>Racha, reflexión y caridad se suman a mano desde la ficha del alumno. El saldo nunca baja de 0.</li></ul></div>
  <div class="tarjeta"><button class="btn ancho" data-accion="salir">Cerrar sesión</button></div>`;
  $('#inicio').onchange = async e => { if (!e.target.value) return; D.inicio = e.target.value; pintar(); await guardar(() => api.guardarInicio(D.inicio)); aviso('Fecha de inicio guardada'); };
}

function pintarHoja() {
  const a = D.alumnos.find(x => x.id === abierto); if (!a) return cerrarHoja();
  const r = calc[a.id] || { saldo: 0, canjeados: 0, hist: [] }, niv = siguienteNivel(r.saldo);
  const base = niv.actual ? niv.actual.min : 0, meta = niv.siguiente ? niv.siguiente.min : base;
  const pct = niv.siguiente ? Math.round(100 * (r.saldo - base) / (meta - base)) : 100;
  const pos = [...activos()].sort((x, y) => saldo(y.id) - saldo(x.id)).findIndex(x => x.id === a.id) + 1;
  $('#hoja-in').innerHTML = `
  <div class="fila" style="align-items:flex-start;margin-bottom:12px"><div><h2 style="font-size:26px">${esc(a.nombre)}</h2><p class="nota" style="margin:2px 0">${a.activo === false ? 'Archivado' : `Lugar ${pos} de ${activos().length}`}</p></div><button class="btn chico" data-accion="cerrar">Cerrar</button></div>
  <div class="tarjeta"><div class="grande">${ICONOS.moneda(36)}${r.saldo}</div>
    <p class="nota">Ganados ${r.saldo + r.canjeados} · canjeados ${r.canjeados}</p>
    <div class="barra" role="img" aria-label="Progreso al siguiente premio: ${pct}%"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>
    <p class="nota" style="margin:0">${niv.siguiente ? `Le faltan ${niv.faltan} para un premio ${niv.siguiente.n.toLowerCase()} (${niv.siguiente.min}).` : 'Ya alcanza un premio especial.'}</p></div>
  <div class="tarjeta"><h2>Código personal</h2><p style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span class="codigo">${esc(a.codigo)}</span><button class="btn chico" data-accion="copiar-msg">Copiar mensaje con su código</button></p>
    <p class="nota">Con este código verá su progreso cuando abramos la vista de alumnos. Si lo pierde o lo comparte, cámbialo.</p>
    <button class="btn chico" data-accion="nuevo-codigo">${confirmar === 'codigo' ? 'Toca otra vez para cambiarlo' : 'Cambiar código'}</button></div>
  ${a.activo === false ? '' : `<div class="tarjeta"><h2>Registrar</h2>
    <div class="chips">${[['suma', 'Sumar'], ['desc', 'Descontar'], ['canje', 'Canjear']].map(([k, n]) => `<button class="chip${k === tipoMov ? ' on' : ''}" data-tipo="${k}">${n}</button>`).join('')}</div>
    <div class="dos" style="margin-top:10px"><label>Concepto<select id="concepto">${CONCEPTOS[tipoMov].map(([n, p], i) => `<option value="${i}">${esc(n)}${p ? ' (' + p + ')' : ''}</option>`).join('')}</select></label>
    <label>Puntos<input id="puntos" type="number" inputmode="numeric" min="1" value="${CONCEPTOS[tipoMov][0][1]}"></label>
    <label>Fecha<input id="fecha-mov" type="date" value="${hoy()}"></label><label>Nota (opcional)<input id="nota-mov" maxlength="120" placeholder="${tipoMov === 'canje' ? 'Qué premio recibió' : 'Detalle'}"></label></div>
    <p class="nota">${tipoMov === 'desc' ? 'El descuento nunca deja el saldo debajo de 0. Avisa antes y háblalo en privado.' : tipoMov === 'canje' ? 'Solo puede canjear hasta su saldo actual.' : 'Reflexión: 1 al mes. Caridad: 1 a la semana, con nota de los padres.'}</p>
    <button class="btn pri" data-accion="guardar-mov">Guardar</button></div>`}
  <div class="tarjeta"><h2>Historial</h2><ul class="renglones">${r.hist.length ? r.hist.map(h => `<li><span>${esc(h.texto)}<br><small class="nota">${esc(fecha(h.fecha))}</small></span><span style="display:flex;gap:8px;align-items:center"><span class="pts ${h.puntos < 0 ? 'neg' : 'pos'}">${h.puntos > 0 ? '+' : ''}${h.puntos}</span>${h.mov ? `<button class="btn chico peligro" data-borrar-mov="${h.mov}">${confirmar === 'mov' + h.mov ? '¿Seguro?' : 'Borrar'}</button>` : ''}</span></li>`).join('') : '<li class="nota">Sin movimientos todavía.</li>'}</ul></div>
  <div class="tarjeta"><h2>Datos del alumno</h2>
    <label>Nombre<input id="renombre" maxlength="80" value="${esc(a.nombre)}"></label>
    ${D.equipos.length ? `<label style="margin-top:10px">Equipo<select id="equipo"><option value="">Sin equipo</option>${D.equipos.map(e => `<option value="${e.id}"${e.id === a.equipo_id ? ' selected' : ''}>${esc(e.nombre)}</option>`).join('')}</select></label>` : ''}
    <p style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn chico" data-accion="renombrar">Guardar nombre</button><button class="btn chico" data-accion="archivar">${a.activo === false ? 'Volver a activar' : 'Archivar (ya no viene)'}</button><button class="btn chico peligro" data-accion="borrar-alumno">${confirmar === 'alumno' ? 'Toca otra vez para eliminar' : 'Eliminar'}</button></p>
    <p class="nota">Archivar conserva sus puntos y lo quita del pase de lista. Eliminar borra también su historial.</p></div>`;
  const con = $('#concepto'); if (con) con.onchange = () => { const p = CONCEPTOS[tipoMov][+con.value][1]; if (p) $('#puntos').value = p; };
  const eq = $('#equipo'); if (eq) eq.onchange = () => cambiarAlumno(a.id, { equipo_id: eq.value || null }, 'Equipo guardado');
}
function abrirHoja(id) { abierto = id; tipoMov = 'suma'; confirmar = null; $('#hoja').hidden = false; pintarHoja(); $('#hoja-in').scrollTop = 0; }
function cerrarHoja() { abierto = null; $('#hoja').hidden = true; }

async function cambiarAlumno(id, cambios, msg) {
  const r = await guardar(() => api.cambiarAlumno(id, cambios));
  if (r) { D.alumnos = D.alumnos.map(a => a.id === id ? { ...a, ...r } : a); pintar(); if (msg) aviso(msg); }
}
async function copiar(txt, ok) { try { await navigator.clipboard.writeText(txt); aviso(ok); } catch { aviso('No se pudo copiar en este dispositivo.'); } }
const csv = filas => filas.map(f => f.map(v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(',')).join('\n');

document.addEventListener('click', async e => {
  const t = e.target.closest('button,a'); if (!t) return;
  const d = t.dataset;
  if (d.act) { act = d.act; pintar(); return; }
  if (d.asis) { const m = marca(d.asis), a = m?.a || 0, sig = a === 0 ? 1 : a === 1 && ACT[act].clase ? 2 : 0; return cambiarMarca(d.asis, { a: sig }); }
  if (d.punt) return cambiarMarca(d.punt, { p: !marca(d.punt)?.p });
  if (d.cond) { const c = Math.max(0, Math.min(CONDUCTA_MAX, (marca(d.cond)?.c || 0) + +d.d)); if (c !== (marca(d.cond)?.c || 0)) cambiarMarca(d.cond, { c }); return; }
  if (d.abrir) return abrirHoja(d.abrir);
  if (d.ir) { [dia, act] = d.ir.split('|'); location.hash = 'lista'; return; }
  if (d.tipo) { tipoMov = d.tipo; pintarHoja(); return; }
  if (d.borrarEquipo) {
    if (confirmar !== 'eq' + d.borrarEquipo) { confirmar = 'eq' + d.borrarEquipo; return pintar(); }
    confirmar = null; D.equipos = D.equipos.filter(x => x.id !== d.borrarEquipo); D.alumnos.forEach(a => { if (a.equipo_id === d.borrarEquipo) a.equipo_id = null; });
    pintar(); return guardar(() => api.borrarEquipo(d.borrarEquipo));
  }
  if (d.borrarMov) {
    if (confirmar !== 'mov' + d.borrarMov) { confirmar = 'mov' + d.borrarMov; return pintarHoja(); }
    confirmar = null; D.movs = D.movs.filter(m => m.id !== d.borrarMov); pintar(); return guardar(() => api.borrarMov(d.borrarMov));
  }
  const a = D.alumnos.find(x => x.id === abierto);
  switch (d.accion) {
    case 'todos': {
      const nuevas = activos().filter(x => !marca(x.id)?.a).map(x => ({ fecha: dia, act, alumno_id: x.id, a: 1, p: false, c: 0 }));
      D.marcas.push(...nuevas); pintar();
      for (const m of nuevas) await guardar(() => api.guardarMarca(m));
      return;
    }
    case 'agregar': {
      const nombres = [...new Set($('#nuevos').value.split('\n').map(s => s.trim().slice(0, 80)).filter(Boolean))];
      if (!nombres.length) return aviso('Escribe al menos un nombre.');
      t.disabled = true;
      const r = await guardar(() => api.agregarAlumnos(nombres));
      if (r) { D.alumnos.push(...r); pintar(); aviso(r.length === 1 ? 'Alumno agregado' : r.length + ' alumnos agregados'); }
      return;
    }
    case 'csv': return copiar(csv([['Alumno', 'Equipo', 'Saldo', 'Ganados', 'Canjeados'], ...activos().map(x => { const r = calc[x.id]; return [x.nombre, equipo(x.equipo_id)?.nombre || '', r.saldo, r.saldo + r.canjeados, r.canjeados]; })]), 'Saldos copiados');
    case 'codigos': return copiar(csv([['Alumno', 'Código'], ...activos().map(x => [x.nombre, x.codigo])]), 'Códigos copiados');
    case 'equipo': {
      const nombre = $('#nuevo-equipo').value.trim().slice(0, 40); if (!nombre) return aviso('Escribe el nombre del equipo.');
      const r = await guardar(() => api.agregarEquipo({ nombre, color: $('#color-equipo').value }));
      if (r) { D.equipos.push(r); pintar(); aviso('Equipo agregado'); }
      return;
    }
    case 'salir': await api.salir(); location.reload(); return;
    case 'cerrar': return cerrarHoja();
  }
  if (!a) return;
  switch (d.accion) {
    case 'copiar-msg': return copiar(`Hola ${a.nombre.split(' ')[0]}: tu código personal para ver tus puntos del catecismo es ${a.codigo}. Llevas ${saldo(a.id)} puntos. No se lo compartas a nadie.`, 'Mensaje copiado');
    case 'nuevo-codigo':
      if (confirmar !== 'codigo') { confirmar = 'codigo'; return pintarHoja(); }
      confirmar = null; return cambiarAlumno(a.id, { codigo: '' }, 'Código nuevo listo');
    case 'guardar-mov': {
      const pre = CONCEPTOS[tipoMov][+$('#concepto').value], nota = $('#nota-mov').value.trim().slice(0, 120);
      let p = Math.round(+$('#puntos').value);
      if (!(p > 0)) return aviso('Escribe los puntos.');
      if (pre[0] === 'Otro' && !nota) return aviso('Escribe el concepto en la nota.');
      const s = saldo(a.id);
      if (tipoMov === 'canje' && p > s) return aviso(`Solo tiene ${s} puntos.`);
      if (tipoMov === 'desc') { if (s <= 0) return aviso('Su saldo ya está en 0.'); p = Math.min(p, s); }
      const mov = { alumno_id: a.id, tipo: tipoMov, concepto: pre[0] === 'Otro' ? nota.slice(0, 80) : pre[0], nota: pre[0] === 'Otro' ? '' : nota, puntos: tipoMov === 'suma' ? p : -p, fecha: $('#fecha-mov').value || hoy() };
      t.disabled = true;
      const r = await guardar(() => api.agregarMov(mov));
      if (r) { D.movs.push(r); pintar(); aviso('Guardado'); }
      return;
    }
    case 'renombrar': { const n = $('#renombre').value.trim().slice(0, 80); if (n) return cambiarAlumno(a.id, { nombre: n }, 'Nombre guardado'); return; }
    case 'archivar': return cambiarAlumno(a.id, { activo: a.activo === false }, a.activo === false ? 'Alumno activo otra vez' : 'Alumno archivado');
    case 'borrar-alumno':
      if (confirmar !== 'alumno') { confirmar = 'alumno'; return pintarHoja(); }
      confirmar = null; cerrarHoja();
      D.alumnos = D.alumnos.filter(x => x.id !== a.id); D.marcas = D.marcas.filter(m => m.alumno_id !== a.id); D.movs = D.movs.filter(m => m.alumno_id !== a.id);
      pintar(); await guardar(() => api.borrarAlumno(a.id)); aviso('Alumno eliminado');
  }
});
document.addEventListener('change', e => { if (e.target.id === 'dia' && e.target.value) { dia = e.target.value; pintar(); } });
$('#hoja').addEventListener('click', e => { if (e.target.id === 'hoja') cerrarHoja(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && abierto) cerrarHoja(); });
function ruta() { const v = location.hash.slice(1); vista = ['lista', 'alumnos', 'resumen', 'ajustes'].includes(v) ? v : 'lista'; confirmar = null; pintar(); window.scrollTo(0, 0); }
window.addEventListener('hashchange', ruta);

async function iniciar() {
  $('#aviso-prueba').hidden = !MODO_PRUEBA;
  api = await conectar();
  if (!(await api.sesion())) {
    $('#pantalla-entrar').hidden = false;
    if (MODO_PRUEBA) $('#error-entrar').textContent = 'Modo de prueba: escribe cualquier correo y contraseña.';
    $('#form-entrar').onsubmit = async e => {
      e.preventDefault();
      try { await api.entrar($('#correo').value.trim(), $('#clave').value); location.reload(); }
      catch (err) { $('#error-entrar').textContent = /invalid/i.test(err.message || '') ? 'Correo o contraseña incorrectos.' : 'No se pudo entrar. Revisa tu conexión.'; }
    };
    return;
  }
  $('#app').hidden = false;
  try { D = await api.cargar(); } catch (e) { console.error(e); estadoOk = false; aviso('No se pudieron cargar los datos.'); }
  ruta();
}
iniciar();
