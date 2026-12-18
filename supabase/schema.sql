-- Ejecuta este archivo en Supabase > SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.game (
 id uuid primary key default gen_random_uuid(),
 title text not null default 'El Gran Reto Navideño',
 join_code text not null unique,
 is_open boolean not null default true,
 active_question_id uuid,
 created_at timestamptz not null default now()
);
create table if not exists public.participants (
 id uuid primary key default gen_random_uuid(),
 game_id uuid not null references public.game(id) on delete cascade,
 display_name text not null,
 created_at timestamptz not null default now()
);
create table if not exists public.questions (
 id uuid primary key default gen_random_uuid(),
 game_id uuid not null references public.game(id) on delete cascade,
 sort_order int not null,
 prompt text not null,
 options jsonb not null,
 correct_option int not null check(correct_option between 0 and 3),
 points int not null default 10,
 activated boolean not null default false,
 revealed boolean not null default false
);
create table if not exists public.answers (
 id uuid primary key default gen_random_uuid(),
 question_id uuid not null references public.questions(id) on delete cascade,
 participant_id uuid not null references public.participants(id) on delete cascade,
 selected_option int not null check(selected_option between 0 and 3),
 created_at timestamptz not null default now(),
 unique(question_id,participant_id)
);

alter table public.game enable row level security;
alter table public.participants enable row level security;
alter table public.questions enable row level security;
alter table public.answers enable row level security;

-- Políticas iniciales para la experiencia de prueba.
-- IMPORTANTE: antes de un concurso real, endurecer las políticas para no exponer
-- correct_option ni permitir que un usuario manipule puntajes desde el navegador.
create policy "public read game" on public.game for select to anon, authenticated using (true);
create policy "public join" on public.participants for insert to anon, authenticated with check (true);
create policy "public read participants" on public.participants for select to anon, authenticated using (true);
create policy "public read questions" on public.questions for select to anon, authenticated using (true);
create policy "public answer" on public.answers for insert to anon, authenticated with check (true);
create policy "public read answers" on public.answers for select to anon, authenticated using (true);
create policy "admin update game" on public.game for update to authenticated using (auth.uid() is not null) with check (auth.uid() is not null);
create policy "admin update questions" on public.questions for update to authenticated using (auth.uid() is not null) with check (auth.uid() is not null);

-- Datos de demostración: cambia el código si lo deseas.
insert into public.game (title,join_code) values ('El Gran Reto Navideño','NAVIDAD26')
on conflict (join_code) do nothing;

do $$
declare gid uuid;
begin
 select id into gid from public.game where join_code='NAVIDAD26';
 if not exists(select 1 from public.questions where game_id=gid) then
 insert into public.questions(game_id,sort_order,prompt,options,correct_option,points) values
 (gid,1,'Un compañero comete un error en una reunión y otros se burlan. ¿Qué demuestra respeto?','["Reírse para encajar","Evitar las burlas y apoyarlo","Ignorarlo","Exponer más el error"]',1,10),
 (gid,2,'Un compañero atraviesa un momento difícil. ¿Cómo demuestras empatía?','["Minimizar su problema","Evitarlo","Escucharlo sin juzgar","Decirle qué debe sentir"]',2,10),
 (gid,3,'Alguien expresa una opinión contraria a la tuya. ¿Qué haces?','["Interrumpir","Escuchar su argumento","Ignorarlo","Descalificarlo"]',1,10),
 (gid,4,'Una persona nueva necesita ayuda con una herramienta. ¿Qué haces?','["Decirle que investigue","Hacerle sentir mal","Explicarle cómo funciona","Ignorarla"]',2,10),
 (gid,5,'¿Qué acción representa respeto y empatía?','["Escuchar y tratar de comprender","Imponer tu opinión","Burlarse del error","Excluir a quien discrepa"]',0,10),
 (gid,6,'Un compañero no responde enseguida tus mensajes. ¿Qué haces?','["Asumir mala intención","Reclamar molesto","Preguntar amablemente","Quejarte con otros"]',2,10),
 (gid,7,'¿Qué significa respetar las diferencias?','["Aceptar solo a la mayoría","Valorar perspectivas distintas","Evitar a quien piensa diferente","Hacer que todos piensen igual"]',1,10),
 (gid,8,'Alguien interrumpe constantemente a un compañero en Meet. ¿Qué haces?','["Interrumpir también","Ignorarlo","Darle espacio para terminar","Salir de la reunión"]',2,10),
 (gid,9,'¿Cuál frase representa mejor la empatía?','["Todos deben pensar igual","Intentar comprender antes de juzgar","Cada quien está solo","No es mi problema"]',1,10);
 end if;
end $$;

-- Habilitar eventos realtime para estas tablas desde Database > Publications si no aparecen.
