import { crc32 } from "./zip";

/** Tells programs how large a picture is meant to be printed. Without it, most print it at 96 or 72 dots per inch. */

type Bytes = Uint8Array<ArrayBuffer>;
const text = (bytes: Uint8Array, from: number, count: number) => String.fromCharCode(...bytes.subarray(from, from + count));

/** `side` pixels are to become `width` metres. A picture that is built in another way than usual stays as it is. */
export function withDensity(bytes: Bytes, side: number, width: number): Bytes {
  if (text(bytes, 1, 3) === "PNG" && text(bytes, 12, 4) === "IHDR") {
    const chunk = new Uint8Array(21);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, 9);
    chunk.set([112, 72, 89, 115], 4); // pHYs
    view.setUint32(8, Math.round(side / width));
    view.setUint32(12, Math.round(side / width));
    chunk[16] = 1; // per metre
    view.setUint32(17, crc32(chunk.subarray(4, 17)));
    // Right behind the header, which is always 33 bytes long.
    const out = new Uint8Array(bytes.length + chunk.length);
    out.set(bytes.subarray(0, 33));
    out.set(chunk, 33);
    out.set(bytes.subarray(33), 33 + chunk.length);
    return out;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && text(bytes, 6, 5) === "JFIF\0") {
    const out = bytes.slice();
    const view = new DataView(out.buffer);
    out[13] = 1; // per inch
    view.setUint16(14, Math.round((side / width) * 0.0254));
    view.setUint16(16, Math.round((side / width) * 0.0254));
    return out;
  }
  return bytes;
}
