import { Link } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { useTemplates, type Template } from "../../lib/templates";
import { Dialog } from "./dialog";
import { t } from "../../lib/i18n";

export function TemplateDialog({ onPick, onClose }: { onPick: (template: Template) => void; onClose: () => void }) {
  const { data, isLoading, error } = useTemplates();
  return (
    <Dialog title={t.common.insertTemplate} onClose={onClose}>
      {isLoading && <p className="mt-4 text-sm text-muted">{t.common.loading}</p>}
      {error && (
        <p className="alert mt-4 text-danger">
          {t.common.listFailed} {toErrorMessage(error)}
        </p>
      )}
      {data?.length === 0 && <p className="mt-4 text-sm leading-6 text-muted">{t.templateDialog.empty}</p>}
      <ul className="-mx-2 mt-3 max-h-80 overflow-y-auto">
        {data?.map((template) => (
          <li key={template.$id}>
            <button
              type="button"
              onClick={() => onPick(template)}
              className="w-full rounded-lg px-3 py-2.5 text-left text-sm hover:bg-hover focus-visible:-outline-offset-2"
            >
              <span className="block truncate font-medium">{template.name}</span>
              <span className="block truncate text-xs leading-5 text-muted">{template.body}</span>
            </button>
          </li>
        ))}
      </ul>
      <Link
        to="/settings/templates"
        className="mt-3 inline-block text-sm font-medium text-ink underline underline-offset-4"
      >
        {data?.length ? t.templateDialog.edit : t.templateDialog.create}
      </Link>
    </Dialog>
  );
}
