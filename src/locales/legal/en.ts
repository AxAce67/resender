import type { Legal } from "./ja";

export const legal: Legal = {
  terms: {
    title: "Terms of Service",
    lead: "These are the rules for using Resender (the “service”). By creating an account, you agree to them. If this translation differs from the Japanese version, the Japanese version applies.",
    sections: [
      {
        title: "1. About the service",
        text: [
          "Aki (the “operator”) runs this service as an individual. It is a mail client for your own domain that works with your own Resend account. It is not an official Resend service.",
          "The operator has filed the notification required by Japan’s Telecommunications Business Act.",
          "It is free of charge and shows no ads."
        ]
      },
      {
        title: "2. Your account",
        items: [
          "Sign up with an email address you can receive mail at. You can’t start using the service until you confirm it with the code we email you. Accounts that are not confirmed within 7 days of signing up are deleted automatically.",
          "Keep your password to yourself. If you notice someone else using your account, change the password right away and tell the operator.",
          "Making a recovery key and keeping it somewhere other than your password is recommended. Only your password or the recovery key opens your stored email, so if you forget your password without one, not even the operator can get that email back.",
          "If you are a minor, get the consent of a parent or guardian first."
        ]
      },
      {
        title: "3. Resend and your domain",
        items: [
          "You bring your own Resend account and domain. You pay any Resend charges yourself, and Resend’s terms apply to you as well.",
          "Only register API keys and domains that are yours or that you have permission to use.",
          "Outages, limits or changes at Resend can stop you from sending or receiving."
        ]
      },
      {
        title: "4. What you must not do",
        items: [
          "Break the law or violate the rights of others",
          "Send spam, fraudulent email, malware or similar",
          "Impersonate a person or company",
          "Send promotional email to people who have not agreed to receive it",
          "Overload the servers, get around limits, or try to gain unauthorized access",
          "Interfere with other people’s use of the service"
        ],
        after: ["If you find a security weakness, tell the operator before using or publishing it."]
      },
      {
        title: "5. Email and attachments",
        text: [
          "Email and attachments belong to you or their original owners. The operator stores, displays and sends them only as needed to run the service.",
          "When email is received or sent, software automatically examines its sender, subject, body and other parts to detect spam, apply your rules, group replies and encrypt it. By using the service, you consent to this.",
          "Storage and the number of requests are limited. When your storage is full, sending and receiving stop until you make room.",
          "The operator keeps backups but can’t promise that everything can be restored. Keep your own copy of important email."
        ]
      },
      {
        title: "6. Suspension",
        text: [
          "The operator may suspend or delete your account if you break these terms, or if others or the servers could be harmed. Except in urgent cases, you’ll be told by email first."
        ]
      },
      {
        title: "7. Leaving",
        text: [
          "You can delete your account at any time in Settings, under “Account”. The privacy policy explains what is deleted and what remains."
        ]
      },
      {
        title: "8. Changes, interruptions and closure",
        text: [
          "Features may change, and the service may stop for maintenance or because of a failure.",
          "If the service is going to close, you’ll be told at your registered email address at least 30 days before, unless that is impossible."
        ]
      },
      {
        title: "9. Liability",
        text: [
          "The service is provided as it is. There is no guarantee that it will always run, that every email will arrive, or that data will never be lost. Don’t rely on it alone for messages with a deadline or that concern someone’s life or safety.",
          "The operator is liable under the law for damage caused intentionally or by gross negligence.",
          "For damage caused by the operator’s slight negligence, compensation is limited to direct damage that would ordinarily occur, up to 10,000 yen."
        ]
      },
      {
        title: "10. Changes to these terms",
        text: [
          "These terms may change. You’ll be told of major changes that affect you negatively at your registered email address at least 30 days before they take effect."
        ]
      },
      {
        title: "11. Source code",
        text: [
          "The source code of the service is published under the MIT License. That license, not these terms, applies when you use the code."
        ]
      },
      { title: "12. Governing law", text: ["These terms are governed by the laws of Japan."] }
    ]
  },
  privacy: {
    title: "Privacy Policy",
    lead: "This explains what information Resender (the “service”) stores, why, and where. If this translation differs from the Japanese version, the Japanese version applies.",
    sections: [
      {
        title: "1. Who runs the service",
        text: [
          "Aki (the “operator”) runs this service as an individual.",
          "The operator’s full name and address will be provided without delay when requested on a legal basis."
        ]
      },
      {
        title: "2. What is stored",
        items: [
          "Account: your email address, a value calculated from your password in a form that can’t be turned back, the keys that open your email (locked with your password and, if you made one, your recovery key), and when you signed up. With two-step login on, also the key shared with your authenticator app and your recovery codes",
          "Email: the body, subject, sender, recipients, date, attachments and delivery results of email you send and receive, and your drafts. Bodies, subjects, attachments and drafts are encrypted so that only you can open them",
          "Settings: mailboxes, signatures, labels, rules, templates, blocked senders, contacts, and your automatic reply and when it was sent. Templates are encrypted so that only you can open them",
          "Resend connection: your API key and webhook secret, both encrypted",
          "Notifications: the delivery address of each browser where you turned them on",
          "Records: the IP address, approximate country and browser type of devices that are logged in, and the time and IP address of requests"
        ],
        after: ["Email also contains information about the people you write to and hear from."]
      },
      {
        title: "3. Why it is used",
        items: [
          "To run the service: sending, receiving, showing and searching email, and notifications",
          "To check who you are and prevent misuse",
          "To investigate problems and answer inquiries",
          "To send important notices"
        ],
        after: [
          "It is not used for ads, profiling or AI training, and it is never sold. The service does not use analytics."
        ]
      },
      {
        title: "4. Whether anyone reads your email",
        text: [
          "The subjects, bodies and attachments of stored email, and your drafts and templates, are encrypted so that only your password or recovery key opens them. Neither is ever sent to the server, so the operator can’t open what is stored.",
          "The following is not encrypted this way, and the operator, who manages the server, is technically able to read it: senders, recipients, dates, how email is organized (such as folders and labels), delivery results, the size of attachments, contacts, signatures, the conditions of your rules, and the text of your automatic reply.",
          "While email is being received or sent, the server handles its content in readable form, and keeps only the encrypted version afterwards. Resend also keeps email for the period it sets, and the operator holds your Resend API key in order to send and receive for you.",
          "The encryption is done in your browser by software that this site delivers. You can check that software in the published source code, but this design does not protect against an attack that alters the site itself.",
          "What your email says, and who you exchange it with and when, is protected as the secrecy of communications under the Telecommunications Business Act. The operator looks at it only with your consent, on a legal basis such as a court warrant, or where the law allows it and it can’t be avoided in dealing with an attack or a failure.",
          "Software automatically examines email while it is received or sent, for spam detection, rules and similar features. The results are used only to show them to you. Searching stored email happens in your own browser."
        ]
      },
      {
        title: "5. Who receives information",
        text: ["The service relies on the companies below. Information may be handled outside Japan."],
        items: [
          "Resend (United States): sends and receives email through your own account. Resend’s privacy policy applies there",
          "SDCC (Japan): the server where data is stored",
          "Cloudflare (United States): relays traffic to the site, protects it from attacks, and checks on the sign-up page that you are not a bot (Turnstile). The check sends details such as your IP address and browser to Cloudflare",
          "Google (United States): stores encrypted backups. Google does not have the key",
          "Browser vendors (such as Google, Apple, Mozilla and Microsoft): deliver notifications if you turn them on. Their content is encrypted"
        ],
        after: [
          "The people you write to receive your email, of course. When you unsubscribe, a request is sent to the address the sender specified. When you show external images, the server that hosts them can see details such as your IP address.",
          "Beyond this, information is shared only with your consent or when the law requires it."
        ]
      },
      {
        title: "6. How long it is kept",
        items: [
          "Email and settings: until you delete them or your account",
          "Accounts that are not confirmed: about 7 days after signing up",
          "Records of requests to the app: 14 days",
          "Access logs: the oldest are removed once a set size is reached",
          "Details of logged-in devices: until you log out or the session expires",
          "Backups: up to about 13 months"
        ],
        after: [
          "When you delete your account, the current data is deleted right away. Copies in backups disappear when their period ends. Until then they stay encrypted and are used only to recover from a failure.",
          "Backups made before email was stored so that only you can open it still hold earlier email in a form the operator is technically able to read. They disappear after the same period."
        ]
      },
      {
        title: "7. Security",
        items: [
          "Connections are encrypted.",
          "Stored email is encrypted so that only you can open it.",
          "Access is separated per user, so others can’t read your data.",
          "API keys are encrypted and never shown again after you save them.",
          "Backups are encrypted and also kept away from the server."
        ],
        after: ["If information leaks and you could be affected, you’ll be told promptly by email what is known."]
      },
      {
        title: "8. Browser storage and external transmission",
        text: [
          "Cookies and similar storage keep you logged in and remember your language, appearance and notification settings. The keys that open your email, and a copy of your email for searching, are also stored in your browser. The copy is encrypted, and both are removed when you log out. They are not used for ads or to follow you on other sites.",
          "Your browser does not send information to other companies for ads or analytics."
        ]
      },
      {
        title: "9. Your rights",
        text: [
          "You can ask to see, correct, delete or stop the use of your information. You can do most of this yourself in the app. For anything else, write to the contact below from your registered email address. The operator will check that it is you and then respond."
        ]
      },
      {
        title: "10. Changes",
        text: ["This policy may change. You’ll be told of major changes in advance at your registered email address."]
      }
    ]
  }
};
