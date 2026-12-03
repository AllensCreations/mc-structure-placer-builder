type NbtTag =
  | { type: 1; value: number }
  | { type: 2; value: number }
  | { type: 3; value: number }
  | { type: 4; value: bigint }
  | { type: 5; value: number }
  | { type: 6; value: number }
  | { type: 7; value: Uint8Array }
  | { type: 8; value: string }
  | { type: 9; elemType: number; value: NbtTag[] }
  | { type: 10; value: Array<{ name: string; tag: NbtTag }> }
  | { type: 11; value: Int32Array }
  | { type: 12; value: BigInt64Array };

class ByteReader {
  private view: DataView;
  private bytes: Uint8Array;
  public offset = 0;

  constructor(buffer: ArrayBuffer) {
    this.bytes = new Uint8Array(buffer);
    this.view = new DataView(buffer);
  }

  readU8(): number {
    const v = this.view.getUint8(this.offset);
    this.offset += 1;
    return v;
  }

  readI8(): number {
    const v = this.view.getInt8(this.offset);
    this.offset += 1;
    return v;
  }

  readU16(): number {
    const v = this.view.getUint16(this.offset, true);
    this.offset += 2;
    return v;
  }

  readI16(): number {
    const v = this.view.getInt16(this.offset, true);
    this.offset += 2;
    return v;
  }

  readI32(): number {
    const v = this.view.getInt32(this.offset, true);
    this.offset += 4;
    return v;
  }

  readI64(): bigint {
    const v = this.view.getBigInt64(this.offset, true);
    this.offset += 8;
    return v;
  }

  readF32(): number {
    const v = this.view.getFloat32(this.offset, true);
    this.offset += 4;
    return v;
  }

  readF64(): number {
    const v = this.view.getFloat64(this.offset, true);
    this.offset += 8;
    return v;
  }

  readBytes(len: number): Uint8Array {
    const slice = this.bytes.slice(this.offset, this.offset + len);
    this.offset += len;
    return slice;
  }

  readString(): string {
    const len = this.readU16();
    const slice = this.readBytes(len);
    return new TextDecoder().decode(slice);
  }
}

class ByteWriter {
  private chunks: Uint8Array[] = [];

  writeU8(v: number): void {
    this.chunks.push(new Uint8Array([v & 0xff]));
  }

  writeI8(v: number): void {
    const buf = new ArrayBuffer(1);
    new DataView(buf).setInt8(0, v);
    this.chunks.push(new Uint8Array(buf));
  }

  writeU16(v: number): void {
    const buf = new ArrayBuffer(2);
    new DataView(buf).setUint16(0, v, true);
    this.chunks.push(new Uint8Array(buf));
  }

  writeI16(v: number): void {
    const buf = new ArrayBuffer(2);
    new DataView(buf).setInt16(0, v, true);
    this.chunks.push(new Uint8Array(buf));
  }

  writeI32(v: number): void {
    const buf = new ArrayBuffer(4);
    new DataView(buf).setInt32(0, v, true);
    this.chunks.push(new Uint8Array(buf));
  }

  writeI64(v: bigint): void {
    const buf = new ArrayBuffer(8);
    new DataView(buf).setBigInt64(0, v, true);
    this.chunks.push(new Uint8Array(buf));
  }

  writeF32(v: number): void {
    const buf = new ArrayBuffer(4);
    new DataView(buf).setFloat32(0, v, true);
    this.chunks.push(new Uint8Array(buf));
  }

  writeF64(v: number): void {
    const buf = new ArrayBuffer(8);
    new DataView(buf).setFloat64(0, v, true);
    this.chunks.push(new Uint8Array(buf));
  }

  writeBytes(bytes: Uint8Array): void {
    this.chunks.push(bytes);
  }

  writeString(s: string): void {
    const encoded = new TextEncoder().encode(s);
    this.writeU16(encoded.length);
    this.writeBytes(encoded);
  }

  toArrayBuffer(): ArrayBuffer {
    const total = this.chunks.reduce((sum, c) => sum + c.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of this.chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return out.buffer;
  }
}

function readTagPayload(reader: ByteReader, type: number): NbtTag {
  switch (type) {
    case 1:
      return { type: 1, value: reader.readI8() };
    case 2:
      return { type: 2, value: reader.readI16() };
    case 3:
      return { type: 3, value: reader.readI32() };
    case 4:
      return { type: 4, value: reader.readI64() };
    case 5:
      return { type: 5, value: reader.readF32() };
    case 6:
      return { type: 6, value: reader.readF64() };
    case 7: {
      const len = reader.readI32();
      return { type: 7, value: reader.readBytes(len) };
    }
    case 8:
      return { type: 8, value: reader.readString() };
    case 9: {
      const elemType = reader.readU8();
      const len = reader.readI32();
      const value: NbtTag[] = [];
      for (let i = 0; i < len; i += 1) {
        value.push(readTagPayload(reader, elemType));
      }
      return { type: 9, elemType, value };
    }
    case 10: {
      const value: Array<{ name: string; tag: NbtTag }> = [];
      while (true) {
        const childType = reader.readU8();
        if (childType === 0) break;
        const name = reader.readString();
        value.push({ name, tag: readTagPayload(reader, childType) });
      }
      return { type: 10, value };
    }
    case 11: {
      const len = reader.readI32();
      const arr = new Int32Array(len);
      for (let i = 0; i < len; i += 1) {
        arr[i] = reader.readI32();
      }
      return { type: 11, value: arr };
    }
    case 12: {
      const len = reader.readI32();
      const arr = new BigInt64Array(len);
      for (let i = 0; i < len; i += 1) {
        arr[i] = reader.readI64();
      }
      return { type: 12, value: arr };
    }
    default:
      throw new Error(`Unsupported NBT tag type: ${type}`);
  }
}

function writeTagPayload(writer: ByteWriter, tag: NbtTag): void {
  switch (tag.type) {
    case 1:
      writer.writeI8(tag.value);
      break;
    case 2:
      writer.writeI16(tag.value);
      break;
    case 3:
      writer.writeI32(tag.value);
      break;
    case 4:
      writer.writeI64(tag.value);
      break;
    case 5:
      writer.writeF32(tag.value);
      break;
    case 6:
      writer.writeF64(tag.value);
      break;
    case 7:
      writer.writeI32(tag.value.length);
      writer.writeBytes(tag.value);
      break;
    case 8:
      writer.writeString(tag.value);
      break;
    case 9:
      writer.writeU8(tag.elemType);
      writer.writeI32(tag.value.length);
      for (const item of tag.value) {
        writeTagPayload(writer, item);
      }
      break;
    case 10:
      for (const field of tag.value) {
        writer.writeU8(field.tag.type);
        writer.writeString(field.name);
        writeTagPayload(writer, field.tag);
      }
      writer.writeU8(0);
      break;
    case 11:
      writer.writeI32(tag.value.length);
      for (let i = 0; i < tag.value.length; i += 1) {
        writer.writeI32(tag.value[i]);
      }
      break;
    case 12:
      writer.writeI32(tag.value.length);
      for (let i = 0; i < tag.value.length; i += 1) {
        writer.writeI64(tag.value[i]);
      }
      break;
  }
}

function replaceStructureBlocksInPalette(tag: NbtTag): boolean {
  if (tag.type !== 10) return false;
  let changed = false;

  const structureField = tag.value.find((f) => f.name === "structure");
  if (!structureField || structureField.tag.type !== 10) return false;

  const paletteField = structureField.tag.value.find((f) => f.name === "palette");
  if (!paletteField || paletteField.tag.type !== 10) return false;

  for (const paletteGroup of paletteField.tag.value) {
    if (paletteGroup.tag.type !== 10) continue;
    const blockPalette = paletteGroup.tag.value.find((f) => f.name === "block_palette");
    if (!blockPalette || blockPalette.tag.type !== 9) continue;

    for (const entry of blockPalette.tag.value) {
      if (entry.type !== 10) continue;
      const nameField = entry.value.find((f) => f.name === "name");
      if (
        nameField &&
        nameField.tag.type === 8 &&
        nameField.tag.value === "minecraft:structure_block"
      ) {
        nameField.tag.value = "minecraft:air";
        const statesField = entry.value.find((f) => f.name === "states");
        if (statesField && statesField.tag.type === 10) {
          statesField.tag.value = [];
        }
        changed = true;
      }
    }
  }

  return changed;
}

/**
 * Replaces any `minecraft:structure_block` entries in a Bedrock `.mcstructure`
 * palette with `minecraft:air`. Falls back to the original buffer if parsing fails.
 */
export function stripStructureBlocksFromMcstructure(buffer: ArrayBuffer): ArrayBuffer {
  try {
    const reader = new ByteReader(buffer);
    const rootType = reader.readU8();
    if (rootType !== 10) return buffer;
    const rootName = reader.readString();
    const rootTag = readTagPayload(reader, rootType);

    if (!replaceStructureBlocksInPalette(rootTag)) {
      return buffer;
    }

    const writer = new ByteWriter();
    writer.writeU8(10);
    writer.writeString(rootName);
    writeTagPayload(writer, rootTag);
    return writer.toArrayBuffer();
  } catch {
    return buffer;
  }
}
