import { t } from "./i18n";
import { notify } from "./notify";

export const copyText = (text: string) =>
  navigator.clipboard.writeText(text).then(
    () => notify(t.twoStep.copied),
    () => notify(t.twoStep.copyFailed)
  );
