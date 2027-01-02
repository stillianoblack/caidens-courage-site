const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const SOURCE_DIR = path.join(ROOT, 'assets/courage-gallery/classroom-preview');
const PUBLIC_DIR = path.join(ROOT, 'public/images/courage-gallery/classroom-preview');
const BUILD_DIR = path.join(process.env.BUILD_PATH || path.join(ROOT, 'build'), 'images/courage-gallery/classroom-preview');
const LEGACY_PUBLIC_DIR = path.join(ROOT, 'public/images/courage-gallery/gallery-student-coloring');

function previewAssetsAllowed() {
  const context = String(process.env.CONTEXT || '').trim().toLowerCase();
  if (context === 'production') return false;
  return process.env.COURAGE_CLASSROOM_GALLERY_PUBLISH === 'true';
}

function removeDir(directory) {
  fs.rmSync(directory, { recursive: true, force: true });
}

function copyPreviewAssets() {
  if (!fs.existsSync(SOURCE_DIR)) {
    removeDir(PUBLIC_DIR);
    removeDir(BUILD_DIR);
    console.log('Classroom gallery assets remain unpublished.');
    return;
  }
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  for (const file of fs.readdirSync(SOURCE_DIR)) {
    fs.copyFileSync(path.join(SOURCE_DIR, file), path.join(PUBLIC_DIR, file));
  }
}

const allowed = previewAssetsAllowed();
removeDir(LEGACY_PUBLIC_DIR);
if (allowed) {
  copyPreviewAssets();
  console.log('Classroom gallery preview assets are available for non-production review.');
} else {
  removeDir(PUBLIC_DIR);
  removeDir(BUILD_DIR);
  console.log('Classroom gallery assets remain unpublished.');
}
