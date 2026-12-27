# Reporting a security problem

Please don't open a public issue. Email **hello@aki.sh** with what you found and how to reproduce it. Japanese and English are both fine.

This is a one-person project with no bug bounty. You will get a reply, and a fix comes before anything else.

## What counts

- Reading or changing another person's mail, settings or API key
- Stored mail that the server, or someone with a copy of the database, can read (see "Encryption" in the [README](README.md))
- An email that runs scripts or loads images before the reader allows it
- Getting past the login, the emailed code or two-step login

When testing on [resender.aki.sh](https://resender.aki.sh), use only accounts of your own, and please don't run load tests. Appwrite and Resend have their own places to report problems.
