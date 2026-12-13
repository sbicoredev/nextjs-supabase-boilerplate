// Supabase's local stack ships Mailpit on port 54324.
const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

type MailpitMessage = { ID: string };

/**
 * Polls Mailpit for the newest mail to `email` whose subject contains
 * `subject`, and extracts its 6-digit code. Passing the subject avoids picking
 * up an older code while the new mail is still in flight.
 */
export async function getLatestOtpFor(
  email: string,
  subject: string,
  { timeoutMs = 10_000, intervalMs = 300 } = {}
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  const query = encodeURIComponent(`to:"${email}" subject:"${subject}"`);

  while (Date.now() < deadline) {
    const search = await fetch(`${MAILPIT_URL}/api/v1/search?query=${query}`);
    if (search.ok) {
      const { messages } = (await search.json()) as {
        messages: MailpitMessage[];
      };
      const latest = messages.at(0);
      if (latest) {
        const response = await fetch(
          `${MAILPIT_URL}/api/v1/message/${latest.ID}`
        );
        const message = (await response.json()) as { HTML: string };
        const code = message.HTML.match(/>\s*(\d{6})\s*</u)?.[1];
        if (code) {
          return code;
        }
      }
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error(
    `No "${subject}" code arrived for ${email}. Is the local stack running (pnpm supabase:start)?`
  );
}

export const SUBJECT = {
  signUp: "Verify your email",
  reset: "Reset your password",
  emailChange: "Confirm your email change",
} as const;
