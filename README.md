# Puntos del catecismo

Sistema de puntos para los alumnos del catecismo: pase de lista, conducta, saldos y, más adelante, la vista de cada alumno con su código personal y la tienda de premios.

- **Página del catequista:** `admin/` (pase de lista, alumnos, resumen y ajustes). Solo entra el catequista con su correo y contraseña.
- **Página de alumnos:** `index.html` (etapa 2, todavía en preparación).
- **Datos:** Supabase. Este repositorio no guarda ningún dato de alumnos.

## Etapas

1. **Base** (lista): alumnos, pase de lista con conducta y puntualidad, sumas, descuentos, canjes y saldos. Equipos opcionales.
2. **Vista de alumnos:** entrar con el código de 6 caracteres, "Mi progreso", top 10 y liga de equipos; la posición del 11 en adelante solo la ve cada quien.
3. **Tienda:** un solo canje en mayo o junio.

## Puesta en marcha

1. Crear un proyecto en [supabase.com](https://supabase.com).
2. En *Authentication › Users*, crear el usuario del catequista (correo y contraseña) y apagar *Allow new users to sign up*.
3. En *SQL Editor*, pegar y correr `supabase/schema.sql`. Quien ya tenga usuario queda como administrador.
4. Poner el *Project URL* y la clave *anon public* en `assets/config.js`.
5. Publicar con GitHub Pages (*Settings › Pages › Deploy from a branch › main*).

Sin datos en `assets/config.js`, la página funciona en **modo de prueba** y guarda todo solo en el navegador.

## Reglas de puntos

Están en `assets/reglas.js` y, para la etapa 2, en la vista `v_historial` de `supabase/schema.sql`. Si cambia un número, hay que cambiarlo en los dos. La prueba `tests/comparar-sql.mjs` comprueba que ambos den los mismos saldos:

```
PGURL="-h localhost -U postgres" node tests/comparar-sql.mjs
```
