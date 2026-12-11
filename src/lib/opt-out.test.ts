import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  applyOptKeyword,
  detectOptKeyword,
  excludeOptedOut,
  isOptedOut,
} from './opt-out';

describe('detectOptKeyword', () => {
  it.each([
    'STOP',
    'stop',
    '  Stop  ',
    'STOP.',
    'stop please',
    'UNSUBSCRIBE',
    'unsubscribe me',
    'band karo',
    'Band karo messages bhejna',
    'बंद करो',
  ])('opt-out: %j', (text) => {
    expect(detectOptKeyword(text)).toBe('opt_out');
  });

  it.each(['START', 'start', 'UNSTOP', 'start please'])(
    'opt-in: %j',
    (text) => {
      expect(detectOptKeyword(text)).toBe('opt_in');
    }
  );

  it.each([
    'stopwatch ka price kya hai?',
    'please stop sending',
    'starting price kya hai?',
    'band kar do ye', // not a listed keyword — keep the list tight
    'hello',
    '',
  ])('no keyword: %j', (text) => {
    expect(detectOptKeyword(text)).toBeNull();
  });

  it('handles null/undefined', () => {
    expect(detectOptKeyword(null)).toBeNull();
    expect(detectOptKeyword(undefined)).toBeNull();
  });
});

describe('isOptedOut / excludeOptedOut', () => {
  it('only an explicit true counts (absent column = not opted out)', () => {
    expect(isOptedOut({ opted_out: true })).toBe(true);
    expect(isOptedOut({ opted_out: false })).toBe(false);
    expect(isOptedOut({ opted_out: null })).toBe(false);
    expect(isOptedOut({})).toBe(false);
  });

  it('filters opted-out contacts, keeps the rest in order', () => {
    const contacts = [
      { id: 'a', opted_out: false },
      { id: 'b', opted_out: true },
      { id: 'c' },
    ];
    expect(excludeOptedOut(contacts).map((c) => c.id)).toEqual(['a', 'c']);
  });
});

describe('applyOptKeyword', () => {
  function fakeDb(error: { message: string } | null) {
    const updates: Record<string, unknown>[] = [];
    const db = {
      from: () => ({
        update: (payload: Record<string, unknown>) => {
          updates.push(payload);
          return { eq: () => Promise.resolve({ error }) };
        },
      }),
    } as unknown as SupabaseClient;
    return { db, updates };
  }

  it('marks opted out with a timestamp', async () => {
    const { db, updates } = fakeDb(null);
    await expect(applyOptKeyword(db, 'c1', 'opt_out')).resolves.toBe(true);
    expect(updates[0].opted_out).toBe(true);
    expect(typeof updates[0].opted_out_at).toBe('string');
  });

  it('START clears the flag and timestamp', async () => {
    const { db, updates } = fakeDb(null);
    await expect(applyOptKeyword(db, 'c1', 'opt_in')).resolves.toBe(true);
    expect(updates[0]).toEqual({ opted_out: false, opted_out_at: null });
  });

  it('tolerates a missing column (pre-migration) without throwing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { db } = fakeDb({
      message: 'column contacts.opted_out does not exist',
    });
    await expect(applyOptKeyword(db, 'c1', 'opt_out')).resolves.toBe(false);
    vi.restoreAllMocks();
  });
});
