export const ja = {
  email: "you@studio.example",
  sender: "青空デザイン",
  shopSender: "青空ストア",
  signature: "青空デザイン\nhello@studio.example",
  mailboxes: { work: "仕事", shop: "ストア" },
  labels: { project: "制作", order: "注文", money: "経理" },
  unavailable: "見本では、この操作は試せません。",
  file: "This is a sample file from Resender.",
  mails: {
    meeting1: {
      from: "佐藤 健 <sato@example.net>",
      subject: "来週の打ち合わせについて",
      text: "お世話になっております。佐藤です。\n\n来週の打ち合わせですが、火曜の14時からでいかがでしょうか。\nご都合が悪ければ、別の時間をお知らせください。"
    },
    meeting2: {
      from: "佐藤 健 <sato@example.net>",
      subject: "Re: 来週の打ち合わせについて",
      text: "佐藤さん\n\nご連絡ありがとうございます。火曜の14時で大丈夫です。\n当日は、トップページの案を2つお見せします。"
    },
    meeting3: {
      from: "佐藤 健 <sato@example.net>",
      subject: "Re: 来週の打ち合わせについて",
      text: "ありがとうございます。では、火曜の14時にお待ちしています。\n\n当日の資料を添付しました。3ページ目の日程だけ、先にご確認いただけると助かります。\n\n佐藤"
    },
    order: {
      from: "高橋 美咲 <takahashi@example.org>",
      subject: "注文した商品の届け先について",
      text: "はじめまして、先日ノートを注文した高橋です。\n\n届け先を自宅から職場に変更したいのですが、まだ間に合いますか？\n間に合うようでしたら、新しい住所をお送りします。"
    },
    feedback: {
      from: "Emma Wilson <emma@design.example>",
      subject: "Feedback on the new landing page",
      text: "Hi,\n\nLooks great overall! The new headline is much clearer.\n\nI left a few small notes on the mobile layout. Nothing urgent, so any time this week is fine.\n\nEmma"
    },
    shipped: {
      from: "山本紙店 <info@paper.example>",
      subject: "ご注文の商品を発送しました",
      html: {
        heading: "商品を発送しました",
        intro: "ご注文ありがとうございます。明日の午後にお届けする予定です。",
        rows: [
          ["上質紙 A4 500枚", "2", "2,400円"],
          ["封筒 長形3号 100枚", "1", "980円"]
        ],
        total: ["合計", "3,380円"],
        footer: "お届け先：青空デザイン 様"
      }
    },
    invoice: {
      from: "中村印刷 <billing@print.example>",
      subject: "12月分の請求書をお送りします",
      text: "いつもお世話になっております。中村印刷の経理担当です。\n\n12月分の請求書を添付しました。1月31日までにお振り込みをお願いいたします。\n\nご不明な点があれば、このメールにご返信ください。"
    },
    news: {
      from: "週刊デザインノート <news@designnote.example>",
      subject: "読みやすい余白の決め方",
      html: {
        heading: "読みやすい余白の決め方",
        intro: "今週は、文章のまわりの余白を取り上げます。広げる前に、まず行の長さを見直してみましょう。",
        items: [
          ["1行は35〜40文字まで", "長すぎる行は、次の行の始まりを見失いやすくなります。"],
          ["見出しは、下より上を広く", "どの文章の見出しなのかが、ひと目でわかります。"]
        ],
        footer: "週刊デザインノート 第128号"
      }
    },
    logo1: {
      from: "伊藤 さくら <ito@cafe.example>",
      subject: "ロゴの修正について",
      text: "ロゴの案、どれもすてきでした。\n\n2番目の案で進めたいです。文字をもう少しだけ太くできますか？"
    },
    logo2: {
      from: "伊藤 さくら <ito@cafe.example>",
      subject: "Re: ロゴの修正について",
      text: "伊藤さん\n\nありがとうございます。文字を太くした版を、木曜までにお送りします。"
    },
    logo3: {
      from: "伊藤 さくら <ito@cafe.example>",
      subject: "Re: ロゴの修正について",
      text: "ありがとうございます！楽しみにしています。"
    },
    talk: {
      from: "小林 誠 <kobayashi@example.com>",
      subject: "勉強会でお話しいただけませんか",
      text: "ご無沙汰しています。小林です。\n\n来月の勉強会で、小さなお店のサイト作りについて30分ほどお話しいただけませんか。\n日程は2月の第2土曜を考えています。"
    },
    domain: {
      from: "ドメイン管理 <support@registrar.example>",
      subject: "ドメインの更新が完了しました",
      text: "studio.example の更新が完了しました。\n次の更新日は1年後です。"
    },
    bounced: {
      from: "渡辺 翔 <watanabe@example.org>",
      subject: "発送のお知らせ",
      text: "渡辺さま\n\nご注文のポスターを発送しました。\n3日以内にお届けする予定です。",
      detail: "550 5.1.1 The email account that you tried to reach does not exist."
    },
    estimate: {
      from: "松本 葵 <matsumoto@example.com>",
      subject: "お見積もりをお送りします",
      text: "松本さま\n\nお問い合わせありがとうございます。\nお見積もりを添付しましたので、ご確認ください。"
    },
    scheduled: {
      from: "佐藤 健 <sato@example.net>",
      subject: "明日の打ち合わせの確認",
      text: "佐藤さん\n\n明日はよろしくお願いします。開始の5分前に、入り口でお待ちしています。"
    },
    snoozed: {
      from: "加藤 優 <kato@example.net>",
      subject: "契約書の確認をお願いします",
      text: "契約書の案をお送りします。\n今週中にご確認いただけますか？"
    },
    archived: {
      from: "清水 陽菜 <shimizu@example.org>",
      subject: "納品物を受け取りました",
      text: "データを受け取りました。\nとても使いやすく、みんな喜んでいます。ありがとうございました。"
    },
    spam1: {
      from: "配送センター <notice@delivery-check.example>",
      subject: "【重要】お荷物をお届けできませんでした",
      text: "お荷物をお届けできませんでした。24時間以内に、下のページで住所を確認してください。"
    },
    spam2: {
      from: "当選のお知らせ <win@prize.example>",
      subject: "おめでとうございます！当選しました",
      text: "あなたが選ばれました。受け取りの手続きは本日までです。"
    },
    trashed: {
      from: "会議室予約 <room@office.example>",
      subject: "予約を取り消しました",
      text: "会議室Aの予約を取り消しました。"
    }
  },
  arriving: {
    quote: {
      from: "田中 直子 <tanaka@example.com>",
      subject: "お見積もりのお願い",
      text: "はじめまして、田中と申します。\n\nサイトを拝見しました。小さな花屋のサイト制作をお願いした場合の、費用と期間を教えていただけますか？"
    },
    address: {
      from: "高橋 美咲 <takahashi@example.org>",
      subject: "Re: 注文した商品の届け先について",
      text: "高橋です。新しい届け先をお送りします。\n\n〒000-0000\n見本市見本町1-2-3 見本ビル4階\n\nお手数をおかけしますが、よろしくお願いします。"
    }
  },
  files: {
    agenda: "打ち合わせ資料.pdf",
    invoice: "請求書_12月.pdf",
    estimate: "見積書.pdf",
    contract: "契約書_案.pdf"
  },
  draft: {
    to: "伊藤 さくら <ito@cafe.example>, ",
    subject: "ロゴの修正版をお送りします",
    body: "伊藤さん\n\n文字を太くした版ができました。\n"
  },
  templates: [
    {
      name: "お問い合わせへの返信",
      subject: "お問い合わせありがとうございます",
      body: "お問い合わせありがとうございます。\n内容を確認して、2営業日以内にご返信します。"
    },
    {
      name: "発送のお知らせ",
      subject: "商品を発送しました",
      body: "ご注文ありがとうございます。\n本日、商品を発送しました。"
    }
  ]
};
