import { describe, expect, it } from 'vitest';
import { MemoryFolder } from './memfs';

const folder = () => new MemoryFolder('/work', 'skill', 'posix');

describe('the folder a model writes a package in', () => {
  it('holds a limited number of files, and still lets one it has be changed', async () => {
    const f = folder();
    for (let i = 0; i < 400; i++) await f.provider.writeFile(`/work/skill/part-${i}.md`, 'x');
    await expect(f.provider.writeFile('/work/skill/one-more.md', 'x')).rejects.toThrow('at most 400 files');
    await f.provider.writeFile('/work/skill/part-0.md', 'changed');
    expect(f.files.get('part-0.md')).toBe('changed');
  });

  it('holds a limited amount of text in all, counting a file once however often it is written', async () => {
    const f = folder();
    const large = 'x'.repeat(4_000_000);
    for (let i = 0; i < 12; i++) await f.provider.writeFile('/work/skill/same.md', large);
    for (let i = 1; i < 10; i++) await f.provider.writeFile(`/work/skill/part-${i}.md`, large);
    await expect(f.provider.appendFile('/work/skill/last.md', large)).rejects.toThrow('too large');
    expect(f.files.size).toBe(10);
  });
});
