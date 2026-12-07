// Prueba: las reglas en JavaScript y la vista SQL dan los mismos saldos.
// Uso: PGURL="-h /tmp -p 5433 -U postgres" node tests/comparar-sql.mjs
import { execSync } from 'node:child_process';
import { calcular, ACTIVIDADES } from '../assets/reglas.js';
const PG = process.env.PGURL || '-h /tmp -p 5433 -U postgres';
const sql = q => execSync(`psql ${PG} -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];
sql('truncate alumnos, movs, marcas cascade;');
const alumnos = [];
for (let i = 0; i < 30; i++) alumnos.push({ id: sql(`insert into alumnos(nombre, activo) values ('A${i}', ${i < 27}) returning id`), activo: i < 27 });
const marcas = [], movs = [];
const fechas = ['2026-12-20', '2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08', '2027-02-15'];
for (const f of fechas) for (const A of ACTIVIDADES) {
  if (rnd() < 0.4) continue;
  const asist = rnd() < 0.3 ? 0.95 : 0.6;
  for (const al of alumnos) {
    const r = rnd(); if (r > asist + 0.1) continue;
    const m = { fecha: f, act: A.k, alumno_id: al.id, a: r < asist ? 1 : 2, p: rnd() < 0.5, c: Math.floor(rnd() * 11) };
    marcas.push(m);
  }
}
for (let i = 0; i < 40; i++) { const t = pick(['suma', 'desc', 'canje']); const p = Math.ceil(rnd() * 50); movs.push({ alumno_id: pick(alumnos).id, tipo: t, concepto: 'x', nota: '', puntos: t === 'suma' ? p : -p, fecha: pick(fechas) }); }
const q = marcas.map(m => `('${m.fecha}','${m.act}','${m.alumno_id}',${m.a},${m.p},${m.c})`).join(',');
sql(`insert into marcas values ${q};`);
sql(`insert into movs(alumno_id,tipo,concepto,puntos,fecha) values ${movs.map(m => `('${m.alumno_id}','${m.tipo}','x',${m.puntos},'${m.fecha}')`).join(',')};`);
const js = calcular({ alumnos, marcas, movs, inicio: '2027-01-01' });
const rows = sql('select alumno_id, saldo, canjeados from v_saldos').split('\n').map(l => l.split('|'));
let mal = 0;
for (const [id, s, c] of rows) if (js[id].saldo !== +s || js[id].canjeados !== +c) { mal++; console.log('Distinto', id, js[id].saldo, s, js[id].canjeados, c); }
const nh = +sql('select count(*) from v_historial');
const njs = Object.values(js).reduce((n, r) => n + r.hist.length, 0);
if (nh !== njs) { mal++; console.log('Historial distinto', nh, njs); }
console.log(mal ? 'FALLA' : `OK: ${rows.length} alumnos, ${marcas.length} marcas, ${movs.length} movimientos, ${nh} renglones de historial iguales`);
process.exit(mal ? 1 : 0);
