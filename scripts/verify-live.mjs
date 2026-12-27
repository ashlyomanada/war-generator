import ExcelJS from 'exceljs'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const SHEET_ID = '1lIs1SBcIfa-aWG6Xv7StQivcDjsMCSSt9ZZkjBAYFXs'
const EXPORT_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=xlsx`
const OUT_DIR = resolve(process.cwd(), 'tmp')
const SHEET_PATH = resolve(OUT_DIR, 'live-sheet.xlsx')

async function main() {
  await mkdir(OUT_DIR, { recursive: true })
  console.log(`Downloading ${EXPORT_URL} ...`)
  const res = await fetch(EXPORT_URL, { redirect: 'follow' })
  console.log(`HTTP ${res.status} | Content-Type: ${res.headers.get('content-type')} | Final URL host: ${new URL(res.url).host}`)

  if (res.status === 401 || res.status === 403 || res.url.includes('accounts.google.com')) {
    console.error('ACCESS_DENIED: Google Sheet requires sign-in or link sharing.')
    process.exit(2)
  }
  if (!res.ok) {
    console.error(`FETCH_FAILED: HTTP ${res.status}`)
    process.exit(3)
  }

  const ct = (res.headers.get('content-type') || '').toLowerCase()
  const buf = Buffer.from(await res.arrayBuffer())
  if (ct.includes('text/html') || buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
    console.error(`NOT_XLSX: Received ${buf.length} bytes (content-type: ${ct})`)
    process.exit(2)
  }

  await writeFile(SHEET_PATH, buf)
  console.log(`Saved ${buf.length} bytes to ${SHEET_PATH}`)

  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(Uint8Array.from(buf).buffer)
  console.log(`Total worksheets: ${wb.worksheets.length}`)
  console.log('First 15 tab names:', wb.worksheets.slice(0, 15).map((w) => JSON.stringify(w.name)))
  console.log('Last 15 tab names:', wb.worksheets.slice(-15).map((w) => JSON.stringify(w.name)))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
