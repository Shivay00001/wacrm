// ============================================================
// Broadcast opt-out (STOP / START).
//
// A customer who replies STOP (or UNSUBSCRIBE / "band karo" /
// "बंद करो") must never receive another broadcast from this
// account until they explicitly opt back in with START / UNSTOP.
// This is a compliance floor, not a preference: audience
// resolution (dashboard + public API) excludes opted-out contacts
// unconditionally — there is no override flag.
//
// Storage: contacts.opted_out / contacts.opted_out_at
// (migration 061). Code tolerates the columns being absent
// (pre-migration deploy): reads treat "absent" as not opted out
// and writes log-and-continue instead of breaking inbound
// handling — but once the migration is applied, exclusion is
// mandatory on every broadcast path.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';

export type OptKeyword = 'opt_out' | 'opt_in';

const OPT_OUT_PHRASES = ['stop', 'unsubscribe', 'band karo', 'बंद करो'];
const OPT_IN_PHRASES = ['start', 'unstop'];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.!?,;:\s]+/, '');
}

/**
 * Detect an opt-out / opt-in keyword at the START of an inbound
 * message (case-insensitive). "STOP", "stop please", "Band karo
 * messages" match; "stopwatch ka price?" and "please stop" do not
 * (keyword must lead, on a word boundary — mid-sentence "stop" is
 * ordinary conversation, not an unsubscribe instruction).
 */
export function detectOptKeyword(
  text: string | null | undefined
): OptKeyword | null {
  if (!text) return null;
  const normalized = normalize(text);
  if (!normalized) return null;

  const leadsWith = (phrase: string) =>
    normalized === phrase ||
    normalized.startsWith(`${phrase} `) ||
    normalized.startsWith(`${phrase}.`) ||
    normalized.startsWith(`${phrase}!`) ||
    normalized.startsWith(`${phrase},`);

  if (OPT_OUT_PHRASES.some(leadsWith)) return 'opt_out';
  if (OPT_IN_PHRASES.some(leadsWith)) return 'opt_in';
  return null;
}

/** True when a contact row carries the opt-out flag. Absent column
 *  (pre-migration row shape) reads as not opted out. */
export function isOptedOut(contact: { opted_out?: boolean | null }): boolean {
  return contact.opted_out === true;
}

/** Drop opted-out contacts from a resolved audience. */
export function excludeOptedOut<T extends { opted_out?: boolean | null }>(
  contacts: readonly T[]
): T[] {
  return contacts.filter((contact) => !isOptedOut(contact));
}

/**
 * Apply an inbound STOP/START to the contact row. Never throws:
 * a missing column (migration 061 not applied yet) or any other
 * DB error is logged and reported as `false` so inbound handling
 * continues. Returns true when the flag was written.
 */
export async function applyOptKeyword(
  db: SupabaseClient,
  contactId: string,
  keyword: OptKeyword
): Promise<boolean> {
  try {
    const { error } = await db
      .from('contacts')
      .update(
        keyword === 'opt_out'
          ? { opted_out: true, opted_out_at: new Date().toISOString() }
          : { opted_out: false, opted_out_at: null }
      )
      .eq('id', contactId);
    if (error) {
      console.warn(
        `[opt-out] could not record ${keyword} for contact ${contactId} ` +
          `(migration 061 applied?): ${error.message}`
      );
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[opt-out] apply failed (continuing):', err);
    return false;
  }
}
