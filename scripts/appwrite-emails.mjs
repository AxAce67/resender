// Registers the emails Resender sends (sign-up code, password reset, login alert) in Appwrite, and turns the login alert on. Safe to run repeatedly.
// Usage: npm run appwrite:emails
import { Client, Project } from "node-appwrite";

if (!process.env.APP_URL) throw new Error("Set APP_URL in .env.local");
const SITE = new URL(process.env.APP_URL).origin;

const words = {
  ja: {
    otpVerification: {
      subject: "Resenderの確認コード：{{otp}}",
      title: "確認コード",
      lead: "Resenderの画面に、この6桁を入力してください。",
      note: "15分間だけ有効です。",
      ignore: "登録した覚えがなければ、このメールは無視してください。コードはだれにも教えないでください。"
    },
    recovery: {
      subject: "Resenderのパスワードの再設定",
      title: "パスワードの再設定",
      lead: "下のボタンから、新しいパスワードを決めてください。",
      button: "新しいパスワードを決める",
      note: "1時間だけ有効です。",
      ignore: "心当たりがなければ、このメールは無視してください。パスワードは変わりません。",
      fallback: "ボタンを押せないときは、このURLをブラウザに貼り付けてください。"
    },
    sessionAlert: {
      subject: "Resenderに新しいログインがありました",
      title: "新しいログイン",
      lead: "あなたのアカウントに、次の端末からログインがありました。",
      rows: { device: "ブラウザ", country: "国", ipAddress: "IPアドレス" },
      button: "ログイン中の端末を見る",
      note: "あなたのログインなら、何もしなくて大丈夫です。",
      ignore:
        "心当たりがなければ、設定の「アカウント」でパスワードを変えてください。ほかの端末はすべてログアウトされます。"
    },
    sender: "Resendを使うWebメール。個人が開発しているサービスで、Resendの公式サービスではありません。"
  },
  en: {
    otpVerification: {
      subject: "{{otp}} is your Resender code",
      title: "Your code",
      lead: "Enter these 6 digits in Resender.",
      note: "The code works for 15 minutes.",
      ignore: "If you didn’t sign up, you can ignore this email. Never share the code with anyone."
    },
    recovery: {
      subject: "Reset your Resender password",
      title: "Reset your password",
      lead: "Use the button below to choose a new password.",
      button: "Choose a new password",
      note: "The link works for 1 hour.",
      ignore: "If you didn’t ask for this, you can ignore this email. Your password won’t change.",
      fallback: "If the button doesn’t work, paste this URL into your browser."
    },
    sessionAlert: {
      subject: "New login to Resender",
      title: "New login",
      lead: "Someone logged in to your account from this device.",
      rows: { device: "Browser", country: "Country", ipAddress: "IP address" },
      button: "View your devices",
      note: "If this was you, there’s nothing to do.",
      ignore:
        "If it wasn’t you, change your password under “Account” in the settings. That logs out every other device."
    },
    sender: "Webmail for Resend. Made by an individual, and not an official Resend service."
  }
};

const sans = "-apple-system,BlinkMacSystemFont,'Segoe UI','Hiragino Sans','Noto Sans JP',Meiryo,sans-serif";
const mono = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
const text = (content, style) => `<p style="margin:0;font-family:${sans};${style}">${content}</p>`;
const small = "font-size:13px;line-height:1.8;color:#666666";
const block = (content) =>
  `<table role="presentation" style="width:100%;margin:28px 0 14px"><tr><td align="center" style="border-radius:10px;background-color:#0d0d0d;text-align:center">${content}</td></tr></table>`;

const code = `<p style="margin:0;padding:24px 0 24px 10px;font-family:${mono};font-size:36px;line-height:44px;font-weight:700;letter-spacing:10px;color:#ffffff">{{otp}}</p>`;
const link = (label, url = "{{redirect}}") =>
  `<a href="${url}" target="_blank" style="display:block;padding:18px 16px;font-family:${sans};font-size:16px;line-height:24px;font-weight:700;color:#ffffff;text-decoration:none;word-break:normal">${label}</a>`;

const table = (rows) =>
  `<table role="presentation" style="width:100%;margin-top:20px;border-collapse:collapse">${Object.entries(rows)
    .map(
      ([name, label]) =>
        `<tr><td style="padding:10px 16px 10px 0;border-top:1px solid #e2e2e2;font-family:${sans};font-size:13px;color:#666666;white-space:nowrap">${label}</td><td style="width:100%;padding:10px 0;border-top:1px solid #e2e2e2;font-family:${sans};font-size:15px;color:#0d0d0d;word-break:break-word">{{${name}}}</td></tr>`
    )
    .join("")}</table>`;

function render(templateId, locale) {
  const { title, lead, rows, button, note, ignore, fallback } = words[locale][templateId];
  const url = `<a href="{{redirect}}" target="_blank" style="color:#666666;word-break:break-all">{{redirect}}</a>`;
  return `
<div lang="${locale}" style="max-width:440px;margin:0 auto">
  <a href="${SITE}" target="_blank" style="text-decoration:none;color:#0d0d0d">
    <img src="${SITE}/mail-logo.png" width="32" height="32" alt="" style="vertical-align:middle;margin-right:8px;border:0">
    <span style="vertical-align:middle;font-family:${sans};font-size:18px;line-height:32px;font-weight:700;color:#0d0d0d">Resender</span>
  </a>
  ${text(title, "margin-top:36px;font-size:24px;line-height:1.5;font-weight:700;color:#0d0d0d")}
  ${text(lead, "margin-top:6px;font-size:15px;line-height:1.8;color:#333333")}
  ${rows ? table(rows) : ""}
  ${block(button ? link(button, rows && `${SITE}/settings/account`) : code)}
  ${text(note, small)}
  ${text(ignore, `margin-top:20px;${small}`)}
  ${fallback ? text(`${fallback}<br>${url}`, `margin-top:20px;${small}`) : ""}
  ${text(words[locale].sender, "margin-top:36px;padding-top:18px;border-top:1px solid #e2e2e2;font-size:12px;line-height:1.7;color:#767676")}
</div>`.trim();
}

const { VITE_APPWRITE_ENDPOINT, VITE_APPWRITE_PROJECT_ID, APPWRITE_API_KEY } = process.env;
if (!VITE_APPWRITE_ENDPOINT || !VITE_APPWRITE_PROJECT_ID || !APPWRITE_API_KEY) {
  throw new Error("Set the Appwrite connection values in .env.local");
}
const project = new Project(
  new Client().setEndpoint(VITE_APPWRITE_ENDPOINT).setProject(VITE_APPWRITE_PROJECT_ID).setKey(APPWRITE_API_KEY)
);
for (const locale of ["ja", "en"]) {
  for (const templateId of ["otpVerification", "recovery", "sessionAlert"]) {
    const { subject } = words[locale][templateId];
    await project.updateEmailTemplate({ templateId, locale, subject, message: render(templateId, locale) });
    console.log(`Registered: ${templateId} (${locale}) ${subject}`);
  }
}
// Sent when someone logs in while the account is also logged in elsewhere
await project.updateSessionAlertPolicy({ enabled: true });
console.log("Turned on: login alert");
