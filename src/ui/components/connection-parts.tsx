import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Eye, EyeOff } from "lucide-react";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { saveKey } from "../../lib/connection";
import { notify } from "../../lib/notify";
import { FormField } from "./form-field";

function OutsideLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 font-medium text-ink underline underline-offset-4"
    >
      {children}
      <ExternalLink size={14} aria-hidden />
      <span className="sr-only">（新しいタブで開く）</span>
    </a>
  );
}

export const ResendLink = ({ path, children }: { path: string; children: ReactNode }) => (
  <OutsideLink href={`https://resend.com/${path}`}>{children}</OutsideLink>
);

export const NumberedStep = ({ number, title, children }: { number: number; title: string; children?: ReactNode }) => (
  <li className="flex gap-3 text-sm">
    <span
      aria-hidden
      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-selected text-xs font-bold"
    >
      {number}
    </span>
    <div className="min-w-0 flex-1">
      <p className="leading-6 font-medium wrap-anywhere">{title}</p>
      {children && <div className="mt-2">{children}</div>}
    </div>
  </li>
);

export function CopyValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 border-line py-1.5 pr-1.5 pl-4">
      <dt className="w-20 shrink-0 text-xs text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 font-mono text-xs break-all">{value}</dd>
      <dd>
        <button
          type="button"
          onClick={() =>
            void navigator.clipboard.writeText(value).then(
              () => notify(`${label}をコピーしました`),
              () => notify("コピーできませんでした。選択してコピーしてください。")
            )
          }
          aria-label={`${label}をコピー`}
          title="コピー"
          className="icon-btn"
        >
          <Copy size={16} />
        </button>
      </dd>
    </div>
  );
}

export function KeyForm({
  submitLabel = "次へ",
  onSaved,
  onCancel
}: {
  submitLabel?: string;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const [apiKey, setApiKey] = useState("");
  const [isShown, setIsShown] = useState(false);
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => saveKey(apiKey.trim()),
    onSuccess: (saved) => {
      queryClient.setQueryData(["resend-config", user?.id], saved);
      for (const key of ["connection", "domain-choices"]) queryClient.removeQueries({ queryKey: [key, user?.id] });
      onSaved();
    }
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
      className="space-y-5"
    >
      <ol className="space-y-6">
        <NumberedStep number={1} title="ResendでAPI Keysの画面を開く">
          <a href="https://resend.com/api-keys" target="_blank" rel="noreferrer" className="btn">
            Resendを開く
            <ExternalLink size={15} aria-hidden />
            <span className="sr-only">（新しいタブで開く）</span>
          </a>
        </NumberedStep>
        <NumberedStep number={2} title="「Create API Key」を押し、キーを作る">
          <p className="leading-6 text-muted">
            Permissionは「<strong className="text-ink">Full access</strong>
            」を選びます。「Sending access」では、メールを受け取れません。
          </p>
        </NumberedStep>
        <NumberedStep number={3} title="作ったキーを貼り付ける">
          <FormField
            label="APIキー"
            type={isShown ? "text" : "password"}
            required
            autoComplete="off"
            spellCheck={false}
            placeholder="re_..."
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            error={save.error ? toErrorMessage(save.error) : undefined}
            hint="使えることを確かめてから、暗号化して保存します。保存したあとは画面に表示しません。"
            action={
              <button
                type="button"
                onClick={() => setIsShown(!isShown)}
                aria-label={isShown ? "入力したキーを隠す" : "入力したキーを表示"}
                title={isShown ? "隠す" : "表示"}
                className="icon-btn"
              >
                {isShown ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            }
          />
        </NumberedStep>
      </ol>
      <div className="flex gap-2 pl-9">
        <button disabled={save.isPending} className="btn btn-primary px-6">
          {save.isPending ? "確認中..." : submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn">
            やめる
          </button>
        )}
      </div>
    </form>
  );
}
