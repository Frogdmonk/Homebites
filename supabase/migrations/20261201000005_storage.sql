-- HomeBite · 005 · photo storage (hosted Supabase only; spec.md §21.7)
-- avatars/<user id>/...  profile photos (customers' review photo, chefs' profile photo)
-- dishes/<user id>/...   chefs' dish photos
-- Anyone signed in can view (public buckets); people can only upload/replace/delete inside their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
       ('dishes', 'dishes', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists homebite_photos_insert on storage.objects;
drop policy if exists homebite_photos_update on storage.objects;
drop policy if exists homebite_photos_delete on storage.objects;
create policy homebite_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars', 'dishes') and (storage.foldername(name))[1] = auth.uid()::text);
create policy homebite_photos_update on storage.objects for update to authenticated
  using (bucket_id in ('avatars', 'dishes') and (storage.foldername(name))[1] = auth.uid()::text);
create policy homebite_photos_delete on storage.objects for delete to authenticated
  using (bucket_id in ('avatars', 'dishes') and (storage.foldername(name))[1] = auth.uid()::text);
