const BULLET_PREFIX_RE = /^(?:[-*•–—]+|\d+[.)])\s+/
const MULTI_SPACE_RE = /[ \t]{2,}/g

function isSectionHeader(line: string, nextLine: string | undefined): boolean {
  if (!line || BULLET_PREFIX_RE.test(line)) return false
  if (line.length > 64) return false

  // Explicit heading ending with colon, e.g. "NAAWAN:"
  if (line.endsWith(':')) return true

  // Short ALL-CAPS project tag (e.g. "EVSU", "NAAWAN") when followed by another line
  if (
    nextLine !== undefined &&
    line.length >= 2 &&
    line.length <= 24 &&
    /^[A-Z0-9][A-Z0-9 /&_-]*$/.test(line) &&
    line !== 'SL' &&
    line !== 'VL' &&
    line !== 'LOA' &&
    line !== 'WFH' &&
    line !== 'OB'
  ) {
    return true
  }

  return false
}

function normalizeForDedupe(text: string): string {
  return text
    .toLowerCase()
    .replace(BULLET_PREFIX_RE, '')
    .replace(/[\s,.;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function stripTrailingComma(line: string): string {
  return line.replace(/,\s*$/, '').trim()
}

/**
 * Cleans a raw activity description into tidy bullet lines and removes exact duplicate lines,
 * without changing meaning, rewording, or inventing any tasks.
 */
export function cleanActivityDescription(raw: string): string {
  if (!raw || !raw.trim()) return ''

  const rawLines = raw
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.trim().replace(MULTI_SPACE_RE, ' '))
    .filter((line) => line.length > 0)

  if (rawLines.length === 0) return ''

  const outputLines: string[] = []
  const seenItemsBySection = new Set<string>()
  let currentSectionKey = ''

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i]!
    const nextLine = rawLines[i + 1]

    if (isSectionHeader(line, nextLine)) {
      const cleanHeader = line.replace(/\s+:$/, ':').replace(/([^:])$/, '$1:')
      currentSectionKey = cleanHeader.toLowerCase()
      // Add a blank separator line before subsequent sections for readability
      if (outputLines.length > 0) {
        outputLines.push('')
      }
      // Avoid repeating identical section headers consecutively
      if (outputLines[outputLines.length - 1] !== cleanHeader) {
        outputLines.push(cleanHeader)
      }
      continue
    }

    const withoutBullet = line.replace(BULLET_PREFIX_RE, '')
    const tidied = stripTrailingComma(withoutBullet)
    if (!tidied) continue

    const dedupeKey = `${currentSectionKey}||${normalizeForDedupe(tidied)}`
    if (seenItemsBySection.has(dedupeKey)) {
      continue
    }
    seenItemsBySection.add(dedupeKey)

    // Preserve lone short leave/status markers like "SL" or "VL" cleanly without awkward bullet
    if (rawLines.length === 1 && /^[A-Z]{2,4}$/.test(tidied)) {
      outputLines.push(tidied)
      continue
    }

    outputLines.push(`• ${tidied}`)
  }

  return outputLines.join('\n').trim()
}
