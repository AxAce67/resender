import type { Samples } from "./samples";

export const en: Samples = {
  email: "you@studio.example",
  sender: "Studio Blue",
  shopSender: "Studio Blue Store",
  signature: "Studio Blue\nhello@studio.example",
  mailboxes: { work: "Work", shop: "Store" },
  labels: { project: "Projects", order: "Orders", money: "Billing" },
  unavailable: "You can’t try this in the sample inbox.",
  file: "This is a sample file from Resender.",
  mails: {
    meeting1: {
      from: "Sam Carter <sam@example.net>",
      subject: "Meeting next week",
      text: "Hi,\n\nHow about Tuesday at 14:00 for our meeting next week?\nIf that doesn’t work for you, please suggest another time."
    },
    meeting2: {
      from: "Sam Carter <sam@example.net>",
      subject: "Re: Meeting next week",
      text: "Hi Sam,\n\nTuesday at 14:00 works for me.\nI’ll bring two ideas for the home page."
    },
    meeting3: {
      from: "Sam Carter <sam@example.net>",
      subject: "Re: Meeting next week",
      text: "Great, see you on Tuesday at 14:00.\n\nI’ve attached the agenda. Could you check the dates on page 3 before we meet?\n\nSam"
    },
    order: {
      from: "Maria Lopez <maria@example.org>",
      subject: "Delivery address for my order",
      text: "Hello,\n\nI ordered a notebook the other day. Can I still change the delivery address from my home to my office?\nIf so, I’ll send you the new address."
    },
    feedback: {
      from: "Emma Wilson <emma@design.example>",
      subject: "Feedback on the new landing page",
      text: "Hi,\n\nLooks great overall! The new headline is much clearer.\n\nI left a few small notes on the mobile layout. Nothing urgent, so any time this week is fine.\n\nEmma"
    },
    shipped: {
      from: "Harbor Paper <info@paper.example>",
      subject: "Your order has shipped",
      html: {
        heading: "Your order has shipped",
        intro: "Thank you for your order. It should arrive tomorrow afternoon.",
        rows: [
          ["Premium paper, A4, 500 sheets", "2", "$24.00"],
          ["Envelopes, 100 pack", "1", "$9.80"]
        ],
        total: ["Total", "$33.80"],
        footer: "Deliver to: Studio Blue"
      }
    },
    invoice: {
      from: "Miller Printing <billing@print.example>",
      subject: "Invoice for December",
      text: "Hello,\n\nPlease find the invoice for December attached. Payment is due by January 31.\n\nIf you have any questions, just reply to this email."
    },
    news: {
      from: "Design Notes Weekly <news@designnote.example>",
      subject: "How to choose comfortable spacing",
      html: {
        heading: "How to choose comfortable spacing",
        intro: "This week is about the space around text. Before you add more of it, check how long your lines are.",
        items: [
          ["Keep lines to 60–75 characters", "In longer lines, it is easy to lose your place."],
          ["Leave more space above headings than below", "Readers see at a glance which text a heading belongs to."]
        ],
        footer: "Design Notes Weekly, issue 128"
      }
    },
    logo1: {
      from: "Olivia Brown <olivia@cafe.example>",
      subject: "Changes to the logo",
      text: "I love all of the logo ideas.\n\nLet’s go with the second one. Could the letters be slightly bolder?"
    },
    logo2: {
      from: "Olivia Brown <olivia@cafe.example>",
      subject: "Re: Changes to the logo",
      text: "Hi Olivia,\n\nThank you! I’ll send you a bolder version by Thursday."
    },
    logo3: {
      from: "Olivia Brown <olivia@cafe.example>",
      subject: "Re: Changes to the logo",
      text: "Thank you! I’m looking forward to it."
    },
    talk: {
      from: "Daniel Reed <daniel@example.com>",
      subject: "Would you speak at our meetup?",
      text: "Hi, it’s been a while.\n\nWould you give a 30-minute talk about websites for small shops at our next meetup?\nWe are planning it for the second Saturday in February."
    },
    domain: {
      from: "Domain Support <support@registrar.example>",
      subject: "Your domain has been renewed",
      text: "studio.example has been renewed.\nThe next renewal is in one year."
    },
    bounced: {
      from: "Lucas Gray <lucas@example.org>",
      subject: "Your order is on its way",
      text: "Hi Lucas,\n\nYour poster has shipped.\nIt should arrive within three days.",
      detail: "550 5.1.1 The email account that you tried to reach does not exist."
    },
    estimate: {
      from: "Chloe Adams <chloe@example.com>",
      subject: "Your quote",
      text: "Hi Chloe,\n\nThank you for getting in touch.\nI’ve attached a quote for you to look at."
    },
    scheduled: {
      from: "Sam Carter <sam@example.net>",
      subject: "See you tomorrow",
      text: "Hi Sam,\n\nI’m looking forward to our meeting tomorrow. I’ll be at the entrance five minutes early."
    },
    snoozed: {
      from: "Ryan Cole <ryan@example.net>",
      subject: "Please review the contract",
      text: "Here is a draft of the contract.\nCould you review it this week?"
    },
    archived: {
      from: "Grace Hall <grace@example.org>",
      subject: "Files received",
      text: "We received the files.\nThey are easy to work with and everyone is happy. Thank you!"
    },
    spam1: {
      from: "Delivery Center <notice@delivery-check.example>",
      subject: "IMPORTANT: We could not deliver your package",
      text: "We could not deliver your package. Confirm your address on the page below within 24 hours."
    },
    spam2: {
      from: "Prize Team <win@prize.example>",
      subject: "Congratulations! You are a winner",
      text: "You have been selected. Claim your prize before the end of today."
    },
    trashed: {
      from: "Room Booking <room@office.example>",
      subject: "Booking canceled",
      text: "Your booking for Room A has been canceled."
    }
  },
  arriving: {
    quote: {
      from: "Noah Kim <noah@example.com>",
      subject: "Could you send me a quote?",
      text: "Hello, my name is Noah.\n\nI found your site and would like a website for my small flower shop. Could you tell me what it would cost and how long it would take?"
    },
    address: {
      from: "Maria Lopez <maria@example.org>",
      subject: "Re: Delivery address for my order",
      text: "Hi, it’s Maria. Here is the new address.\n\n123 Sample Street, 4th floor\nSampletown\n\nThank you for your help."
    }
  },
  files: {
    agenda: "agenda.pdf",
    invoice: "invoice-december.pdf",
    estimate: "quote.pdf",
    contract: "contract-draft.pdf"
  },
  draft: {
    to: "Olivia Brown <olivia@cafe.example>, ",
    subject: "The new version of your logo",
    body: "Hi Olivia,\n\nThe version with bolder letters is ready.\n"
  },
  templates: [
    {
      name: "Reply to an inquiry",
      subject: "Thank you for your message",
      body: "Thank you for your message.\nI’ll get back to you within two business days."
    },
    {
      name: "Shipping notice",
      subject: "Your order has shipped",
      body: "Thank you for your order.\nIt shipped today."
    }
  ]
};
