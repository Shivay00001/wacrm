import { describe, it, expect } from 'vitest';

import { detectHandoverTrigger, isHandoverRequest } from './handover-triggers';

describe('detectHandoverTrigger — human requests', () => {
  it.each([
    'I want to talk to a human',
    'can I speak to a manager please',
    'connect me to a real person',
    'need an agent',
    'human please',
    'human',
    'Manager!',
    'agent se baat karo',
    'insaan se baat karni hai',
    'manager ko bulao',
    'kisi insaan se baat karao',
    'bot se baat nahi karni',
    'इंसान से बात करनी है',
    'मैनेजर को बुलाओ',
    'एजेंट से बात करो',
    'मैनेजर',
  ])('triggers on %j', (text) => {
    expect(detectHandoverTrigger(text)?.reason).toBe('human_request');
  });
});

describe('detectHandoverTrigger — complaint / refund / escalation', () => {
  it.each([
    ['I have a complaint about my order', 'complaint'],
    ['complaint karna hai', 'complaint'],
    ['मेरी शिकायत है', 'complaint'],
    ['शिकायत दर्ज करो', 'complaint'],
    ['I want a refund', 'refund_escalation'],
    ['refund chahiye abhi', 'refund_escalation'],
    ['refund nahi mila abhi tak', 'refund_escalation'],
    ['paise wapas karo', 'refund_escalation'],
    ['रिफंड चाहिए', 'refund_escalation'],
    ['पैसे वापस करो', 'refund_escalation'],
    ['please escalate this issue', 'escalation'],
    ['main consumer court jaunga', 'escalation'],
  ] as const)('triggers %j as %s', (text, reason) => {
    expect(detectHandoverTrigger(text)?.reason).toBe(reason);
  });
});

describe('detectHandoverTrigger — no false positives on product questions', () => {
  it.each([
    'human hair wig ka price kya hai?',
    'delivery agent kab aayega?',
    'agent commission kitna milta hai?',
    'manager chair available hai kya?',
    'refund policy kya hai?',
    'return aur refund ka process batao',
    'complaint box kahan rakha hai?',
    'price kya hai iska',
    'kal delivery ho jayegi?',
    'human resources me job hai?',
    '',
    '   ',
  ])('does not trigger on %j', (text) => {
    expect(detectHandoverTrigger(text)).toBeNull();
    expect(isHandoverRequest(text)).toBe(false);
  });

  it('handles null/undefined', () => {
    expect(detectHandoverTrigger(null)).toBeNull();
    expect(detectHandoverTrigger(undefined)).toBeNull();
  });
});
