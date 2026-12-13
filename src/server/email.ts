import { Resend } from "resend";
import { getEnv } from "@/lib/env";
import { REASON_LABELS, type ReasonCodeValue } from "@/domain/schemas";
import { formatDateTime, formatUtc } from "@/lib/format";

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSender {
  send(email: OutgoingEmail): Promise<void>;
}

const OUTBOX_KEY = Symbol.for("returns.devOutbox");
type OutboxHolder = { [OUTBOX_KEY]?: OutgoingEmail[] };

/** Emails "sent" by the console transport (dev/test only; exposed at /api/dev/outbox). */
export function devOutbox(): OutgoingEmail[] {
  const g = globalThis as OutboxHolder;
  return (g[OUTBOX_KEY] ??= []);
}

const OUTAGE_KEY = Symbol.for("returns.devEmailOutage");
type OutageHolder = { [OUTAGE_KEY]?: boolean };

/** Development/test aid: make the console transport fail, to exercise the "email failed, retry" path. */
export function setDevEmailOutage(failing: boolean): void {
  (globalThis as OutageHolder)[OUTAGE_KEY] = failing;
}

export const consoleEmailSender: EmailSender = {
  async send(email) {
    if ((globalThis as OutageHolder)[OUTAGE_KEY]) throw new Error("Simulated email outage (dev)");
    const box = devOutbox();
    box.push(email);
    if (box.length > 100) box.shift();
    console.log(`\n[email:console] To: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`);
  },
};

export function resendEmailSender(apiKey: string, from: string): EmailSender {
  const client = new Resend(apiKey);
  return {
    async send(email) {
      const { error } = await client.emails.send({
        from,
        to: email.to,
        subject: email.subject,
        text: email.text,
        html: email.html,
      });
      if (error) throw new Error(`Resend: ${error.message}`);
    },
  };
}

export function getEmailSender(): EmailSender {
  const env = getEnv();
  return env.RESEND_API_KEY ? resendEmailSender(env.RESEND_API_KEY, env.RESEND_FROM) : consoleEmailSender;
}

export interface AcknowledgementData {
  id: string;
  submittedAt: Date;
  customerName: string;
  confirmationEmail: string;
  reasonCode: ReasonCodeValue | null;
  locale: string | null;
  timeZone: string | null;
  order: { orderNumber: string };
  items: ReadonlyArray<{ quantity: number; orderItem: { title: string; sku: string } }>;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Acknowledgement of receipt on a durable medium (Art. 11a(4)): it repeats the full content of the
 * declaration and the date and time of its submission.
 */
export function buildAcknowledgementEmail(w: AcknowledgementData): OutgoingEmail {
  const locale = w.locale ?? "en-GB";
  const timeZone = w.timeZone ?? "UTC";
  const local = formatDateTime(w.submittedAt, locale, timeZone);
  const utc = formatUtc(w.submittedAt);
  const reference = w.id.slice(0, 8).toUpperCase();
  const lines = w.items.map((i) => `${i.quantity} x ${i.orderItem.title} (${i.orderItem.sku})`);
  const reason = w.reasonCode ? REASON_LABELS[w.reasonCode] : null;
  const subject = `We received your withdrawal from order ${w.order.orderNumber}`;

  const text = [
    `Hello ${w.customerName},`,
    "",
    "This is the acknowledgement of receipt of your withdrawal from the contract.",
    "",
    "Your declaration",
    `  Name: ${w.customerName}`,
    `  Order: ${w.order.orderNumber}`,
    `  Withdrawn items:`,
    ...lines.map((l) => `    - ${l}`),
    `  Confirmation sent to: ${w.confirmationEmail}`,
    ...(reason ? [`  Reason (optional): ${reason}`] : []),
    "",
    `Submitted on: ${local}`,
    `(${utc})`,
    `Reference: ${reference}`,
    "",
    "What happens next: we will send you return instructions. Your refund is due within 14 days of",
    "your withdrawal; we may wait until we have received the goods or you have shown proof of dispatch.",
    "Keep this email as your record.",
  ].join("\n");

  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#111">
<p>Hello ${esc(w.customerName)},</p>
<p>This is the <strong>acknowledgement of receipt</strong> of your withdrawal from the contract.</p>
<h3>Your declaration</h3>
<ul>
<li>Name: ${esc(w.customerName)}</li>
<li>Order: ${esc(w.order.orderNumber)}</li>
<li>Withdrawn items:<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></li>
<li>Confirmation sent to: ${esc(w.confirmationEmail)}</li>
${reason ? `<li>Reason (optional): ${esc(reason)}</li>` : ""}
</ul>
<p><strong>Submitted on:</strong> ${esc(local)}<br><small>${esc(utc)}</small><br><strong>Reference:</strong> ${esc(reference)}</p>
<p>What happens next: we will send you return instructions. Your refund is due within 14 days of your withdrawal;
we may wait until we have received the goods or you have shown proof of dispatch. Keep this email as your record.</p>
</body></html>`;

  return { to: w.confirmationEmail, subject, text, html };
}
