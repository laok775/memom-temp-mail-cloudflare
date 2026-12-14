/**
 * Cloudflare Email Worker for a self-hosted TempFastMail inbox.
 *
 * Email Routing (catch-all rule) -> this Worker -> POST {INBOX_URL}/api/email
 *
 * Configuration (see wrangler.toml and README):
 *   INBOX_URL  plain variable, e.g. https://mail.example.com (no trailing slash)
 *   INBOX_KEY  secret, set with `npx wrangler secret put INBOX_KEY`; must equal the
 *              app's CREATE_RECEIVED_EMAIL_API_AUTHORIZATION_KEY
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import PostalMime from 'postal-mime';

const escapeHtml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Plain-text-only messages have no HTML part; the app renders `html`,
// so wrap the text body instead of dropping it.
const bodyAsHtml = (parsed) => {
  if (parsed.html) return parsed.html;
  if (parsed.text) return `<pre style="white-space:pre-wrap">${escapeHtml(parsed.text)}</pre>`;
  return '';
};

// Keep metadata small: headers and attachment names, never attachment bytes.
const metadataOf = (parsed) => ({
  messageId: parsed.messageId ?? null,
  date: parsed.date ?? null,
  headers: parsed.headers ?? [],
  attachments: (parsed.attachments ?? []).map((a) => ({
    filename: a.filename ?? null,
    mimeType: a.mimeType ?? null,
  })),
});

export default {
  async email(message, env) {
    if (!env.INBOX_URL || !env.INBOX_KEY) {
      throw new Error('INBOX_URL or INBOX_KEY is not configured');
    }

    const parsed = await PostalMime.parse(message.raw);

    const payload = {
      // Envelope values are the source of truth: `to` is the real recipient
      // even when the address only appeared in BCC.
      real_from: message.from,
      real_to: message.to,
      subject: parsed.subject ?? null,
      from_name: parsed.from?.name ?? null,
      from_address: parsed.from?.address ?? null,
      to_multiple: parsed.to ?? [],
      bcc_multiple: parsed.bcc ?? [],
      html: bodyAsHtml(parsed),
      metadata: metadataOf(parsed),
    };

    const res = await fetch(`${env.INBOX_URL}/api/email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: env.INBOX_KEY,
      },
      body: JSON.stringify(payload),
    });

    if (res.status !== 201) {
      // Throwing marks the invocation as failed, so it shows up in the
      // Worker's logs. 401/403 = key mismatch, 422 = missing field.
      const detail = (await res.text()).slice(0, 300);
      throw new Error(`inbox returned ${res.status}: ${detail}`);
    }
  },
};
