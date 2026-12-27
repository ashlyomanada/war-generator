import ExcelJS from 'exceljs'
import { mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const outputPath = resolve(process.cwd(), 'templates', 'war-template.xlsx')

async function main() {
  await mkdir(dirname(outputPath), { recursive: true })

  const wb = new ExcelJS.Workbook()
  wb.creator = 'WAR Generator'
  wb.created = new Date()

  const ws = wb.addWorksheet('WAR', {
    views: [{ showGridLines: true }],
    pageSetup: {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: {
        left: 0.4,
        right: 0.4,
        top: 0.5,
        bottom: 0.5,
        header: 0.25,
        footer: 0.25
      }
    }
  })

  // Column widths matching WAR layout
  ws.columns = [
    { key: 'A', width: 15 }, // Start Date
    { key: 'B', width: 64 }, // Description
    { key: 'C', width: 13 }, // Start Time
    { key: 'D', width: 13 }, // End Time
    { key: 'E', width: 14 }, // Duration (h)
    { key: 'F', width: 24 }  // Remarks
  ]

  const thinBorder = {
    top: { style: 'thin', color: { argb: 'FF9CA3AF' } },
    left: { style: 'thin', color: { argb: 'FF9CA3AF' } },
    bottom: { style: 'thin', color: { argb: 'FF9CA3AF' } },
    right: { style: 'thin', color: { argb: 'FF9CA3AF' } }
  }

  const headerFont = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF111827' } }
  const bodyFont = { name: 'Calibri', size: 11, color: { argb: 'FF111827' } }

  // Rows 1–3: Metadata
  ws.getCell('A1').value = 'Name:'
  ws.getCell('B1').value = ''
  ws.mergeCells('B1:E1')

  ws.getCell('A2').value = 'Position:'
  ws.getCell('B2').value = ''
  ws.mergeCells('B2:E2')

  ws.getCell('A3').value = 'Period Covered:'
  ws.getCell('B3').value = ''
  ws.mergeCells('B3:E3')

  for (let r = 1; r <= 3; r++) {
    const row = ws.getRow(r)
    row.height = 20
    const labelCell = ws.getCell(`A${r}`)
    labelCell.font = headerFont
    labelCell.alignment = { vertical: 'middle', horizontal: 'left' }
    labelCell.border = thinBorder

    for (let c = 2; c <= 6; c++) {
      const cell = row.getCell(c)
      cell.font = bodyFont
      cell.alignment = { vertical: 'middle', horizontal: 'left' }
      cell.border = thinBorder
    }
  }

  // Row 4: Title
  ws.mergeCells('A4:F4')
  const titleCell = ws.getCell('A4')
  titleCell.value = 'WEEKLY ACCOMPLISHMENT REPORT'
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF111827' } }
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' }
  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE5E7EB' }
  }
  ws.getRow(4).height = 26
  for (let c = 1; c <= 6; c++) {
    ws.getRow(4).getCell(c).border = thinBorder
  }

  // Row 5: Column headers
  const headers = ['Start Date', 'Description', 'Start Time', 'End Time', 'Duration (h)', 'Remarks']
  const headerRow = ws.getRow(5)
  headerRow.height = 22
  headers.forEach((text, i) => {
    const cell = headerRow.getCell(i + 1)
    cell.value = text
    cell.font = headerFont
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF3F4F6' }
    }
    cell.border = thinBorder
  })

  // Rows 6–63: Styled data area (E6:E53 summed by E64)
  for (let r = 6; r <= 63; r++) {
    const row = ws.getRow(r)
    row.height = r <= 10 ? 36 : 18

    for (let c = 1; c <= 6; c++) {
      const cell = row.getCell(c)
      cell.font = bodyFont
      cell.border = thinBorder
      if (c === 1) {
        cell.numFmt = 'm/d/yyyy'
        cell.alignment = { vertical: 'middle', horizontal: 'center' }
      } else if (c === 2) {
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true }
      } else if (c === 3 || c === 4) {
        cell.numFmt = 'h:mm:ss'
        cell.alignment = { vertical: 'middle', horizontal: 'center' }
      } else if (c === 5) {
        cell.numFmt = '0"hrs"'
        cell.alignment = { vertical: 'middle', horizontal: 'center' }
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true }
      }
    }
  }

  // Row 64: Overall Total (matching template highlight #FFDBB7FF and formula =SUM(E6:E53))
  const totalRow = ws.getRow(64)
  totalRow.height = 24
  for (let c = 1; c <= 6; c++) {
    totalRow.getCell(c).border = thinBorder
  }
  const totalLabel = ws.getCell('D64')
  totalLabel.value = 'Overall Total:'
  totalLabel.font = headerFont
  totalLabel.alignment = { vertical: 'middle', horizontal: 'right' }
  totalLabel.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFDBB7FF' }
  }

  const totalCell = ws.getCell('E64')
  totalCell.value = { formula: 'SUM(E6:E53)', result: 0 }
  totalCell.font = headerFont
  totalCell.numFmt = '0.00'
  totalCell.alignment = { vertical: 'middle', horizontal: 'center' }
  totalCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFDBB7FF' }
  }

  await wb.xlsx.writeFile(outputPath)
  console.log(`Created template at ${outputPath}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
