const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = process.cwd();
const SOURCE_DIR = path.join(ROOT, 'assets/courage-gallery/classroom-originals');
const OUTPUT_DIR = path.join(ROOT, 'assets/courage-gallery/classroom-preview');
const WIDTHS = [480, 960, 1600];

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const files = fs.readdirSync(SOURCE_DIR).filter((name) => name.endsWith('.webp'));
  for (const file of files) {
    const stem = file.replace(/\.webp$/i, '');
    for (const width of WIDTHS) {
      const destination = path.join(OUTPUT_DIR, `${stem}_${width}.webp`);
      await sharp(path.join(SOURCE_DIR, file))
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(destination);
    }
  }
  console.log(`Wrote ${files.length * WIDTHS.length} classroom gallery derivatives.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
