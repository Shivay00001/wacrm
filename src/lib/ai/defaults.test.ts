import { describe, it, expect } from 'vitest';

import { buildSystemPrompt, GROQ_PRESET, HANDOFF_SENTINEL } from './defaults';

describe('buildSystemPrompt language mirroring', () => {
  const prompt = buildSystemPrompt({ userPrompt: null, mode: 'auto_reply' });

  it('instructs Hinglish-in → Hinglish-out (Roman script)', () => {
    expect(prompt).toMatch(/Hinglish \(Hindi in Roman\/Latin script/);
    expect(prompt).toMatch(/reply in the same Roman-script Hinglish/);
  });

  it('instructs Devanagari Hindi → Devanagari reply', () => {
    expect(prompt).toMatch(/Devanagari script/);
    expect(prompt).toMatch(/reply in Devanagari Hindi/);
  });

  it('instructs English → English and WhatsApp-short replies', () => {
    expect(prompt).toMatch(/they write English, reply in English/);
    expect(prompt).toMatch(/WhatsApp-short/);
  });

  it('keeps the handoff sentinel protocol in auto-reply mode only', () => {
    expect(prompt).toContain(HANDOFF_SENTINEL);
    const draft = buildSystemPrompt({ userPrompt: null, mode: 'draft' });
    expect(draft).not.toContain(HANDOFF_SENTINEL);
    // Language mirroring applies to drafts too.
    expect(draft).toMatch(/Roman-script Hinglish/);
  });
});

describe('GROQ_PRESET', () => {
  it('targets the openai_compatible provider at Groq, key stays BYO', () => {
    expect(GROQ_PRESET.provider).toBe('openai_compatible');
    expect(GROQ_PRESET.baseUrl).toBe('https://api.groq.com/openai/v1');
    expect(GROQ_PRESET.suggestedModel.length).toBeGreaterThan(0);
    expect(JSON.stringify(GROQ_PRESET)).not.toMatch(/gsk_|api[_-]?key/i);
  });
});
