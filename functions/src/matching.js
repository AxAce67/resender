// Decides which rules apply to an email. The server asks when mail arrives, and the browser for mail that is already stored.
export const hasCondition = (filter) =>
  Boolean(
    filter.from_text ||
    filter.to_text ||
    filter.subject_text ||
    filter.body_text ||
    filter.mailbox_id ||
    filter.has_file
  );

const has = (text, value) =>
  String(value ?? "")
    .toLowerCase()
    .includes(text.toLowerCase());

export function matchesFilter(filter, email) {
  const { from_text, to_text, subject_text, body_text, except_text } = filter;
  return (
    hasCondition(filter) &&
    (!from_text || has(from_text, email.from)) &&
    (!to_text || has(to_text, [...(email.to ?? []), ...(email.cc ?? [])].join(", "))) &&
    (!subject_text || has(subject_text, email.subject)) &&
    (!filter.mailbox_id || Boolean(email.mailboxes?.includes(filter.mailbox_id))) &&
    (!filter.has_file || Boolean(email.hasFile)) &&
    (!body_text || has(body_text, email.body)) &&
    !(except_text && [email.from, email.subject, email.body].some((value) => has(except_text, value)))
  );
}
