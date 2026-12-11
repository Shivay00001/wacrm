// ============================================================
// Deterministic human-handover pre-check.
//
// Runs BEFORE any LLM call in the auto-reply path: when a customer
// plainly asks for a human, or escalates a complaint/refund, we hand
// off immediately instead of hoping the model emits [[HANDOFF]].
// This saves a provider round trip, works even when the model is
// down, and — most importantly — never argues with an upset customer.
//
// Deliberately tight phrase list (English + Hindi in Devanagari +
// Hinglish in Roman script). Bare topic words do NOT trigger:
// "refund policy kya hai?", "delivery agent kab aayega?" and
// "human hair wig price?" are normal product questions and must
// reach the bot. A trigger needs request/escalation phrasing
// ("refund chahiye", "agent se baat karo", "I have a complaint"),
// or the whole message being just the ask ("human", "manager").
// ============================================================

export type HandoverReason =
  'human_request' | 'complaint' | 'refund_escalation' | 'escalation';

export interface HandoverTrigger {
  reason: HandoverReason;
  /** The exact phrase that matched (lower-cased, whitespace-collapsed). */
  matched: string;
}

// Unicode-aware boundaries: JS `\b` only knows ASCII word chars, so it
// misfires around Devanagari. A match must not be glued to another
// letter/digit on either side.
const B = String.raw`(?<![\p{L}\p{N}])`;
const A = String.raw`(?![\p{L}\p{N}])`;

function phrase(source: string): RegExp {
  return new RegExp(`${B}(?:${source})${A}`, 'iu');
}

const RULES: { reason: HandoverReason; patterns: RegExp[] }[] = [
  {
    reason: 'human_request',
    patterns: [
      // English: verb + human/agent/manager…
      phrase(
        String.raw`(?:talk|speak|chat|connect|transfer|escalate)(?:\s+\w+){0,3}?\s+(?:to|with)\s+(?:a\s+|an\s+|the\s+)?(?:human|real\s+person|live\s+agent|agent|representative|manager|someone\s+real|actual\s+person)`
      ),
      phrase(
        String.raw`(?:need|want|get|call|bring|send)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?(?:human|real\s+person|live\s+agent|agent|representative|manager)`
      ),
      phrase(String.raw`(?:human|live)\s+agent`),
      phrase(String.raw`real\s+person`),
      phrase(String.raw`(?:human|agent|manager|representative)\s+please`),
      // Hinglish (Roman Hindi)
      phrase(
        String.raw`(?:insaan|aadmi|agent|human|manager|bande|vyakti|customer\s+care|support\s+team)\s+se\s+baat`
      ),
      phrase(String.raw`(?:manager|agent|insaan|aadmi)\s+ko\s+bulao`),
      phrase(String.raw`kisi\s+(?:insaan|aadmi|agent|bande)\s+se`),
      phrase(String.raw`bot\s+se\s+baat\s+nahi`),
      // Hindi (Devanagari)
      phrase(String.raw`(?:इंसान|आदमी|एजेंट|मैनेजर|व्यक्ति|कस्टमर\s+केयर)\s+से\s+बात`),
      phrase(String.raw`(?:मैनेजर|एजेंट|इंसान)\s+को\s+बुलाओ`),
      phrase(String.raw`किसी\s+(?:इंसान|आदमी|व्यक्ति)\s+से`),
      phrase(String.raw`बॉट\s+से\s+बात\s+नहीं`),
    ],
  },
  {
    reason: 'complaint',
    patterns: [
      phrase(
        String.raw`(?:file|raise|register|lodge|have|has|got)\s+(?:a\s+)?complaint`
      ),
      phrase(
        String.raw`complaint\s+(?:hai|karna|karni|karunga|karungi|karo|register)`
      ),
      phrase(String.raw`shikayat\s+(?:hai|karna|karni|karo)`),
      phrase(String.raw`शिकायत\s+(?:है|करना|करनी|करो|दर्ज)`),
      phrase(String.raw`मेरी\s+शिकायत`),
    ],
  },
  {
    reason: 'refund_escalation',
    patterns: [
      phrase(
        String.raw`(?:want|need|give|process|issue)\s+(?:me\s+)?(?:a\s+|my\s+)?refund`
      ),
      phrase(
        String.raw`refund\s+(?:chahiye|do|dijiye|karo|kar\s+do|nahi\s+(?:mila|aaya|aya|diya)|not\s+received|pending\s+hai)`
      ),
      phrase(String.raw`my\s+refund`),
      phrase(String.raw`(?:paise|paisa)\s+wapas\s+(?:chahiye|karo|do|dijiye)`),
      phrase(String.raw`रिफंड\s+(?:चाहिए|दो|दीजिए|करो|नहीं\s+(?:मिला|आया))`),
      phrase(String.raw`पैसे\s+वापस\s+(?:चाहिए|करो|दो|दीजिए)`),
    ],
  },
  {
    reason: 'escalation',
    patterns: [
      phrase(String.raw`escalate\s+(?:this|it|my|the)`),
      phrase(String.raw`higher\s+authority`),
      phrase(String.raw`consumer\s+court`),
      phrase(String.raw`legal\s+(?:action|notice)`),
      phrase(String.raw`senior\s+(?:ko|se\s+baat)`),
      phrase(String.raw`ऊपर\s+(?:शिकायत|बात)`),
    ],
  },
];

/** Whole-message asks: "human", "agent please" (handled above), "मैनेजर". */
const STANDALONE = new Map<string, HandoverReason>([
  ['human', 'human_request'],
  ['agent', 'human_request'],
  ['manager', 'human_request'],
  ['insaan', 'human_request'],
  ['इंसान', 'human_request'],
  ['एजेंट', 'human_request'],
  ['मैनेजर', 'human_request'],
  ['complaint', 'complaint'],
  ['शिकायत', 'complaint'],
]);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.!?,;:\s]+|[.!?,;:\s]+$/g, '');
}

/**
 * Detect an explicit human-handover / escalation ask in one inbound
 * customer message. Returns null for ordinary questions.
 */
export function detectHandoverTrigger(
  text: string | null | undefined
): HandoverTrigger | null {
  if (!text) return null;
  const normalized = normalize(text);
  if (!normalized) return null;

  const standalone = STANDALONE.get(normalized);
  if (standalone) return { reason: standalone, matched: normalized };

  for (const rule of RULES) {
    for (const pattern of rule.patterns) {
      const match = pattern.exec(normalized);
      if (match) return { reason: rule.reason, matched: match[0] };
    }
  }
  return null;
}

export function isHandoverRequest(text: string | null | undefined): boolean {
  return detectHandoverTrigger(text) !== null;
}
