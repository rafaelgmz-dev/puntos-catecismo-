-- Sistema de puntos del catecismo: base de datos (Supabase / PostgreSQL)
-- Cómo usarlo: en Supabase abre "SQL Editor", pega todo este archivo y pulsa "Run".
-- Antes crea tu usuario en Authentication > Users > Add user: al final de este
-- archivo, los usuarios que ya existan quedan como administradores.
-- Se puede volver a correr sin borrar datos.

create extension if not exists pgcrypto;

-- ---------- Tablas ----------

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table if not exists public.ajustes (
  clave text primary key,
  valor jsonb not null
);

create table if not exists public.equipos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(nombre) between 1 and 40),
  color text not null default '#2563EB',
  creado timestamptz not null default now()
);

create table if not exists public.alumnos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(nombre) between 1 and 80),
  codigo char(6) not null unique,
  equipo_id uuid references public.equipos (id) on delete set null,
  activo boolean not null default true,
  alta date not null default current_date
);

-- Pase de lista: una fila por alumno, fecha y actividad.
-- a: 1 asistió, 2 falta justificada. p: puntual. c: conducta (0 a 10).
create table if not exists public.marcas (
  fecha date not null,
  act text not null check (act in ('clase','misa','misaesp','retiro','conviv','serv','servx','aux')),
  alumno_id uuid not null references public.alumnos (id) on delete cascade,
  a smallint not null check (a in (1, 2)),
  p boolean not null default false,
  c smallint not null default 0 check (c between 0 and 10),
  primary key (fecha, act, alumno_id)
);

-- Sumas, descuentos y canjes hechos a mano (puntos con signo).
create table if not exists public.movs (
  id uuid primary key default gen_random_uuid(),
  alumno_id uuid not null references public.alumnos (id) on delete cascade,
  tipo text not null check (tipo in ('suma', 'desc', 'canje')),
  concepto text not null check (length(concepto) between 1 and 80),
  nota text not null default '' check (length(nota) <= 120),
  puntos integer not null check (puntos <> 0),
  fecha date not null default current_date,
  creado timestamptz not null default now()
);

create index if not exists movs_alumno on public.movs (alumno_id);
create index if not exists marcas_alumno on public.marcas (alumno_id);

insert into public.ajustes (clave, valor) values ('fecha_inicio', '"2027-01-01"')
on conflict (clave) do nothing;

-- ---------- Código personal de 6 caracteres ----------

create or replace function public.nuevo_codigo() returns char(6)
language plpgsql volatile set search_path = public as $$
declare
  letras constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(letras, 1 + floor(random() * length(letras))::int, 1);
    end loop;
    exit when not exists (select 1 from public.alumnos where codigo = c);
  end loop;
  return c;
end $$;

create or replace function public.poner_codigo() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.codigo is null or new.codigo = '' then
    new.codigo := public.nuevo_codigo();
  end if;
  new.codigo := upper(new.codigo);
  return new;
end $$;

drop trigger if exists alumnos_codigo on public.alumnos;
create trigger alumnos_codigo before insert or update of codigo on public.alumnos
for each row execute function public.poner_codigo();

-- ---------- Seguridad: solo el administrador lee y escribe ----------

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

alter table public.admins  enable row level security;
alter table public.ajustes enable row level security;
alter table public.equipos enable row level security;
alter table public.alumnos enable row level security;
alter table public.marcas  enable row level security;
alter table public.movs    enable row level security;

do $$
declare t text;
begin
  foreach t in array array['ajustes','equipos','alumnos','marcas','movs'] loop
    execute format('drop policy if exists admin_todo on public.%I', t);
    execute format('create policy admin_todo on public.%I for all to authenticated using (public.es_admin()) with check (public.es_admin())', t);
  end loop;
end $$;

-- ---------- Cálculo de puntos (mismas reglas que assets/reglas.js) ----------
-- Se usará en la etapa 2 para que cada alumno vea su progreso con su código.

create or replace view public.v_historial with (security_invoker = true) as
with ini as (
  select coalesce((select (valor #>> '{}')::date from public.ajustes where clave = 'fecha_inicio'), date '2000-01-01') as d
),
activos as (select count(*) as n from public.alumnos where activo),
acts (k, nombre, base, clase, grupo, servicio) as (values
  ('clase',   'Clase',              10, true,  false, false),
  ('misa',    'Misa dominical',     10, false, false, false),
  ('misaesp', 'Misa especial',      10, false, false, false),
  ('retiro',  'Retiro',             30, false, true,  false),
  ('conviv',  'Convivencia',        20, false, false, false),
  ('serv',    'Servicio',           15, false, true,  true),
  ('servx',   'Servicio fuera',     25, false, true,  true),
  ('aux',     'Auxiliar con niños', 25, false, false, true)
),
m as (
  select mk.*, ac.nombre, ac.base, ac.clase, ac.grupo, ac.servicio
  from public.marcas mk
  join acts ac on ac.k = mk.act
  cross join ini
  where mk.fecha >= ini.d
),
presentes as (
  select fecha, act, count(*) filter (where a = 1) as n from m group by fecha, act
),
calc as (
  select m.*,
    case when m.a = 1 and m.servicio then
      row_number() over (partition by m.alumno_id, date_trunc('month', m.fecha), (m.a = 1 and m.servicio)
                         order by m.fecha, m.act collate "C")
    end as n_serv,
    (m.grupo and act.n > 0 and pr.n >= ceil(act.n * 0.8)) as bono
  from m
  join presentes pr using (fecha, act)
  cross join activos act
),
pase as (
  select alumno_id, fecha,
    case
      when a = 1 then
        (case when servicio and n_serv > 3 then 0 else base end)
        + (case when clase and p then 2 else 0 end)
        + (case when clase then least(c, 10) else 0 end)
        + (case when bono then 10 else 0 end)
      else 5
    end as puntos,
    nombre || coalesce(' (' || nullif(concat_ws(', ',
      case when a = 1 and servicio and n_serv > 3 then 'ya tenía 3 servicios en el mes' end,
      case when a = 1 and clase and p then 'puntual' end,
      case when a = 1 and clase and c > 0 then 'conducta ' || least(c, 10) end,
      case when a = 1 and bono then 'bono de grupo' end,
      case when a = 2 then 'falta justificada' end), '') || ')', '') as texto,
    'pase'::text as tipo
  from calc
  where a = 1 or (a = 2 and clase)
)
select alumno_id, fecha, puntos, texto, tipo from pase
union all
select mv.alumno_id, mv.fecha, mv.puntos,
       mv.concepto || case when mv.nota <> '' then ' · ' || mv.nota else '' end, mv.tipo
from public.movs mv cross join ini
where mv.fecha >= ini.d;

create or replace view public.v_saldos with (security_invoker = true) as
select al.id as alumno_id, al.nombre, al.equipo_id, al.activo,
  coalesce(sum(h.puntos), 0)::int as saldo,
  coalesce(-sum(h.puntos) filter (where h.tipo = 'canje'), 0)::int as canjeados
from public.alumnos al
left join public.v_historial h on h.alumno_id = al.id
group by al.id;

-- ---------- Permisos ----------
revoke all on public.admins from anon, authenticated;
revoke all on public.v_historial, public.v_saldos from anon;
grant select on public.v_historial, public.v_saldos to authenticated;

-- Quien ya tenga usuario en Authentication queda como administrador.
insert into public.admins (user_id) select id from auth.users on conflict do nothing;
