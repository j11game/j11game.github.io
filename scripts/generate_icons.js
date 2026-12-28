// Pure Node.js script using built-in zlib to create valid PNG icons without external packages
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

function createPNG(width, height, isMaskable = false) {
  // Simple uncompressed or deflate PNG generator
  // PNG signature: 137 80 78 71 13 10 26 10
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  function crc32(buf) {
    let crc = -1;
    for (let i = 0; i < buf.length; i++) {
      let byte = buf[i];
      for (let j = 0; j < 8; j++) {
        const bit = (byte ^ crc) & 1;
        crc = (crc >>> 1) ^ (bit ? 0xedb88320 : 0);
        byte >>>= 1;
      }
    }
    return (crc ^ -1) >>> 0;
  }

  function makeChunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    const crc = crc32(Buffer.concat([typeBuf, data]));
    crcBuf.writeUInt32BE(crc, 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  // IHDR: width(4), height(4), bit depth(1), color type(1, 6=RGBA), comp(1), filter(1), interlace(1)
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.writeUInt8(8, 8); // 8-bit
  ihdr.writeUInt8(6, 9); // RGBA
  ihdr.writeUInt8(0, 10);
  ihdr.writeUInt8(0, 11);
  ihdr.writeUInt8(0, 12);
  const ihdrChunk = makeChunk('IHDR', ihdr);

  // Raw image data with scanline filter 0
  const rowSize = 1 + width * 4;
  const rawData = Buffer.alloc(rowSize * height);

  const cx = width / 2;
  const cy = height / 2;
  const borderSize = isMaskable ? 0 : Math.round(width * 0.08);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowSize;
    rawData[rowOffset] = 0; // Filter None

    for (let x = 0; x < width; x++) {
      const pxOffset = rowOffset + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Background
      let r = 15, g = 20, b = 28, a = 255;

      // Outer bezel
      const boxSize = width / 2 - borderSize;
      const inBox = Math.abs(dx) < boxSize && Math.abs(dy) < boxSize;

      if (inBox) {
        // CRT green screen area
        const screenWidth = boxSize * 0.85;
        const screenHeight = boxSize * 0.55;
        const screenTop = cy - boxSize * 0.75;
        const screenBottom = screenTop + screenHeight * 1.5;

        if (x > cx - screenWidth && x < cx + screenWidth && y > screenTop && y < screenBottom) {
          // Inside CRT screen
          const isBorder = (x < cx - screenWidth + 8 || x > cx + screenWidth - 8 || y < screenTop + 8 || y > screenBottom - 8);
          if (isBorder) {
            r = 56; g = 239; b = 125; // bright phosphor green
          } else {
            // Screen scanlines
            r = (y % 4 === 0) ? 10 : 20;
            g = (y % 4 === 0) ? 35 : 55;
            b = (y % 4 === 0) ? 20 : 30;

            // Simple pixel gamepad icon in center of screen
            if (dist < width * 0.14) {
              r = 56; g = 239; b = 125;
            }
          }
        } else if (y > screenBottom + 10 && y < cy + boxSize * 0.85) {
          // Controls area
          // D-Pad
          if (Math.abs(x - (cx - boxSize * 0.45)) < 16 && Math.abs(y - (cy + boxSize * 0.4)) < 40) {
            r = 70; g = 80; b = 95;
          } else if (Math.abs(x - (cx - boxSize * 0.45)) < 40 && Math.abs(y - (cy + boxSize * 0.4)) < 16) {
            r = 70; g = 80; b = 95;
          }
          // Buttons
          const b1Dist = Math.sqrt((x - (cx + boxSize * 0.35)) ** 2 + (y - (cy + boxSize * 0.45)) ** 2);
          const b2Dist = Math.sqrt((x - (cx + boxSize * 0.6)) ** 2 + (y - (cy + boxSize * 0.35)) ** 2);
          if (b1Dist < 18) {
            r = 230; g = 57; b = 70; // red action button
          } else if (b2Dist < 18) {
            r = 56; g = 239; b = 125; // green action button
          }
        }
      }

      rawData[pxOffset] = r;
      rawData[pxOffset + 1] = g;
      rawData[pxOffset + 2] = b;
      rawData[pxOffset + 3] = a;
    }
  }

  const compressedData = zlib.deflateSync(rawData);
  const idatChunk = makeChunk('IDAT', compressedData);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

const publicDir = path.resolve('public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), createPNG(192, 192, false));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), createPNG(512, 512, false));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), createPNG(512, 512, true));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), createPNG(180, 180, false));

console.log('Successfully generated all PWA PNG icons!');
