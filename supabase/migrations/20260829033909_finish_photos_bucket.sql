-- フィナーレ投影用の写真。読み取りは公開URL、書き込みは管理者が発行する
-- 署名付きアップロードURLだけを使うため、storage.objects の公開書込ポリシーは作らない。
insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'finish-photos',
  'finish-photos',
  true,
  15728640,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']::text[]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
