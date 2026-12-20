// GLB 2.0 with one embedded buffer. Keep every view and accessor independent,
// including their indices: only the byte ranges in the BIN chunk may be shared.
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const aligned = n => Math.ceil(n / 4) * 4;

function readGlb(bytes) {
  if (bytes.length < 28 || bytes.toString('ascii', 0, 4) !== 'glTF' ||
      bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length ||
      bytes.readUInt32LE(16) !== JSON_CHUNK) return;
  const end = 20 + bytes.readUInt32LE(12);
  if (end % 4 || end + 8 > bytes.length || bytes.readUInt32LE(end + 4) !== BIN_CHUNK ||
      end + 8 + bytes.readUInt32LE(end) !== bytes.length) return;
  const doc = JSON.parse(bytes.toString('utf8', 20, end).trimEnd());
  if (doc.buffers?.length !== 1 || doc.buffers[0].uri !== undefined ||
      !doc.bufferViews?.length || doc.extensionsUsed?.some(e => e !== 'KHR_materials_emissive_strength')) return;
  const size = doc.buffers[0].byteLength;
  if (!Number.isSafeInteger(size) || size <= 0 || aligned(size) !== bytes.length - end - 8) return;
  const data = bytes.subarray(end + 8, end + 8 + size);
  const slices = [];
  for (const view of doc.bufferViews) {
    const { buffer, byteOffset = 0, byteLength } = view;
    if (buffer !== 0 || !Number.isSafeInteger(byteOffset) || byteOffset < 0 || byteOffset % 4 ||
        !Number.isSafeInteger(byteLength) || byteLength <= 0 || byteOffset + byteLength > size) return;
    slices.push(data.subarray(byteOffset, byteOffset + byteLength));
  }
  return { doc, slices };
}

export function packGlb(bytes) {
  const input = readGlb(bytes);
  if (!input) return bytes;
  const { doc, slices } = input;
  const offsets = new Map();
  let size = 0;
  for (const [i, slice] of slices.entries()) {
    // Exact binary keys avoid approximate geometry comparisons or hash collisions.
    const key = slice.toString('base64');
    if (!offsets.has(key)) {
      const start = aligned(size);
      offsets.set(key, start);
      size = start + slice.length;
    }
    doc.bufferViews[i].byteOffset = offsets.get(key);
  }
  if (offsets.size === slices.length || size >= doc.buffers[0].byteLength) return bytes;
  doc.buffers[0].byteLength = size;
  const json = Buffer.from(JSON.stringify(doc, (_, value) =>
    // JSON.stringify otherwise normalizes negative zero in accessor bounds.
    Object.is(value, -0) ? JSON.rawJSON('-0') : value));
  const end = 20 + aligned(json.length);
  const total = end + 8 + aligned(size);
  if (total >= bytes.length) return bytes;
  const output = Buffer.alloc(total);
  bytes.copy(output, 0, 0, 20);
  output.writeUInt32LE(total, 8);
  output.writeUInt32LE(end - 20, 12);
  json.copy(output, 20);
  output.fill(0x20, 20 + json.length, end);
  output.writeUInt32LE(aligned(size), end);
  output.writeUInt32LE(BIN_CHUNK, end + 4);
  for (const [i, slice] of slices.entries()) {
    slice.copy(output, end + 8 + doc.bufferViews[i].byteOffset);
  }
  const result = readGlb(output);
  if (!result || slices.some((slice, i) => !slice.equals(result.slices[i]))) {
    throw new Error('GLB bufferView mismatch');
  }
  return output;
}
