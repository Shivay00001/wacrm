# AI providers

The AI reply assistant is bring-your-own-key. In **Settings → AI** pick a
provider, paste your key, and choose a model (free text — model IDs churn,
so nothing is hard-coded as an allow-list).

## Groq (via OpenAI-compatible)

Groq exposes an OpenAI-compatible API, so no separate provider is needed:

1. Provider: **OpenAI-compatible**
2. Base URL: `https://api.groq.com/openai/v1`
3. API key: your own Groq key (from the Groq console — never commit it)
4. Model: any chat model enabled on your Groq account, e.g.
   `llama-3.3-70b-versatile` as a starting point — verify current model IDs
   in the Groq console and edit freely.

These values are also exported as `GROQ_PRESET` in `src/lib/ai/defaults.ts`.

Note: the knowledge-base embeddings key is separate. If your chat provider
does not offer embeddings, configure an embeddings key from a provider that
does, or leave the knowledge base empty.

## Behaviour notes

- Replies mirror the customer's language and script: Hinglish (Roman Hindi)
  gets a Hinglish reply, Devanagari Hindi gets Devanagari, English gets
  English.
- A customer who plainly asks for a human/agent/manager, or escalates a
  complaint/refund (English, Hindi, or Hinglish), is handed to a human
  deterministically before any LLM call (`src/lib/ai/handover-triggers.ts`).
- Broadcast opt-out: a customer replying `STOP`, `UNSUBSCRIBE`, or
  `band karo` is excluded from all broadcast audiences until they reply
  `START` or `UNSTOP` (migration `061_contact_opt_out.sql`).
