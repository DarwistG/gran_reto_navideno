# El Gran Reto Navideño

Aplicación web de trivia en vivo para Google Meet. Frontend: Vite + JavaScript. Backend: Supabase.

## 1. Crear Supabase
1. Crea un proyecto en https://supabase.com.
2. Abre SQL Editor y ejecuta `supabase/schema.sql`.
3. En Project Settings > API copia Project URL y publishable key.
4. En Authentication > Users crea el usuario administrador (correo y contraseña).
5. En Database > Publications / Realtime habilita `game` y `questions` para actualizaciones en vivo.

## 2. Ejecutar localmente
```bash
npm install
cp .env.example .env.local
```
Completa `.env.local` con:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Luego:
```bash
npm run dev
```

Código de concurso inicial: `NAVIDAD26`.
Participantes: abren la raíz del sitio y usan ese código.
Administrador: abre `/admin` y entra con el usuario creado en Supabase Auth.

## 3. Publicar en Vercel
1. Sube esta carpeta a un repositorio GitHub.
2. Entra a https://vercel.com y crea un proyecto importando el repositorio.
3. Agrega las variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en Environment Variables.
4. Pulsa Deploy. Vercel generará el enlace público.

## Importante: seguridad antes de usarlo en un evento real
Este es un prototipo inicial para validar flujo y diseño. Las políticas SQL incluidas son permisivas para facilitar la prueba: la clave correcta de cada pregunta y las respuestas no deben quedar expuestas a participantes. Antes de compartirlo públicamente hay que sustituir esas políticas por funciones RPC/Edge Functions que validen el código, acepten respuestas y calculen puntajes en servidor, y limitar las lecturas de administración a usuarios autorizados. No uses este prototipo tal cual con información sensible ni para una competencia con premios de valor.
