-- Noor Parfum · Fotos de productos subidas desde la app
-- Ejecutar una vez en Supabase › SQL Editor (después de 006_sellos_por_compra.sql).
--
-- Crea la carpeta pública "catalogo" en Supabase Storage. Cualquiera puede VER las fotos
-- (el catálogo es público), pero solo los dueños pueden subir, cambiar o borrar.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalogo', 'catalogo', true, 3145728, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists catalogo_fotos_subir on storage.objects;
create policy catalogo_fotos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'catalogo' and public.es_dueno());

drop policy if exists catalogo_fotos_cambiar on storage.objects;
create policy catalogo_fotos_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'catalogo' and public.es_dueno());

drop policy if exists catalogo_fotos_borrar on storage.objects;
create policy catalogo_fotos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'catalogo' and public.es_dueno());
