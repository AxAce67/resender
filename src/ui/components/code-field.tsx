import { useState } from "react";
import { t } from "../../lib/i18n";
import { FormField } from "./form-field";

/** One field for either kind of code. The parent form reads "code" and "isRecovery" */
export function CodeField({ allowsRecovery = true }: { allowsRecovery?: boolean }) {
  const [isRecovery, setIsRecovery] = useState(false);
  return (
    <div>
      <FormField
        key={String(isRecovery)}
        name="code"
        label={isRecovery ? t.twoStep.recoveryCode : t.twoStep.code}
        hint={isRecovery ? t.twoStep.recoveryHint : t.twoStep.codeHint}
        required
        autoFocus
        autoComplete={isRecovery ? "off" : "one-time-code"}
        inputMode={isRecovery ? "text" : "numeric"}
        pattern={isRecovery ? undefined : "\\s*[0-9]{3}\\s?[0-9]{3}\\s*"}
        title={isRecovery ? undefined : t.twoStep.codeHint}
        autoCapitalize="none"
        spellCheck={false}
        maxLength={20}
      />
      <input type="hidden" name="isRecovery" value={isRecovery ? "1" : ""} />
      {allowsRecovery && (
        <button
          type="button"
          onClick={() => setIsRecovery(!isRecovery)}
          className="mt-2 text-xs text-muted underline underline-offset-4 hover:text-ink"
        >
          {isRecovery ? t.twoStep.useApp : t.twoStep.useRecovery}
        </button>
      )}
    </div>
  );
}
