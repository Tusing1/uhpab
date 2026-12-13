import { auditResearchTableChunks, type TableArithmeticAudit } from './researchTableArithmetic';
import { DOCUMENT_TABLE_CAPTURE_VERSION, type DocumentTableCapture } from './documentTableCapture';

export const CAPTURED_TABLE_AUDIT_VERSION = 'private-captured-table-arithmetic-1';
// This derived grid is for the numerical checker only, never a manuscript quotation
// or a substitute for the separate model/evidence validation protocol.
export function auditCapturedDocumentTables(capture: DocumentTableCapture) {
  if (capture.version !== DOCUMENT_TABLE_CAPTURE_VERSION) throw new Error('This column capture uses a different version. Read the file again.');
  const arithmetic: TableArithmeticAudit = auditResearchTableChunks([], capture.unreadablePages);
  for (const table of capture.tables) {
    if (table.sectionId !== 'results') {
      if (table.sectionId === 'unknown') arithmetic.unsupported.push({ chunkId: table.id, pageNumber: table.pageNumber, reason: 'The table section is unidentified; it was not assumed to be results.' });
      continue;
    }
    if (table.state !== 'captured' || !table.title || table.rows.some(row => row.some(cell => /[\t\n|]/.test(cell.text)))) {
      arithmetic.candidates++;
      arithmetic.unsupported.push({ chunkId: table.id, pageNumber: table.pageNumber, reason: table.reasons.join(' ') || 'Cell contents cannot be represented unambiguously for arithmetic.' });
      continue;
    }
    const text = [table.title, ...table.rows.map(row => row.map(cell => cell.text).join('\t')), ...table.notes].join('\n');
    if (text.length > 6000) {
      arithmetic.candidates++;
      arithmetic.unsupported.push({ chunkId: table.id, pageNumber: table.pageNumber, reason: 'This table exceeds the bounded arithmetic evidence size; it was not shortened.' });
      continue;
    }
    const checked = auditResearchTableChunks([{ id: table.id, sectionId: 'results', pageNumber: table.pageNumber, text }]);
    arithmetic.candidates += checked.candidates;
    arithmetic.tables.push(...checked.tables);
    arithmetic.unsupported.push(...checked.unsupported);
  }
  arithmetic.coverage = !arithmetic.tables.length ? 'none' : arithmetic.unsupported.length || arithmetic.unreadablePages.length ? 'partial' : 'captured-candidates';
  return { version: CAPTURED_TABLE_AUDIT_VERSION, captureVersion: capture.version, fileHash: capture.fileHash, arithmetic,
    representation: 'derived-cell-grid-not-manuscript-quotation' as const,
    provenance: capture.tables.map(table => ({ id: table.id, method: table.method, pageNumber: table.pageNumber, tableNumber: table.tableNumber, rows: table.rows })),
    publicRollout: false as const, hostedDeployment: false as const, officialAward: false as const };
}
