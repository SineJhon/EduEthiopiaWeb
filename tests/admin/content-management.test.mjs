import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = new URL('../../', import.meta.url);
async function source(path) { return readFile(new URL(path, root), 'utf8'); }

test('content APIs keep admin and student access behind the established server actor checks', async () => {
  const [admin, student, files] = await Promise.all([
    source('src/app/api/admin/content/route.ts'),
    source('src/app/api/content/route.ts'),
    source('src/app/api/content/files/[id]/route.ts'),
  ]);
  assert.match(admin, /apiActor\(request, "admin"\)/);
  assert.match(student, /apiActor\(request, "student"\)/);
  assert.match(files, /apiActor\(request, "student"\)/);
  assert.match(files, /createSignedUrl\(path, 300/);
});

test('content management uses server paging, filters and does not physically delete file history', async () => {
  const [route, migration, upload] = await Promise.all([
    source('src/app/api/admin/content/route.ts'),
    source('supabase/migrations/20261217000500_educational_content_management.sql'),
    source('src/app/api/admin/content/files/route.ts'),
  ]);
  assert.match(route, /p_page: page, p_page_size: 25/);
  assert.match(route, /p_content_type: contentType, p_access: access/);
  assert.match(migration, /admin_set_content_access_tier/);
  assert.match(migration, /c\.is_free_preview or has_access/);
  assert.match(upload, /educational-materials/);
  assert.match(upload, /admin_attach_content_file/);
  assert.match(upload, /admin_attach_content_file/);
  assert.match(upload, /if \(newUpload && canonicalPath !== newUpload\)/);
  assert.doesNotMatch(migration, /delete\s+from\s+public\.educational_(content|files|file_blobs)/i);
});

test('Flutter online content remains additive and retains the bundled asset reader path', async () => {
  const flutter = path.resolve(process.cwd(), '../eduethiopia/lib');
  const [api, reader, screen, existing] = await Promise.all([
    readFile(path.join(flutter, 'core/services/backend_api.dart'), 'utf8'),
    readFile(path.join(flutter, 'features/modules/pdf_reader_screen.dart'), 'utf8'),
    readFile(path.join(flutter, 'features/modules/remote_content_library_screen.dart'), 'utf8'),
    readFile(path.join(flutter, 'features/modules/learning_module_screen.dart'), 'utf8'),
  ]);
  assert.match(api, /publishedContent\(\)/);
  assert.match(api, /\/api\/content\/files\/\$fileId/); // Uses the signed student file endpoint.
  assert.match(reader, /rootBundle\.load\(widget\.assetPath\)/);
  assert.match(reader, /localFilePath/);
  assert.match(screen, /PdfReaderScreen\(title:.*localFilePath:/s);
  assert.match(existing, /RemoteContentLibraryScreen/);
});
