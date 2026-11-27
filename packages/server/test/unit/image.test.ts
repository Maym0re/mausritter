import { describe, expect, it } from 'vitest';
import { sniffImage } from '../../src/assets/image';

const PNG_1x1 = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  ),
);

function jpeg(width: number, height: number) {
  // SOI, an APP0 segment to skip, then SOF0 with the frame size.
  return Uint8Array.from([
    0xff,
    0xd8,
    0xff,
    0xe0,
    0x00,
    0x10,
    ...Buffer.from('JFIF\0'),
    1,
    1,
    0,
    0,
    1,
    0,
    1,
    0,
    0,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    3,
    1,
    0x22,
    0,
    2,
    0x11,
    1,
    3,
    0x11,
    1,
  ]);
}

function riff(chunk: string, payload: number[]) {
  const body = [...Buffer.from('WEBP'), ...Buffer.from(chunk), 0, 0, 0, 0, ...payload];
  return Uint8Array.from([...Buffer.from('RIFF'), 0, 0, 0, 0, ...body, ...new Array(8).fill(0)]);
}

describe('sniffImage', () => {
  it('reads PNG dimensions', () => {
    expect(sniffImage(PNG_1x1)).toEqual({ contentType: 'image/png', width: 1, height: 1 });
  });

  it('reads JPEG dimensions past other segments', () => {
    expect(sniffImage(jpeg(640, 480))).toEqual({ contentType: 'image/jpeg', width: 640, height: 480 });
  });

  it('reads WebP (extended, lossless and lossy) dimensions', () => {
    // VP8X: flags + reserved (4 bytes), then width-1 and height-1 as 24-bit little endian.
    expect(sniffImage(riff('VP8X', [0, 0, 0, 0, 0xff, 0x01, 0, 0x2b, 0x01, 0]))).toEqual({
      contentType: 'image/webp',
      width: 512,
      height: 300,
    });
    // VP8L: signature 0x2f, then 14 bits width-1 and 14 bits height-1.
    const bits = (99 & 0x3fff) | ((49 & 0x3fff) << 14);
    expect(
      sniffImage(
        riff('VP8L', [0x2f, bits & 0xff, (bits >> 8) & 0xff, (bits >> 16) & 0xff, (bits >>> 24) & 0xff]),
      ),
    ).toEqual({
      contentType: 'image/webp',
      width: 100,
      height: 50,
    });
    // VP8 (lossy): frame tag (3 bytes), start code 9d 01 2a, then 14-bit width and height.
    expect(sniffImage(riff('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, 0x40, 0x01, 0xf0, 0x00]))).toEqual({
      contentType: 'image/webp',
      width: 320,
      height: 240,
    });
  });

  it('rejects anything else, including a renamed text file and a zero-size header', () => {
    expect(sniffImage(Uint8Array.from(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')))).toBeNull();
    expect(sniffImage(Uint8Array.from(Buffer.from('GIF89a\x01\x00\x01\x00')))).toBeNull();
    expect(sniffImage(new Uint8Array(0))).toBeNull();
    expect(sniffImage(jpeg(0, 0))).toBeNull();
  });
});
