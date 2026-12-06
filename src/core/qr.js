/* ==========================================================================
   YUJIN's Desk v5.6 — Pure-Offline ISO-18004 QR Code SVG Generator
   - Zero external dependencies · Byte mode · ECC Level L · Versions 1–20
   - Generates crisp high-contrast SVG QR codes for Device Pairing & Sharing
   ========================================================================== */

// [version, totalDataBytes, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignmentCoords]
const QR_VER_TABLE = [
  [1,  19,  7, 1,  19, 0,   0, []],
  [2,  34, 10, 1,  34, 0,   0, [6, 18]],
  [3,  55, 15, 1,  55, 0,   0, [6, 22]],
  [4,  80, 20, 1,  80, 0,   0, [6, 26]],
  [5, 108, 26, 1, 108, 0,   0, [6, 30]],
  [6, 136, 18, 2,  68, 0,   0, [6, 34]],
  [7, 156, 20, 2,  78, 0,   0, [6, 22, 38]],
  [8, 194, 24, 2,  97, 0,   0, [6, 24, 42]],
  [9, 232, 30, 2, 116, 0,   0, [6, 26, 46]],
  [10, 274, 18, 2,  68, 2,  69, [6, 28, 50]],
  [11, 324, 20, 4,  81, 0,   0, [6, 30, 54]],
  [12, 370, 24, 2,  92, 2,  93, [6, 32, 58]],
  [13, 428, 26, 4, 107, 0,   0, [6, 34, 62]],
  [14, 461, 30, 3, 115, 1, 116, [6, 26, 46, 66]],
  [15, 523, 22, 5,  87, 1,  88, [6, 26, 48, 70]],
  [16, 589, 24, 5,  98, 1,  99, [6, 26, 50, 74]],
  [17, 647, 28, 1, 107, 5, 108, [6, 30, 54, 78]],
  [18, 721, 30, 5, 120, 1, 121, [6, 30, 56, 82]],
  [19, 795, 28, 3, 113, 4, 114, [6, 30, 58, 86]],
  [20, 861, 28, 3, 107, 5, 108, [6, 34, 62, 90]],
  [21, 932, 28, 4, 116, 4, 117, [6, 28, 50, 72, 94]],
  [22, 1006, 28, 2, 111, 7, 112, [6, 26, 50, 74, 98]],
  [23, 1094, 30, 4, 121, 5, 122, [6, 30, 54, 78, 102]],
  [24, 1174, 30, 6, 117, 4, 118, [6, 28, 54, 80, 106]],
  [25, 1276, 26, 8, 106, 4, 107, [6, 32, 58, 84, 110]],
  [26, 1370, 28, 10, 114, 2, 115, [6, 30, 58, 86, 114]],
  [27, 1468, 30, 8, 122, 4, 123, [6, 34, 62, 90, 118]],
  [28, 1531, 30, 3, 117, 10, 118, [6, 26, 50, 74, 98, 122]],
  [29, 1631, 30, 7, 116, 7, 117, [6, 30, 54, 78, 102, 126]],
  [30, 1735, 30, 5, 115, 10, 116, [6, 26, 52, 78, 104, 130]],
  [31, 1843, 30, 13, 115, 3, 116, [6, 30, 56, 82, 108, 134]],
  [32, 1955, 30, 17, 115, 0, 0, [6, 34, 60, 86, 112, 138]],
];

const QR_GF_EXP = new Uint8Array(512);
const QR_GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    QR_GF_EXP[i] = x;
    QR_GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) QR_GF_EXP[i] = QR_GF_EXP[i - 255];
})();

function qrGfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return QR_GF_EXP[QR_GF_LOG[a] + QR_GF_LOG[b]];
}

function qrRsGenerator(deg) {
  let poly = [1];
  for (let i = 0; i < deg; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const root = QR_GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= qrGfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function qrRsRemainder(data, ecLen) {
  const gen = qrRsGenerator(ecLen);
  const res = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    for (let j = 0; j < ecLen - 1; j++) res[j] = res[j + 1];
    res[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        res[j] ^= qrGfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

function qrPushBits(bits, val, len) {
  for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
}

function qrFormatBits(maskId) {
  // ECC Level L = 01 (2 bits) + maskId (3 bits)
  const data = (0b01 << 3) | (maskId & 7);
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function qrVersionBits(ver) {
  let rem = ver << 12;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12);
  }
  return (ver << 12) | rem;
}

function qrMaskFn(maskId, r, c) {
  switch (maskId) {
    case 0: return ((r + c) & 1) === 0;
    case 1: return (r & 1) === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (((r >> 1) + Math.floor(c / 3)) & 1) === 0;
    case 5: return ((r * c) & 1) + ((r * c) % 3) === 0;
    case 6: return ((((r * c) & 1) + ((r * c) % 3)) & 1) === 0;
    default: return ((((r + c) & 1) + ((r * c) % 3)) & 1) === 0;
  }
}

function qrBuildMatrix(text) {
  const rawBytes = new TextEncoder().encode(String(text || ''));
  let spec = null;
  for (const row of QR_VER_TABLE) {
    const [ver, cap] = row;
    const headerBits = 4 + (ver <= 9 ? 8 : 16);
    const maxPayloadBytes = Math.floor((cap * 8 - headerBits) / 8);
    if (rawBytes.length <= maxPayloadBytes) {
      spec = row;
      break;
    }
  }
  if (!spec) return null; // Too large for clean scannable QR (max ~858 bytes)

  const [ver, totalDataBytes, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignCoords] = spec;
  const bits = [];
  qrPushBits(bits, 0b0100, 4); // Byte mode
  qrPushBits(bits, rawBytes.length, ver <= 9 ? 8 : 16);
  for (const b of rawBytes) qrPushBits(bits, b, 8);
  const capBits = totalDataBytes * 8;
  const term = Math.min(4, capBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    codewords.push(byte);
  }
  let padFlip = 0;
  while (codewords.length < totalDataBytes) {
    codewords.push(padFlip++ % 2 === 0 ? 0xec : 0x11);
  }

  // Split into RS blocks & interleave
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let b = 0; b < g1Blocks; b++) {
    const blk = codewords.slice(offset, offset + g1Data);
    offset += g1Data;
    dataBlocks.push(blk);
    ecBlocks.push(qrRsRemainder(blk, ecPerBlock));
  }
  for (let b = 0; b < g2Blocks; b++) {
    const blk = codewords.slice(offset, offset + g2Data);
    offset += g2Data;
    dataBlocks.push(blk);
    ecBlocks.push(qrRsRemainder(blk, ecPerBlock));
  }

  const finalBytes = [];
  const maxDataLen = Math.max(g1Data, g2Data);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) finalBytes.push(blk[i]);
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const ec of ecBlocks) finalBytes.push(ec[i]);
  }

  const size = ver * 4 + 17;
  const mat = Array.from({ length: size }, () => new Int8Array(size)); // 0 empty, 1 dark, -1 light
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r, c, dark) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    mat[r][c] = dark ? 1 : -1;
    isFunc[r][c] = 1;
  };

  // Finder patterns + separators
  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const rr = r0 + dr;
        const cc = c0 + dc;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inBox && (
          dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
        );
        setFunc(rr, cc, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  for (const r of alignCoords) {
    for (const c of alignCoords) {
      if (isFunc[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFunc(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  // Reserve format areas + dark module
  setFunc(size - 8, 8, true);
  for (let i = 0; i < 9; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  for (let i = size - 8; i < size; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }

  // Version info (V >= 7)
  if (ver >= 7) {
    const vBits = qrVersionBits(ver);
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // Place data bits in zigzag columns
  const bitStream = [];
  for (const byte of finalBytes) {
    for (let i = 7; i >= 0; i--) bitStream.push((byte >>> i) & 1);
  }
  let bi = 0;
  let up = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = up ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (!isFunc[r][c]) {
          const bit = bi < bitStream.length ? bitStream[bi++] : 0;
          mat[r][c] = bit ? 1 : -1;
        }
      }
    }
    up = !up;
  }

  // Evaluate masks 0..7 and pick lowest penalty (run-length + balance)
  const applyMask = (maskId) => {
    const g = mat.map((row) => Int8Array.from(row));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && qrMaskFn(maskId, r, c)) {
          g[r][c] = -g[r][c];
        }
      }
    }
    const fBits = qrFormatBits(maskId);
    for (let i = 0; i <= 5; i++) g[8][i] = ((fBits >>> (14 - i)) & 1) ? 1 : -1;
    g[8][7] = ((fBits >>> 8) & 1) ? 1 : -1;
    g[8][8] = ((fBits >>> 7) & 1) ? 1 : -1;
    g[7][8] = ((fBits >>> 6) & 1) ? 1 : -1;
    for (let i = 0; i <= 5; i++) g[5 - i][8] = ((fBits >>> (5 - i)) & 1) ? 1 : -1;

    for (let i = 0; i <= 7; i++) g[8][size - 1 - i] = ((fBits >>> i) & 1) ? 1 : -1;
    for (let i = 0; i <= 6; i++) g[size - 1 - i][8] = ((fBits >>> (14 - i)) & 1) ? 1 : -1;
    return g;
  };

  const scoreGrid = (g) => {
    let score = 0;
    let dark = 0;
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 0; c < size; c++) {
        if (g[r][c] === 1) dark++;
        if (c > 0 && g[r][c] === g[r][c - 1]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          run = 1;
        }
        if (r > 0 && c > 0 && g[r][c] === g[r - 1][c] && g[r][c] === g[r][c - 1] && g[r][c] === g[r - 1][c - 1]) {
          score += 3;
        }
      }
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (g[r][c] === g[r - 1][c]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          run = 1;
        }
      }
    }
    const pct = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  };

  let bestGrid = null;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    const g = applyMask(m);
    const sc = scoreGrid(g);
    if (sc < bestScore) {
      bestScore = sc;
      bestGrid = g;
    }
  }
  return { version: ver, size, grid: bestGrid };
}

export function renderQrSvg(text, { size = 188, label = 'QR Code' } = {}) {
  const built = qrBuildMatrix(text);
  if (!built) return '';
  const { size: dim, grid } = built;
  const quiet = 3;
  const total = dim + quiet * 2;
  const paths = [];
  for (let r = 0; r < dim; r++) {
    let c = 0;
    while (c < dim) {
      if (grid[r][c] === 1) {
        let end = c + 1;
        while (end < dim && grid[r][end] === 1) end++;
        paths.push(`M${c + quiet},${r + quiet}h${end - c}v1h-${end - c}z`);
        c = end;
      } else {
        c++;
      }
    }
  }
  const safeAria = String(label || 'QR Code').replace(/"/g, '&quot;');
  return `<svg class="yd-qr-svg" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="${safeAria}"><rect width="${total}" height="${total}" fill="#ffffff"/><path fill="#111111" d="${paths.join('')}"/></svg>`;
}
