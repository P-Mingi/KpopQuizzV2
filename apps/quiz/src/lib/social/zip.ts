// SOCIAL-1 S1c: reads the .zip the kq-social conversation produces, in the browser (no new dependency: the central directory by hand,
// deflate through the platform's DecompressionStream). Stored and deflated entries only; encrypted, zip64 and other methods are refused.
// The limits keep a zip bomb out: at most MAX_ENTRIES files and MAX_TOTAL bytes once inflated.
export const MAX_ENTRIES = 200;
export const MAX_TOTAL = 25 * 1024 * 1024;

export interface ZipEntry {
  /** The file's own name, without its folders (drafts/2026-12-28/post-1.json gives post-1.json). */
  readonly name: string;
  readonly bytes: Uint8Array;
}

export class ZipRefused extends Error {}

const u16 = (b: Uint8Array, o: number): number => b[o]! | (b[o + 1]! << 8);
const u32 = (b: Uint8Array, o: number): number => (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0;

async function inflate(data: Uint8Array, expected: number): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const out = new Uint8Array(await new Response(stream).arrayBuffer());
  if (out.length !== expected) throw new ZipRefused('Fichier du zip abîmé (taille).');
  return out;
}

/** The files of the zip (folders, __MACOSX and hidden files left out). Throws ZipRefused with a French sentence. */
export async function unzip(b: Uint8Array): Promise<ZipEntry[]> {
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65_535); i--) {
    if (u32(b, i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new ZipRefused('Ce fichier n\'est pas un zip.');
  const count = u16(b, end + 10);
  const cdOffset = u32(b, end + 16);
  if (count === 0xffff || cdOffset === 0xffffffff) throw new ZipRefused('Zip64 non pris en charge : refaites un zip classique.');
  if (count > MAX_ENTRIES) throw new ZipRefused(`Trop de fichiers dans le zip (${MAX_ENTRIES} au plus).`);
  const out: ZipEntry[] = [];
  let total = 0;
  let p = cdOffset;
  for (let n = 0; n < count; n++) {
    if (p + 46 > b.length || u32(b, p) !== 0x02014b50) throw new ZipRefused('Zip abîmé (répertoire).');
    const flags = u16(b, p + 8);
    const method = u16(b, p + 10);
    const csize = u32(b, p + 20);
    const usize = u32(b, p + 24);
    const nameLen = u16(b, p + 28);
    const extraLen = u16(b, p + 30);
    const commentLen = u16(b, p + 32);
    const local = u32(b, p + 42);
    const path = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    const name = path.split('/').pop() ?? '';
    if (path.endsWith('/') || name === '' || name.startsWith('.') || path.startsWith('__MACOSX/')) continue;
    if (flags & 1) throw new ZipRefused('Zip chiffré refusé.');
    if (csize === 0xffffffff || usize === 0xffffffff) throw new ZipRefused('Zip64 non pris en charge : refaites un zip classique.');
    total += usize;
    if (total > MAX_TOTAL) throw new ZipRefused('Zip trop gros une fois décompressé (25 Mo au plus).');
    if (local + 30 > b.length || u32(b, local) !== 0x04034b50) throw new ZipRefused('Zip abîmé (en-tête).');
    const start = local + 30 + u16(b, local + 26) + u16(b, local + 28);
    const data = b.subarray(start, start + csize);
    if (data.length !== csize) throw new ZipRefused('Zip abîmé (données).');
    if (method === 0) {
      if (csize !== usize) throw new ZipRefused('Zip abîmé (taille).');
      out.push({ name, bytes: data.slice() });
    } else if (method === 8) {
      out.push({ name, bytes: await inflate(data, usize) });
    } else {
      throw new ZipRefused('Méthode de compression non prise en charge : refaites le zip (Deflate).');
    }
  }
  return out;
}
