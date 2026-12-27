<div align="center">

<img src="public/icons/192.png" width="72" height="72" alt="">

# Resender

A web mail client for your own domain, using your own [Resend](https://resend.com) API key

**English** | [日本語](README.ja.md)

</div>

This is a personal project, not an official Resend service. The interface is available in English and Japanese.

Live site: https://resender.aki.sh (sign-up is open, up to 100 accounts)

<img src="public/lp/en/app-light.webp" width="100%" alt="The Resender inbox">

## Features

- Receive, send, reply, forward, schedule and undo sending
- A mailbox per address, labels, rules, snooze and search
- Preview images, PDFs and text files without downloading them
- Delivery results, and notifications that arrive while the page is closed
- Spam detection, sender blocking and newsletter unsubscribe
- Import mail from Gmail and other services (mbox, eml), and export everything as mbox
- Contacts, and automatic replies while you are away
- Two-step login with an authenticator app and recovery codes
- Delete your account together with everything stored for it

## How keys and mail are handled

| What | How | Code |
|---|---|---|
| Resend API key, webhook secret | Stored encrypted with AES-256-GCM. Bound to the user ID, so a value moved to another user's row cannot be decrypted. Never sent back to the browser after it is saved | `encrypt` / `decrypt` (`functions/src/lib.js`) |
| Email bodies, attachments | Stored with permissions that let only their owner read them. **The app does not encrypt them** | `functions/src/inbound.js` |
| Access | An account can be connected to Resend only after its email address is confirmed. Requests are limited per user | `functions/src/guard.js` |
| Incoming webhooks | Processed only after Resend's signature is verified | `verifySignature` (`functions/src/inbound.js`) |
| HTML email | Shown in a frame where scripts cannot run. External images load only when you choose to | `src/ui/components/email-content.tsx` |

The encryption key is on the server. Whoever runs the server can technically read both the API keys and the mail. To avoid that, run Resender on your own server.

## Getting started

You need Node.js 24 and a self-hosted Appwrite 2.8.

1. `npm install`
2. Copy `.env.example` to `.env.local`, then fill in the connection values and your public URL
3. `npm run appwrite:schema` (creates the tables and storage)
4. `npm run appwrite:deploy` (deploys the functions; the first run creates keys and writes them to `.env.local`)
5. `npm run appwrite:emails` (registers the verification and password reset emails)
6. `npm run appwrite:add-user -- you@example.com` (creates an account)
7. `npm run dev`

Each user can store 500 MB. To change it, set `STORAGE_LIMIT_MB` in `.env.local` and run step 4 again.

Sign-up is closed at first. To open it, set `VITE_SIGNUP_OPEN=true`, run step 4 again and rebuild the app. Accounts are created by the `signup` function, up to `MAX_USERS`. Set the Turnstile keys to keep bots out, and keep the user limit in Appwrite at 1 so that nobody can sign up around the function. The terms and the privacy policy in `src/locales/legal/` are for resender.aki.sh, so replace them with your own.

If you lose `RESEND_CONFIG_ENC_KEY`, the stored API keys cannot be decrypted. Keep a copy somewhere safe.

Set your password from "Forgot your password?" on the log-in page. This needs SMTP configured in Appwrite.

### Production

```sh
docker build -t resender-web \
  --build-arg VITE_APPWRITE_ENDPOINT=https://appwrite.example.com/v1 \
  --build-arg VITE_APPWRITE_PROJECT_ID=... \
  --build-arg APPWRITE_HOST=appwrite.example.com .
```

To open sign-up, also pass `VITE_SIGNUP_OPEN` and `VITE_TURNSTILE_SITE_KEY`.

The container serves the app on port 8080 and forwards `/webhooks/resend` to the receiving function. Make sure `resender-inbound.functions.<APPWRITE_HOST>` reaches Appwrite.

## Structure

| Path | Role |
|---|---|
| `src/` | Interface (React, TypeScript, Tailwind CSS) |
| `src/locales/`, `functions/src/locales/` | Texts in each language. To add a language, copy `en`, translate it and register it in `src/lib/i18n.ts` and `functions/src/i18n.js` |
| `src/demo/` | Sample inbox on the landing page: the same interface with sample emails in memory instead of the server. A new language also needs its own sample emails here |
| `functions/src/api.js` | Requests from signed-in users (settings, sending, organizing) |
| `functions/src/inbound.js` | Resend webhooks (incoming mail and delivery results) |
| `functions/src/wake.js` | Runs every 5 minutes (snooze, reply threading) |
| `functions/src/signup.js` | Creates accounts (bot check, limit on the number of accounts) |
| `functions/src/clean.js` | Runs once a day (deletes files that nothing uses, and sign-ups not confirmed within 7 days) |
| `scripts/` | Creates the Appwrite tables and deploys the functions |
| `deploy/`, `Dockerfile` | Serves the interface |

## Development

- `npm run lint`, `npm run build`
- `npm run test:functions` (creates temporary data in the Appwrite project from `.env.local` and deletes it at the end)

## License

[MIT](LICENSE), except for the logos in `public/resend/`, which belong to [Resend](https://resend.com/design/brand/logo). The pictures of the Earth in `public/earth/` are made from NASA satellite images (public domain). Resender is not an official Resend service.
