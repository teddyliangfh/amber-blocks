import { CONTENT_VERSION } from '../content';
import { decodeArchive } from './codec';
import { migrate } from './migrate';
import { sanitize } from './sanitize';
import type { Loaded } from './store';

// A backup file (Phase 29, D-209) is the archive itself, byte for byte as
// `serialize` writes it: no wrapper, so any archive this game ever wrote is one.
//   unreadable: not this game's, or damaged above what decodeArchive can mend.
//   newer:      a later build's, whose puzzles or format this one does not know.
//               migrate would keep only the completions; better to say so.
export type BackupRead = { readonly ok: true; readonly loaded: Loaded } | { readonly ok: false; readonly reason: 'unreadable' | 'newer' };

function formatOf(text: string): unknown {
  try {
    return (JSON.parse(text) as { schemaVersion?: unknown } | null)?.schemaVersion;
  } catch {
    return undefined;
  }
}

// Reads a backup as the game reads the saved archive when it starts (loadArchive
// from decodeArchive on): the same progress, the same issue to report.
export function readBackup(text: string): BackupRead {
  const format = formatOf(text);
  if (typeof format === 'number' && format > 1) {
    return { ok: false, reason: 'newer' };
  }
  const decoded = decodeArchive(text);
  if (decoded === null) {
    return { ok: false, reason: 'unreadable' };
  }
  if (decoded.state.contentVersion > CONTENT_VERSION) {
    return { ok: false, reason: 'newer' };
  }
  const migrated = migrate(decoded.state);
  const checked = sanitize(migrated.state);
  const repairs = [...decoded.repairs, ...checked.repairs];
  const issue = repairs.length > 0 ? 'repaired' : migrated.setAside.length > 0 ? 'upgraded' : null;
  return { ok: true, loaded: { state: checked.state, issue, repairs, upgraded: migrated.setAside, persist: true } };
}
