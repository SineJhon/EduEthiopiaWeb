begin;
select plan(7);

select ok(
  (select prosecdef and proconfig @> array['search_path=""']
   from pg_catalog.pg_proc
   where oid='public.can_student_read_educational_storage_object(text)'::regprocedure),
  'storage predicate is security definer with an empty fixed search path'
);
select ok(
  has_function_privilege('authenticated','public.can_student_read_educational_storage_object(text)','execute')
  and not has_function_privilege('anon','public.can_student_read_educational_storage_object(text)','execute')
  and not has_function_privilege('service_role','public.can_student_read_educational_storage_object(text)','execute'),
  'only authenticated callers can invoke the scoped storage predicate'
);
select ok(
  not has_table_privilege('authenticated','public.educational_file_blobs','SELECT'),
  'the regression path does not grant broad blob-table SELECT access'
);

insert into public.universities(id,name,slug) values
  ('f0000000-0000-4000-8000-000000000001','Phase 4 Storage Test A','phase-4-storage-test-a'),
  ('f0000000-0000-4000-8000-000000000002','Phase 4 Storage Test B','phase-4-storage-test-b');

insert into auth.users(id,aud,role,email,encrypted_password,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
  ('f0000000-0000-4000-8000-000000000101','authenticated','authenticated','phase4-storage-authorized@example.test','','{}',
   '{"full_name":"Storage Authorized","university_id":"f0000000-0000-4000-8000-000000000001"}',now(),now()),
  ('f0000000-0000-4000-8000-000000000102','authenticated','authenticated','phase4-storage-no-entitlement@example.test','','{}',
   '{"full_name":"Storage No Entitlement","university_id":"f0000000-0000-4000-8000-000000000001"}',now(),now()),
  ('f0000000-0000-4000-8000-000000000103','authenticated','authenticated','phase4-storage-wrong-university@example.test','','{}',
   '{"full_name":"Storage Wrong University","university_id":"f0000000-0000-4000-8000-000000000002"}',now(),now()),
  ('f0000000-0000-4000-8000-000000000104','authenticated','authenticated','phase4-storage-admin@example.test','','{}',
   '{"full_name":"Storage Admin","university_id":"f0000000-0000-4000-8000-000000000001"}',now(),now());

update public.profiles set role='admin' where id='f0000000-0000-4000-8000-000000000104';
insert into public.student_entitlements(profile_id,scope,granted_by) values
  ('f0000000-0000-4000-8000-000000000101','whole_platform','f0000000-0000-4000-8000-000000000104'),
  ('f0000000-0000-4000-8000-000000000103','whole_platform','f0000000-0000-4000-8000-000000000104');

insert into public.educational_content(id,title,subject,content_type,university_id,status,created_by,updated_by) values
  ('f0000000-0000-4000-8000-000000000201','Published for A','Test subject','notes','f0000000-0000-4000-8000-000000000001','published','f0000000-0000-4000-8000-000000000104','f0000000-0000-4000-8000-000000000104'),
  ('f0000000-0000-4000-8000-000000000202','Published without entitlement','Test subject','notes','f0000000-0000-4000-8000-000000000001','published','f0000000-0000-4000-8000-000000000104','f0000000-0000-4000-8000-000000000104'),
  ('f0000000-0000-4000-8000-000000000203','Wrong university','Test subject','notes','f0000000-0000-4000-8000-000000000001','published','f0000000-0000-4000-8000-000000000104','f0000000-0000-4000-8000-000000000104'),
  ('f0000000-0000-4000-8000-000000000204','Draft content','Test subject','notes','f0000000-0000-4000-8000-000000000001','draft','f0000000-0000-4000-8000-000000000104','f0000000-0000-4000-8000-000000000104');

insert into public.educational_file_blobs(sha256,storage_path,mime_type,file_size,uploaded_by) values
  (repeat('a',64),'phase4-storage/allowed.pdf','application/pdf',128,'f0000000-0000-4000-8000-000000000104'),
  (repeat('b',64),'phase4-storage/no-entitlement.pdf','application/pdf',128,'f0000000-0000-4000-8000-000000000104'),
  (repeat('c',64),'phase4-storage/wrong-university.pdf','application/pdf',128,'f0000000-0000-4000-8000-000000000104'),
  (repeat('d',64),'phase4-storage/draft.pdf','application/pdf',128,'f0000000-0000-4000-8000-000000000104');
insert into public.educational_files(content_id,sha256,original_filename,uploaded_by) values
  ('f0000000-0000-4000-8000-000000000201',repeat('a',64),'allowed.pdf','f0000000-0000-4000-8000-000000000104'),
  ('f0000000-0000-4000-8000-000000000202',repeat('b',64),'no-entitlement.pdf','f0000000-0000-4000-8000-000000000104'),
  ('f0000000-0000-4000-8000-000000000203',repeat('c',64),'wrong-university.pdf','f0000000-0000-4000-8000-000000000104'),
  ('f0000000-0000-4000-8000-000000000204',repeat('d',64),'draft.pdf','f0000000-0000-4000-8000-000000000104');
update public.educational_content content
set current_file_id=file_record.id
from public.educational_files file_record
where file_record.content_id=content.id;

insert into storage.objects(bucket_id,name,owner_id) values
  ('educational-materials','phase4-storage/allowed.pdf','f0000000-0000-4000-8000-000000000104'),
  ('educational-materials','phase4-storage/no-entitlement.pdf','f0000000-0000-4000-8000-000000000104'),
  ('educational-materials','phase4-storage/wrong-university.pdf','f0000000-0000-4000-8000-000000000104'),
  ('educational-materials','phase4-storage/draft.pdf','f0000000-0000-4000-8000-000000000104');

set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000101',true);
select is((select count(*)::integer from storage.objects where bucket_id='educational-materials' and name like 'phase4-storage/%'),1,
  'eligible student can read only the published file in their university');

select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000102',true);
select is((select count(*)::integer from storage.objects where bucket_id='educational-materials' and name like 'phase4-storage/%'),0,
  'student without a permanent entitlement cannot read published files');

select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000103',true);
select is((select count(*)::integer from storage.objects where bucket_id='educational-materials' and name like 'phase4-storage/%'),0,
  'entitled student at a different university cannot read university-scoped files');

select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000104',true);
select is((select count(*)::integer from storage.objects where bucket_id='educational-materials' and name like 'phase4-storage/%'),4,
  'administrator retains access to educational storage objects');

select * from finish();
rollback;
