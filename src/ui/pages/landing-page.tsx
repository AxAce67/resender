import type { ReactNode } from "react";
import { ArrowDown, ArrowRight, Check, Minus } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { isSignupOpen } from "../../lib/signup";
import { Brand } from "../components/brand";

const nav = [
  ["#how", "仕組み"],
  ["#features", "機能"],
  ["#start", "始め方"],
  ["#compare", "公式Inboxesとの違い"],
  ["#faq", "よくある質問"]
];

const lanes = [
  {
    title: "メールが届くとき",
    steps: [
      ["相手", "あなたのドメイン宛てにメールを送る"],
      ["Resend", "メールを受け取り、Webhookで知らせる"],
      ["Resender", "本文と添付を取り込み、受信トレイに表示する"]
    ]
  },
  {
    title: "メールを送るとき",
    steps: [
      ["Resender", "書いたメールを、あなたのAPIキーでResendに渡す"],
      ["Resend", "検証済みのドメインから配送する"],
      ["相手", "いつものメールアプリで受け取る"]
    ]
  }
];

const showcase = [
  {
    image: "compose",
    alt: "メールの作成画面。宛先、件名、本文、添付ファイルが入力されている",
    title: "書きかけも、送り間違いも、やり直せる",
    text: "入力が止まるたびに、添付ファイルごと下書きを保存します。送信ボタンを押したあとも6秒間は取り消せて、下書きに戻ります。",
    points: [
      "会話を見たまま、その下に返信を書ける",
      "相手が送ってきたアドレスから、そのまま返信",
      "日時を決めて送る予約送信と、その取り消し"
    ]
  },
  {
    image: "snooze",
    alt: "スヌーズの画面。今日の夕方、明日の朝、来週の月曜の朝などから選べる",
    title: "今は読まないメールを、いったん隠す",
    text: "スヌーズしたメールは受信トレイから消え、決めた時刻を過ぎると未読で戻ります。戻るまでに最大5分ほどかかります。",
    points: ["スター、アーカイブ、ゴミ箱", "アドレスごとの受信箱、ラベル、自動振り分け", "移動したあとの「元に戻す」"]
  },
  {
    image: "search",
    alt: "「打ち合わせ」の検索結果と、見つかった会話の画面",
    title: "過去のやり取りを、会話ごと見つける",
    text: "件名、差出人、宛先、本文の言葉で探せます。返信は1つの会話にまとまるので、見つけたメールの前後もそのまま読めます。",
    points: [
      "差出人、宛先、期間、添付の有無で絞り込める検索",
      "新着は開いたままの画面に表示",
      "スマートフォンとダークモードに対応"
    ]
  }
];

const shortcuts = [
  ["j / k", "次 / 前のメール"],
  ["e", "アーカイブ"],
  ["b", "スヌーズ"],
  ["s", "スター"],
  ["r / a / f", "返信 / 全員に返信 / 転送"],
  ["c", "新規作成"],
  ["⌘K", "移動先や操作を探す"],
  ["/", "検索"]
];

const steps: Array<[string, string, string]> = [
  ["Resend", "APIキーを作る", "Permissionは「Full access」にします。送信だけのキーでは、メールを受け取れません。"],
  [
    "Resender",
    "キーを貼り、使いたいアドレスを入れる",
    "shop@example.com のように入れるだけです。Resendへのドメインの追加と受信の設定は、Resenderが代わりに行います。別のメールで使用中のドメインなら、変更する前に警告し、サブドメインを提案します。"
  ],
  [
    "ドメインの管理画面",
    "DNSレコードを登録する",
    "送信用と受信用をまとめて表示するので、コピーして登録します。確認は自動で続き、途中で閉じても再開できます。"
  ],
  [
    "Resender",
    "差出人を決めて、テストメールを送る",
    "名前と署名を決めたら、自分宛てに1通送り、届くまでを画面で確かめられます。"
  ]
];

const comparison = [
  ["向いている使い方", "個人が、自分のドメインのメールを読み書きする", "問い合わせ対応などを、チームで分担する"],
  ["使う場所", "日本語の専用Webアプリ", "Resendの管理画面、API、CLIなど"],
  ["受け取り方", "1つの受信トレイにまとめ、アドレスごとの受信箱にも分けられる", "アドレスごとに受信箱を作る"],
  ["整理", "ラベル、自動振り分け、スター、スヌーズ", "ラベル、アーカイブ、担当者の割り当て"],
  ["AIによる自動処理", "なし", "あり（受信メールの仕分けなど）"],
  ["運営", "個人", "Resend"]
];

const available = [
  "受信、送信、返信、転送",
  "アドレスごとの受信箱と、複数のドメイン",
  "太字、文字の色、箇条書き、リンク、画像を使った本文",
  "添付ファイルの送受信",
  "会話ごとの表示、検索、印刷",
  "下書き、定型文、予約送信、送信取り消し",
  "受信箱ごとの差出人の名前と署名",
  "スヌーズ、スター、アーカイブ",
  "届かなかったメールの通知と、宛先を直しての送り直し",
  "迷惑メールの判定と、アドレスやドメインのブロック",
  "メルマガの配信停止",
  "ラベルと自動振り分け",
  "キーボード操作と、閉じていても届く通知"
];

const unavailable = [
  "使うほど賢くなる、学習型の迷惑メールの判定",
  "添付ファイルや画像を付けた予約送信",
  "GmailやIMAPからのメールの取り込み"
];

const safety = [
  ["APIキー", "暗号化して保存し、登録後は画面にも表示しません。送受信のときだけサーバーの中で使います。"],
  [
    "届いたメール",
    "メールと添付ファイルは、Resenderのサーバーに保存します。ほかの利用者からは読めません。本文には、APIキーのような個別の暗号化はしていません。"
  ],
  ["Webhook", "Resendの署名を確かめ、本物と確認できた通知だけを受け付けます。"],
  [
    "迷惑メール",
    "差出人の認証（DMARC）に通らないメールや、怪しい点が重なったメールは迷惑メールに入れ、開いたときに理由を表示します。"
  ],
  ["メール内の画像", "外部の画像は、ボタンを押すまで読み込みません。開いたことを相手に知られるのを防ぎます。"],
  ["HTMLメール", "アプリから切り離した枠の中に表示し、メールに含まれるプログラムは動かしません。"]
];

const faq: Array<[string, ReactNode]> = [
  [
    "Resendとは何ですか？",
    <>
      メールの送受信をAPIで行える、開発者向けのサービスです。詳しくは
      <ExternalLink href="https://resend.com">Resendの公式サイト</ExternalLink>をご覧ください。
    </>
  ],
  [
    "Resendのアカウントがなくても使えますか？",
    "使えません。メールの送受信はすべて、あなたのResendアカウントを通して行います。"
  ],
  [
    "Resendの料金はかかりますか？",
    <>
      Resendのプランに従います。2026年12月時点の無料プランは、送信と受信を合わせて1日100通、月3,000通までです。最新の条件は
      <ExternalLink href="https://resend.com/pricing">Resendの料金ページ</ExternalLink>で確認してください。
    </>
  ],
  [
    "どのアドレスから送信されますか？",
    "登録したドメインの、好きなアドレスから送れます。info@mail.example.com に届いたメールには、info@mail.example.com から返信します。新しく書くときは、受信箱を選んで差出人を切り替えられます。"
  ],
  [
    "メールアドレスを用途ごとに分けられますか？",
    "分けられます。shop@mail.example.com のようにアドレスごとの受信箱を作ると、未読数、差出人の名前、署名が別々になります。同じResendアカウントにあるドメインなら、複数を1つの画面で使えます。"
  ],
  [
    "今使っているGmailなどはどうなりますか？",
    "ResenderがDNSを変更することはありません。同じドメインで別のメールサービスを使っている場合は、MXレコードの変更で受信先が変わるため、サブドメインを使ってください。"
  ],
  ["スマートフォンでも使えますか？", "使えます。ブラウザで開き、ホーム画面に追加すると、アプリのように開けます。"],
  ["Resendに登録する前のメールも読めますか？", "読めません。接続を終えたあとに届いたメールから表示します。"],
  ["Resendが運営しているサービスですか？", "いいえ。個人が開発しているサービスで、Resendの公式サービスではありません。"]
];

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-ink underline underline-offset-4">
      {children}
    </a>
  );
}

type ScreenshotProps = {
  name: string;
  alt: string;
  width: number;
  height: number;
  className: string;
  isFirst?: boolean;
};

function Screenshot({ name, alt, width, height, className, isFirst = false }: ScreenshotProps) {
  return (
    <>
      {(["light", "dark"] as const).map((theme) => (
        <img
          key={theme}
          src={`/lp/${name}-${theme}.webp`}
          alt={alt}
          width={width}
          height={height}
          loading={isFirst && theme === "light" ? undefined : "lazy"}
          className={`${theme === "dark" ? "hidden dark:block" : "dark:hidden"} h-auto w-full ${className}`}
        />
      ))}
    </>
  );
}

type SectionProps = { id?: string; title: string; lead?: ReactNode; isTinted?: boolean; children: ReactNode };

function Section({ id, title, lead, isTinted = false, children }: SectionProps) {
  return (
    <section id={id} className={isTinted ? "bg-canvas" : undefined}>
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <h2 className="text-[1.65rem] leading-snug font-bold sm:text-4xl sm:leading-tight">
          {title.split("|").map((phrase) => (
            <span key={phrase} className="inline-block">
              {phrase}
            </span>
          ))}
        </h2>
        {lead && <p className="mt-5 max-w-2xl text-base leading-8 text-muted">{lead}</p>}
        {children}
      </div>
    </section>
  );
}

function EntryButton() {
  const { user } = useAuth();
  const entry = user
    ? { to: "/inbox", label: "受信トレイを開く" }
    : isSignupOpen
      ? { to: "/signup", label: "アカウントを作成" }
      : { to: "/login", label: "ログイン" };
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <Link
        to={entry.to}
        className="btn h-12 border-transparent bg-white px-7 text-base font-bold text-black hover:bg-white/90"
      >
        {entry.label}
      </Link>
      {!isSignupOpen && !user && <p className="text-sm text-white">現在、新規登録は受け付けていません。</p>}
    </div>
  );
}

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-dvh bg-surface">
      <header className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5 sm:px-8">
        <Brand />
        <nav aria-label="ページ内" className="ml-auto hidden gap-6 text-sm text-muted lg:flex">
          {nav.map(([href, label]) => (
            <a key={href} href={href} className="hover:text-ink">
              {label}
            </a>
          ))}
        </nav>
        <Link to={user ? "/inbox" : "/login"} className="btn ml-auto lg:ml-0">
          {user ? "受信トレイ" : "ログイン"}
        </Link>
      </header>

      <main>
        <div className="bg-linear-to-b from-black from-75% to-transparent to-75%">
          <div className="mx-auto max-w-6xl px-5 pt-14 sm:px-8 sm:pt-20">
            <h1 className="text-[2.1rem] leading-tight font-bold text-white sm:text-6xl sm:leading-[1.15]">
              {["Resendを、", "いつもの", "メールアプリに。"].map((phrase, index) => (
                <span key={phrase} className={index ? "inline-block" : "block"}>
                  {phrase}
                </span>
              ))}
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-8 text-white sm:text-lg sm:leading-9">
              Resenderは、メール配信サービス「Resend」につないで使う日本語のWebメールです。自分のAPIキーを登録すると、独自ドメインに届いたメールをブラウザで読み、そのドメインから返信できます。
            </p>
            <div className="mt-8">
              <EntryButton />
            </div>
            <p className="mt-5 text-sm leading-6 text-white">
              利用には、Resendのアカウントと自分のドメインが必要です。
            </p>
            <div className="mt-12 hidden sm:block">
              <Screenshot
                name="app"
                alt="受信トレイの画面。左にメールの一覧、右に選んだ会話が表示されている"
                width={1280}
                height={760}
                isFirst
                className="rounded-xl border border-line shadow-2xl"
              />
            </div>
            <div className="mx-auto mt-10 max-w-72 sm:hidden">
              <Screenshot
                name="phone"
                alt="スマートフォンの受信トレイの画面"
                width={390}
                height={780}
                isFirst
                className="rounded-3xl border border-line shadow-2xl"
              />
            </div>
          </div>
        </div>

        <Section
          id="how"
          title="届けるのはResend、|読み書きするのはResender"
          lead="Resendは、メールの送受信をAPIで行える開発者向けのサービスです。Resenderはその上で動く画面で、メールの配送はすべてあなたのResendアカウントが行います。"
        >
          <div className="mt-12 space-y-10">
            {lanes.map(({ title, steps }) => (
              <div key={title}>
                <h3 className="text-lg font-bold">{title}</h3>
                <ol className="mt-4 flex flex-col gap-2 md:flex-row md:items-stretch">
                  {steps.map(([who, text], index) => (
                    <li key={who} className="contents">
                      {index > 0 && (
                        <span aria-hidden className="flex shrink-0 items-center justify-center text-muted">
                          <ArrowDown size={20} className="md:hidden" />
                          <ArrowRight size={20} className="hidden md:block" />
                        </span>
                      )}
                      <div
                        className={`flex-1 rounded-xl border p-5 ${
                          who === "Resender"
                            ? "border-ink bg-ink text-surface"
                            : who === "Resend"
                              ? "border-ink"
                              : "border-line"
                        }`}
                      >
                        <p className="text-lg font-bold">{who}</p>
                        <p className="mt-1 text-sm leading-7">{text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
          <p className="mt-10 max-w-2xl text-sm leading-7 text-muted">
            届いたメールはResenderにも保存します。Resend側の保存期間（2026年12月時点でFree、Pro、Scaleは30日）を過ぎても、Resenderで読み返せます。
          </p>
        </Section>

        <Section id="features" isTinted title="毎日のメールに使う機能">
          <div className="mt-14 space-y-20 sm:space-y-28">
            {showcase.map(({ image, alt, title, text, points }, index) => (
              <div
                key={image}
                className={`grid items-center gap-8 lg:gap-14 ${index % 2 ? "lg:grid-cols-[2fr_3fr]" : "lg:grid-cols-[3fr_2fr]"}`}
              >
                <div className={index % 2 ? "lg:order-2" : undefined}>
                  <Screenshot
                    name={image}
                    alt={alt}
                    width={964}
                    height={640}
                    className="rounded-xl border border-line shadow-lg"
                  />
                </div>
                <div>
                  <h3 className="text-xl leading-snug font-bold sm:text-2xl">{title}</h3>
                  <p className="mt-4 text-base leading-8 text-muted">{text}</p>
                  <ul className="mt-5 space-y-2 text-sm leading-7">
                    {points.map((point) => (
                      <li key={point} className="flex gap-2.5">
                        <Check size={17} aria-hidden className="mt-1.5 shrink-0 text-ink" />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-20 border-t border-line pt-12 sm:mt-28">
            <h3 className="text-xl font-bold sm:text-2xl">マウスを使わずに片付ける</h3>
            <dl className="mt-6 grid gap-x-10 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
              {shortcuts.map(([key, label]) => (
                <div key={key} className="flex items-center gap-3">
                  <dt className="shrink-0 rounded-md border border-line bg-surface px-2.5 py-1 font-mono text-sm whitespace-nowrap">
                    {key}
                  </dt>
                  <dd className="text-sm">{label}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Section>

        <Section
          id="start"
          title="Resendとつなぐ手順"
          lead="画面の案内どおりに、1つずつ進めます。DNSの反映には時間がかかることがあります。"
        >
          <div className="mt-12 grid items-start gap-14 lg:grid-cols-2">
            <ol className="space-y-8">
              {steps.map(([where, title, text], index) => (
                <li key={title} className="grid grid-cols-[2.5rem_1fr] gap-x-3">
                  <span aria-hidden className="text-3xl leading-none font-bold text-ink tabular-nums">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-lg leading-snug font-bold">{title}</h3>
                    <p className="mt-1 text-xs font-semibold text-muted">{where}で行う</p>
                    <p className="mt-2 text-sm leading-7 text-muted">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <figure className="lg:sticky lg:top-8">
              <Screenshot
                name="settings"
                alt="ResenderでDNSを登録する画面。ファイルの保存、Cloudflareでの読み込み、確認の3つの手順が並んでいる"
                width={576}
                height={620}
                className="rounded-xl border border-line shadow-lg"
              />
              <figcaption className="mt-4 text-sm leading-6 text-muted">
                DNSレコードの登録画面。どこまで確認できたかが、1件ずつ分かります。
              </figcaption>
            </figure>
          </div>
        </Section>

        <Section
          id="compare"
          isTinted
          title="Resend公式の|「Inboxes」との違い"
          lead={
            <>
              Resendにも、受信箱の機能
              <ExternalLink href="https://resend.com/docs/dashboard/inboxes/introduction">Inboxes</ExternalLink>
              があります。チームでの問い合わせ対応なら、公式のInboxesが向いています。
            </>
          }
        >
          <div className="mt-10">
            <table className="w-full table-fixed border-collapse text-left text-[0.8125rem] leading-6 sm:text-sm sm:leading-7">
              <thead>
                <tr className="border-b-2 border-ink sm:text-base">
                  <th scope="col" className="w-[24%] py-3 pr-3 sm:w-1/5">
                    <span className="sr-only">項目</span>
                  </th>
                  <th scope="col" className="py-3 pr-3 text-ink sm:pr-6">
                    Resender
                  </th>
                  <th scope="col" className="py-3">
                    Resend Inboxes
                  </th>
                </tr>
              </thead>
              <tbody>
                {comparison.map(([item, ours, theirs]) => (
                  <tr key={item} className="border-b border-line align-top">
                    <th scope="row" className="py-4 pr-3 font-bold">
                      {item}
                    </th>
                    <td className="py-4 pr-3 sm:pr-6">{ours}</td>
                    <td className="py-4 text-muted">{theirs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs leading-6 text-muted">
            2026年12月時点のResendの公式ドキュメントをもとにしています。
          </p>
        </Section>

        <Section title="できることと、|まだできないこと">
          <div className="mt-10 grid gap-12 sm:grid-cols-2">
            <div>
              <h3 className="border-b-2 border-ink pb-3 text-lg font-bold">できること</h3>
              <ul className="mt-4 space-y-3 text-sm leading-7">
                {available.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <Check size={17} aria-hidden className="mt-1.5 shrink-0 text-ink" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="border-b-2 border-line pb-3 text-lg font-bold">まだできないこと</h3>
              <ul className="mt-4 space-y-3 text-sm leading-7 text-muted">
                {unavailable.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <Minus size={17} aria-hidden className="mt-1.5 shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Section>

        <Section isTinted title="APIキーとメールの扱い">
          <dl className="mt-10 divide-y divide-line border-y border-line">
            {safety.map(([title, text]) => (
              <div key={title} className="grid gap-2 border-line py-6 sm:grid-cols-[1fr_3fr] sm:gap-10">
                <dt className="font-bold">{title}</dt>
                <dd className="text-sm leading-7 text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="faq" title="よくある質問">
          <div className="mt-10 max-w-3xl divide-y divide-line border-y border-line">
            {faq.map(([question, answer]) => (
              <details key={question} className="group border-line">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-bold [&::-webkit-details-marker]:hidden">
                  {question}
                  <ArrowDown
                    size={18}
                    aria-hidden
                    className="shrink-0 text-muted transition-transform group-open:rotate-180"
                  />
                </summary>
                <p className="pb-6 text-sm leading-7 text-muted">{answer}</p>
              </details>
            ))}
          </div>
        </Section>

        <div className="bg-black">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
            <p className="mb-7 text-2xl leading-snug font-bold text-white sm:text-4xl sm:leading-tight">
              Resendに届くメールを、ここで読む。
            </p>
            <EntryButton />
          </div>
        </div>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 sm:px-8">
        <Brand />
        <p className="text-xs leading-relaxed text-muted">
          個人が開発しているサービスです。Resendの公式サービスではありません。
        </p>
      </footer>
    </div>
  );
}
