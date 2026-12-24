import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Monitor, Moon, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { isNotifySupported } from "../../lib/desktop-notify";
import { isInstalled, useInstall } from "../../lib/install";
import { notify } from "../../lib/notify";
import { useNotifySetup } from "../../lib/notify-setup";
import { needsHomeScreen, testPush } from "../../lib/push";
import { listBlockedSenders, setSenderRule } from "../../lib/senders";
import { applyTheme, getTheme, type Theme } from "../../lib/theme";
import { FormField } from "../components/form-field";
import { SignOutDialog } from "../components/sign-out-dialog";
import { EmptyNote, SettingsSection } from "./section";

export function BlockedSettings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data, error } = useQuery({
    queryKey: ["blocked-senders", user?.id],
    enabled: Boolean(user),
    queryFn: () => listBlockedSenders(user!.id)
  });
  const [typed, setTyped] = useState("");
  const block = useMutation({
    mutationFn: () => setSenderRule([typed.trim()], "blocked"),
    onSuccess: () => {
      setTyped("");
      notify("ブロックしました");
      return queryClient.invalidateQueries({ queryKey: ["blocked-senders"] });
    }
  });
  const unblock = useMutation({
    mutationFn: (address: string) => setSenderRule([address], null),
    onSuccess: () => notify("ブロックを解除しました"),
    onError: (error) => notify(`解除できませんでした: ${toErrorMessage(error)}`),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["blocked-senders"] })
  });
  return (
    <SettingsSection
      title="ブロックした差出人"
      description="ここにある差出人からのメールは、迷惑メールに入ります。解除しても、届いているメールは移動しません。"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          block.mutate();
        }}
        className="mb-6 flex items-start gap-2"
      >
        <div className="min-w-0 flex-1">
          <FormField
            label="アドレスかドメイン"
            required
            maxLength={320}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            placeholder="@example.com"
            hint="@から入れると、そのドメインのすべてのアドレスをブロックします。"
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              block.reset();
            }}
          />
        </div>
        <button disabled={block.isPending} className="btn mt-6.5">
          ブロックする
        </button>
      </form>
      {block.error && <p className="alert mb-6 text-danger">{toErrorMessage(block.error)}</p>}
      {error && <p className="alert text-danger">一覧を取得できませんでした: {toErrorMessage(error)}</p>}
      {data?.length === 0 && (
        <EmptyNote>ブロックしている差出人はいません。メールを開いて「迷惑メール」を押しても追加できます。</EmptyNote>
      )}
      {data && data.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {data.map(({ $id, address }) => (
            <li key={$id} className="flex min-h-14 items-center gap-3 border-line pr-3 pl-4">
              <span className="min-w-0 flex-1 truncate text-sm">{address}</span>
              <button
                disabled={unblock.isPending}
                onClick={() => unblock.mutate(address)}
                aria-label={`${address}のブロックを解除`}
                className="btn h-9"
              >
                解除
              </button>
            </li>
          ))}
        </ul>
      )}
    </SettingsSection>
  );
}

const themes: Array<{ value: Theme; label: string; icon: typeof Sun }> = [
  { value: "auto", label: "端末に合わせる", icon: Monitor },
  { value: "light", label: "ライト", icon: Sun },
  { value: "dark", label: "ダーク", icon: Moon }
];

function NotifySettings() {
  const { setup, isOn, isBusy, change, retry } = useNotifySetup();
  const test = useMutation({
    mutationFn: testPush,
    onSuccess: () => notify("通知を送りました。出ないときは、端末の通知の設定を確かめてください"),
    onError: (error) => notify(toErrorMessage(error))
  });

  if (needsHomeScreen()) {
    return (
      <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-6">
        <li>Safariの共有ボタンを押し、「ホーム画面に追加」を選びます。</li>
        <li>ホーム画面にできたResenderを開き、この設定をもう一度表示します。</li>
      </ol>
    );
  }
  if (!isNotifySupported()) return <p className="text-sm text-muted">このブラウザは通知に対応していません。</p>;
  const isLimited = isOn && !isBusy && setup?.state === "open-only";
  return (
    <>
      <label className="flex cursor-pointer items-center gap-4 rounded-xl border border-line p-4 text-sm leading-6">
        <span className="flex-1">
          <span className="font-medium">新しいメールを通知する</span>
          <span className="block text-xs leading-5 text-muted">
            {isOn && isBusy
              ? "設定しています..."
              : isLimited
                ? "今は、Resenderのタブを開いている間だけ届きます。"
                : "Resenderを閉じていても届きます。送ったメールが届かなかったときも知らせます。"}
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={isOn}
          disabled={!setup || isBusy}
          onChange={(event) => change.mutate(event.target.checked)}
          className="switch"
        />
      </label>
      {change.error && <p className="alert mt-3 text-danger">{toErrorMessage(change.error)}</p>}
      {isLimited && setup.problem && (
        <div className="alert mt-3 leading-6">
          <p className="font-medium">閉じている間の通知を設定できませんでした</p>
          <p className="text-muted">{setup.problem}</p>
          <button onClick={() => void retry()} className="btn mt-3 h-9">
            もう一度試す
          </button>
        </div>
      )}
      {isOn && !isBusy && setup?.state === "push" && (
        <button disabled={test.isPending} onClick={() => test.mutate()} className="btn mt-3">
          通知を試す
        </button>
      )}
    </>
  );
}

export function DisplaySettings() {
  const [theme, setTheme] = useState(getTheme);
  const install = useInstall();
  return (
    <>
      <SettingsSection title="新着の通知" description="このブラウザだけに保存します。">
        <NotifySettings />
      </SettingsSection>
      {install && !isInstalled() && (
        <SettingsSection
          title="アプリとして使う"
          description="ホーム画面やDockに追加すると、ブラウザのタブを探さずに開けます。"
          action={
            <button onClick={install} className="btn">
              追加する
            </button>
          }
        />
      )}
      <SettingsSection title="画面の明るさ" description="このブラウザだけに保存します。">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {themes.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              aria-pressed={theme === value}
              onClick={() => {
                applyTheme(value);
                setTheme(value);
              }}
              className="flex flex-col items-center gap-2.5 rounded-xl border border-line px-2 py-5 text-xs hover:bg-hover aria-pressed:border-ink aria-pressed:bg-selected aria-pressed:font-semibold aria-pressed:text-ink sm:text-sm"
            >
              <Icon size={22} />
              {label}
            </button>
          ))}
        </div>
      </SettingsSection>
    </>
  );
}

export function AccountSettings() {
  const { user } = useAuth();
  const [isLeaving, setIsLeaving] = useState(false);
  return (
    <SettingsSection title="アカウント" description="Resenderへのログインに使う情報です。">
      <dl className="divide-y divide-line rounded-xl border border-line text-sm">
        <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 border-line px-4 py-3">
          <dt className="w-32 text-muted">メールアドレス</dt>
          <dd className="min-w-0 flex-1 basis-48 truncate">{user?.email}</dd>
        </div>
        <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 border-line px-4 py-3">
          <dt className="w-32 text-muted">パスワード</dt>
          <dd className="flex min-w-0 flex-1 items-center justify-end">
            <Link to="/reset-password" className="btn h-9">
              パスワードを変更
            </Link>
          </dd>
        </div>
      </dl>
      <button onClick={() => setIsLeaving(true)} className="btn mt-6">
        <LogOut size={16} />
        ログアウト
      </button>
      {isLeaving && <SignOutDialog onClose={() => setIsLeaving(false)} />}
    </SettingsSection>
  );
}
