// Registers the emails Resender sends (address verification, password reset) in Appwrite. Safe to run repeatedly.
// Usage: npm run appwrite:emails
import { Client, Project } from "node-appwrite";

if (!process.env.APP_URL) throw new Error("Set APP_URL in .env.local");
const SITE = new URL(process.env.APP_URL).origin;

const mails = [
  {
    templateId: "verification",
    locale: "ja",
    subject: "Resenderのメールアドレスを確認",
    title: "メールアドレスを確認してください",
    lead: "Resenderへのご登録ありがとうございます。下のボタンから、このアドレスの確認を済ませてください。",
    button: "メールアドレスを確認する",
    expiry: "このリンクは1時間だけ有効です。",
    ignore: "登録した覚えがなければ、このメールは無視してください。",
    fallback: "ボタンを押せないときは、次のURLをブラウザに貼り付けてください。"
  },
  {
    templateId: "verification",
    locale: "en",
    subject: "Confirm your email address for Resender",
    title: "Confirm your email address",
    lead: "Thanks for signing up for Resender. Use the button below to confirm that this address is yours.",
    button: "Confirm email address",
    expiry: "This link works for 1 hour.",
    ignore: "If you didn’t sign up, you can ignore this email.",
    fallback: "If the button doesn’t work, paste this URL into your browser."
  },
  {
    templateId: "recovery",
    locale: "ja",
    subject: "Resenderのパスワードを再設定",
    title: "新しいパスワードを決めてください",
    lead: "パスワードの再設定を受け付けました。下のボタンから、新しいパスワードを決められます。",
    button: "パスワードを再設定する",
    expiry: "このリンクは1時間だけ有効です。",
    ignore: "心当たりがなければ、このメールは無視してください。パスワードは変わりません。",
    fallback: "ボタンを押せないときは、次のURLをブラウザに貼り付けてください。"
  },
  {
    templateId: "recovery",
    locale: "en",
    subject: "Reset your Resender password",
    title: "Choose a new password",
    lead: "We received a request to reset your Resender password. Use the button below to choose a new one.",
    button: "Reset password",
    expiry: "This link works for 1 hour.",
    ignore: "If you didn’t ask for this, you can ignore this email. Your password won’t change.",
    fallback: "If the button doesn’t work, paste this URL into your browser."
  }
];

const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Hiragino Sans','Noto Sans JP',Meiryo,sans-serif";
const text = (content, style) => `<p style="margin:0;${font};${style}">${content}</p>`;

const render = ({ locale, title, lead, button, expiry, ignore, fallback }) =>
  `
<div lang="${locale}" style="max-width:480px;margin:0 auto">
  <p style="margin:0 0 36px;${font};font-size:18px;line-height:28px;font-weight:700;color:#111111">
    <img src="${SITE}/mail-logo.png" width="28" height="28" alt="" style="vertical-align:middle;margin-right:8px;border:0">
    <span style="vertical-align:middle">Resender</span>
  </p>
  ${text(title, "font-size:22px;line-height:1.5;font-weight:700;color:#111111")}
  ${text(lead, "margin-top:12px;font-size:15px;line-height:1.8;color:#444444")}
  <table role="presentation" style="width:auto;margin:28px 0"><tr><td style="border-radius:8px;background-color:#111111">
    <a href="{{redirect}}" target="_blank" style="display:inline-block;padding:13px 26px;${font};font-size:15px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none">${button}</a>
  </td></tr></table>
  ${text(`${expiry}<br>${ignore}`, "font-size:14px;line-height:1.8;color:#444444")}
  <div style="margin-top:32px;padding-top:20px;border-top:1px solid #dddddd">
    ${text(fallback, "font-size:12px;line-height:1.7;color:#666666")}
    ${text('<a href="{{redirect}}" target="_blank" style="color:#666666;word-break:break-all">{{redirect}}</a>', "margin-top:6px;font-size:12px;line-height:1.7;color:#666666")}
  </div>
</div>`.trim();

const { VITE_APPWRITE_ENDPOINT, VITE_APPWRITE_PROJECT_ID, APPWRITE_API_KEY } = process.env;
if (!VITE_APPWRITE_ENDPOINT || !VITE_APPWRITE_PROJECT_ID || !APPWRITE_API_KEY) {
  throw new Error("Set the Appwrite connection values in .env.local");
}
const project = new Project(
  new Client().setEndpoint(VITE_APPWRITE_ENDPOINT).setProject(VITE_APPWRITE_PROJECT_ID).setKey(APPWRITE_API_KEY)
);
for (const mail of mails) {
  const { templateId, locale, subject } = mail;
  await project.updateEmailTemplate({ templateId, locale, subject, message: render(mail) });
  console.log(`Registered: ${templateId} (${locale}) ${subject}`);
}
