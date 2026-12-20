import fs from 'fs';
import path from 'path';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('December 19 PIN containment stubs', () => {
  test('production PIN stubs fail closed and never return a PIN field', () => {
    for (const file of [
      'containment/dec19/functions/reveal-student-pin.js',
      'containment/dec19/functions/reset-student-pin.js',
    ]) {
      const source = read(file);
      expect(source).toContain('403');
      expect(source).not.toMatch(/\bpin\s*:/);
    }
  });
});
