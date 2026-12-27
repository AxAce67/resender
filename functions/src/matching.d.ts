export function matchesFilter(
  filter: object,
  email: {
    from: string;
    to: string[] | null;
    cc: string[] | null;
    subject: string | null;
    body: string | null;
    mailboxes: string[] | null;
    hasFile: boolean;
  }
): boolean;
