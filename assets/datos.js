// Acceso a los datos. Usa Supabase si config.js tiene datos;
// si no, usa un modo de prueba que guarda todo solo en este navegador.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { nuevoCodigo, FECHA_INICIO } from './reglas.js';

export const MODO_PRUEBA = !SUPABASE_URL || !SUPABASE_ANON_KEY;

function supabaseBackend(sb) {
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  return {
    async sesion() { return (await sb.auth.getSession()).data.session; },
    async entrar(correo, clave) { ok(await sb.auth.signInWithPassword({ email: correo, password: clave })); },
    async salir() { await sb.auth.signOut(); },
    async cargar() {
      const [alumnos, marcas, movs, equipos, ajustes] = await Promise.all([
        sb.from('alumnos').select('*').order('nombre').then(ok),
        sb.from('marcas').select('*').then(ok),
        sb.from('movs').select('*').order('creado').then(ok),
        sb.from('equipos').select('*').order('creado').then(ok),
        sb.from('ajustes').select('*').then(ok),
      ]);
      const aj = Object.fromEntries(ajustes.map(r => [r.clave, r.valor]));
      return { alumnos, marcas, movs, equipos, inicio: aj.fecha_inicio || FECHA_INICIO };
    },
    async guardarMarca(m) { ok(await sb.from('marcas').upsert(m)); },
    async borrarMarca(m) { ok(await sb.from('marcas').delete().match({ fecha: m.fecha, act: m.act, alumno_id: m.alumno_id })); },
    async agregarAlumnos(nombres) { return ok(await sb.from('alumnos').insert(nombres.map(nombre => ({ nombre, codigo: '' }))).select()); },
    async cambiarAlumno(id, cambios) { return ok(await sb.from('alumnos').update(cambios).eq('id', id).select().single()); },
    async borrarAlumno(id) { ok(await sb.from('alumnos').delete().eq('id', id)); },
    async agregarMov(m) { return ok(await sb.from('movs').insert(m).select().single()); },
    async borrarMov(id) { ok(await sb.from('movs').delete().eq('id', id)); },
    async agregarEquipo(e) { return ok(await sb.from('equipos').insert(e).select().single()); },
    async cambiarEquipo(id, cambios) { ok(await sb.from('equipos').update(cambios).eq('id', id)); },
    async borrarEquipo(id) { ok(await sb.from('equipos').delete().eq('id', id)); },
    async guardarInicio(fecha) { ok(await sb.from('ajustes').upsert({ clave: 'fecha_inicio', valor: fecha })); },
  };
}

function pruebaBackend() {
  const CLAVE = 'puntos-catecismo-prueba';
  const leer = () => JSON.parse(localStorage.getItem(CLAVE) || 'null') || { alumnos: [], marcas: [], movs: [], equipos: [], inicio: FECHA_INICIO };
  const escribir = d => localStorage.setItem(CLAVE, JSON.stringify(d));
  const cambiar = fn => { const d = leer(); const r = fn(d); escribir(d); return r; };
  const id = () => crypto.randomUUID();
  const mismaMarca = (x, m) => x.fecha === m.fecha && x.act === m.act && x.alumno_id === m.alumno_id;
  return {
    async sesion() { return sessionStorage.getItem(CLAVE + '-s') ? { prueba: true } : null; },
    async entrar() { sessionStorage.setItem(CLAVE + '-s', '1'); },
    async salir() { sessionStorage.removeItem(CLAVE + '-s'); },
    async cargar() { return leer(); },
    async guardarMarca(m) { cambiar(d => { d.marcas = d.marcas.filter(x => !mismaMarca(x, m)); d.marcas.push(m); }); },
    async borrarMarca(m) { cambiar(d => { d.marcas = d.marcas.filter(x => !mismaMarca(x, m)); }); },
    async agregarAlumnos(nombres) {
      return cambiar(d => {
        const usados = new Set(d.alumnos.map(a => a.codigo));
        const nuevos = nombres.map(nombre => { const codigo = nuevoCodigo(usados); usados.add(codigo); return { id: id(), nombre, codigo, equipo_id: null, activo: true, alta: new Date().toISOString().slice(0, 10) }; });
        d.alumnos.push(...nuevos);
        return nuevos;
      });
    },
    async cambiarAlumno(aid, cambios) {
      return cambiar(d => {
        const a = d.alumnos.find(x => x.id === aid);
        if (cambios.codigo === '') cambios = { ...cambios, codigo: nuevoCodigo(new Set(d.alumnos.map(x => x.codigo))) };
        Object.assign(a, cambios);
        return { ...a };
      });
    },
    async borrarAlumno(aid) { cambiar(d => { d.alumnos = d.alumnos.filter(a => a.id !== aid); d.marcas = d.marcas.filter(m => m.alumno_id !== aid); d.movs = d.movs.filter(m => m.alumno_id !== aid); }); },
    async agregarMov(m) { return cambiar(d => { const n = { id: id(), ...m }; d.movs.push(n); return n; }); },
    async borrarMov(mid) { cambiar(d => { d.movs = d.movs.filter(m => m.id !== mid); }); },
    async agregarEquipo(e) { return cambiar(d => { const n = { id: id(), ...e }; d.equipos.push(n); return n; }); },
    async cambiarEquipo(eid, c) { cambiar(d => { Object.assign(d.equipos.find(e => e.id === eid), c); }); },
    async borrarEquipo(eid) { cambiar(d => { d.equipos = d.equipos.filter(e => e.id !== eid); d.alumnos.forEach(a => { if (a.equipo_id === eid) a.equipo_id = null; }); }); },
    async guardarInicio(fecha) { cambiar(d => { d.inicio = fecha; }); },
  };
}

export async function conectar() {
  if (MODO_PRUEBA) return pruebaBackend();
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  return supabaseBackend(createClient(SUPABASE_URL, SUPABASE_ANON_KEY));
}
