import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { deflateSync } from 'node:zlib'

const PUBLIC_DIR = resolve(process.cwd(), 'public')

// CRC32 for PNG chunks
const CRC_TABLE = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  CRC_TABLE[i] = c >>> 0
}

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii')
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const scanlines = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1)
    scanlines[rowStart] = 0 // no filter
    rgba.copy(scanlines, rowStart + 1, y * width * 4, (y + 1) * width * 4)
  }

  const idat = deflateSync(scanlines, { level: 9 })
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

function encodeIco(pngBuffers) {
  // pngBuffers: Array<{ size: number, data: Buffer }>
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type: icon
  header.writeUInt16LE(pngBuffers.length, 4)

  const dirEntries = []
  let offset = 6 + pngBuffers.length * 16

  for (const item of pngBuffers) {
    const entry = Buffer.alloc(16)
    entry[0] = item.size >= 256 ? 0 : item.size
    entry[1] = item.size >= 256 ? 0 : item.size
    entry[2] = 0
    entry[3] = 0
    entry.writeUInt16LE(1, 4) // color planes
    entry.writeUInt16LE(32, 6) // bits per pixel
    entry.writeUInt32LE(item.data.length, 8)
    entry.writeUInt32LE(offset, 12)
    dirEntries.push(entry)
    offset += item.data.length
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffers.map((p) => p.data)])
}

// Signed distance functions in 64x64 viewBox space (matching public/favicon.svg)
function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r
  const qy = Math.abs(py - cy) - hh + r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax
  const pay = py - ay
  const bax = bx - ax
  const bay = by - ay
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)))
  return Math.hypot(pax - bax * h, pay - bay * h)
}

function blendOver(dst, sr, sg, sb, sa) {
  const da = dst[3]
  const outA = sa + da * (1 - sa)
  if (outA <= 0) {
    dst[0] = dst[1] = dst[2] = dst[3] = 0
    return
  }
  dst[0] = (sr * sa + dst[0] * da * (1 - sa)) / outA
  dst[1] = (sg * sa + dst[1] * da * (1 - sa)) / outA
  dst[2] = (sb * sa + dst[2] * da * (1 - sa)) / outA
  dst[3] = outA
}

function smoothCoverage(d, aaWidth) {
  return Math.max(0, Math.min(1, 0.5 - d / aaWidth))
}

function renderIcon(size, fullBleed = false) {
  const rgba = Buffer.alloc(size * size * 4)
  const scale = 64 / size
  const aa = Math.max(0.75 * scale, 0.35)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) * scale
      const py = (y + 0.5) * scale
      const col = [0, 0, 0, 0]

      // Background rounded rect (or full bleed square for apple-touch-icon)
      const bgD = fullBleed
        ? -10
        : sdRoundedBox(px, py, 32, 32, 30, 30, 16)
      const bgA = smoothCoverage(bgD, aa)

      if (bgA > 0) {
        const t = Math.max(0, Math.min(1, (px + py) / 128))
        // Gradient #185C37 (24,92,55) -> #107C41 (16,124,65)
        const r = 24 + (16 - 24) * t
        const g = 92 + (124 - 92) * t
        const b = 55 + (65 - 55) * t
        blendOver(col, r, g, b, bgA)

        // Subtle inner rim stroke
        if (!fullBleed) {
          const rimD = Math.abs(sdRoundedBox(px, py, 32, 32, 29, 29, 15)) - 1
          const rimA = smoothCoverage(rimD, aa) * 0.18
          if (rimA > 0) blendOver(col, 255, 255, 255, rimA)
        }
      }

      // Bar 1: x=14..36, y=16..22, rx=3
      const b1 = smoothCoverage(sdRoundedBox(px, py, 25, 19, 11, 3, 3), aa)
      if (b1 > 0) blendOver(col, 255, 255, 255, b1)

      // Bar 2: x=14..50, y=28..34, rx=3
      const b2 = smoothCoverage(sdRoundedBox(px, py, 32, 31, 18, 3, 3), aa) * 0.88
      if (b2 > 0) blendOver(col, 255, 255, 255, b2)

      // Bar 3: x=14..33, y=40..46, rx=3
      const b3 = smoothCoverage(sdRoundedBox(px, py, 23.5, 43, 9.5, 3, 3), aa) * 0.7
      if (b3 > 0) blendOver(col, 255, 255, 255, b3)

      // Checkmark: (37, 42.5) -> (42.5, 48) -> (51.5, 38), stroke-width=4.8 (#E6F4EA)
      const c1 = sdSegment(px, py, 37, 42.5, 42.5, 48)
      const c2 = sdSegment(px, py, 42.5, 48, 51.5, 38)
      const checkD = Math.min(c1, c2) - 2.4
      const checkA = smoothCoverage(checkD, aa)
      if (checkA > 0) blendOver(col, 230, 244, 234, checkA)

      const idx = (y * size + x) * 4
      rgba[idx] = Math.round(Math.max(0, Math.min(255, col[0])))
      rgba[idx + 1] = Math.round(Math.max(0, Math.min(255, col[1])))
      rgba[idx + 2] = Math.round(Math.max(0, Math.min(255, col[2])))
      rgba[idx + 3] = Math.round(Math.max(0, Math.min(255, col[3] * 255)))
    }
  }

  return encodePng(size, size, rgba)
}

async function main() {
  await mkdir(PUBLIC_DIR, { recursive: true })

  const png16 = renderIcon(16, false)
  const png32 = renderIcon(32, false)
  const png48 = renderIcon(48, false)
  const apple180 = renderIcon(180, true) // iOS applies its own rounded mask
  const icon192 = renderIcon(192, false)
  const icon512 = renderIcon(512, false)

  const ico = encodeIco([
    { size: 16, data: png16 },
    { size: 32, data: png32 },
    { size: 48, data: png48 }
  ])

  await writeFile(resolve(PUBLIC_DIR, 'favicon.ico'), ico)
  await writeFile(resolve(PUBLIC_DIR, 'favicon-32x32.png'), png32)
  await writeFile(resolve(PUBLIC_DIR, 'apple-touch-icon.png'), apple180)
  await writeFile(resolve(PUBLIC_DIR, 'icon-192.png'), icon192)
  await writeFile(resolve(PUBLIC_DIR, 'icon-512.png'), icon512)

  console.log('Generated favicons:', {
    'favicon.ico': ico.length,
    'favicon-32x32.png': png32.length,
    'apple-touch-icon.png': apple180.length,
    'icon-192.png': icon192.length,
    'icon-512.png': icon512.length
  })
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
