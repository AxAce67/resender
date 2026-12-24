import { useEffect, useRef, useState, type FormEvent } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useMailboxes } from "../../lib/mailboxes";
import { describeFilters, hasSearch, readSearch, searchPath } from "../../lib/search";
import { FormField } from "./form-field";
import { t } from "../../lib/i18n";

const periods = [
  { label: t.searchForm.week, days: 7 },
  { label: t.searchForm.month, days: 30 },
  { label: t.searchForm.year, days: 365 }
];

function daysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function SearchForm() {
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const filters = readSearch(pathname === "/search" ? searchParams : new URLSearchParams());
  return <SearchFields key={searchPath(filters)} filters={filters} />;
}

function SearchFields({ filters }: { filters: ReturnType<typeof readSearch> }) {
  const navigate = useNavigate();
  const form = useRef<HTMLFormElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const { mailboxes, hasMany } = useMailboxes();
  const activeCount = describeFilters(filters, mailboxes).length;

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!form.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const get = (key: string) => String(data.get(key) ?? "").trim();
    let [after, before] = [get("after"), get("before")];
    if (after && before && after > before) [after, before] = [before, after];
    const next = {
      text: get("q"),
      from: get("from"),
      to: get("to"),
      after,
      before,
      hasFile: data.has("file"),
      isUnread: data.has("unread"),
      mailboxId: get("box")
    };
    setIsOpen(false);
    if (hasSearch(next)) navigate(searchPath(next));
  }

  function setPeriod(after: string) {
    const fields = form.current!.elements;
    (fields.namedItem("after") as HTMLInputElement).value = after;
    (fields.namedItem("before") as HTMLInputElement).value = "";
  }

  return (
    <form
      ref={form}
      role="search"
      onSubmit={onSubmit}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !isOpen) return;
        event.stopPropagation();
        setIsOpen(false);
        toggle.current?.focus();
      }}
      className="relative w-full max-w-2xl"
    >
      <Search size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
      <input
        name="q"
        type="search"
        data-mail-search
        maxLength={200}
        defaultValue={filters.text}
        placeholder={t.searchForm.searchMail}
        aria-label={t.searchForm.searchMail}
        className="field pr-12 pl-10"
      />
      <button
        ref={toggle}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-controls="search-filters"
        aria-label={activeCount ? t.searchForm.filterCount(activeCount) : t.searchForm.filter}
        title={t.searchForm.filter}
        className={`icon-btn absolute top-0.5 right-1 ${activeCount || isOpen ? "text-ink" : ""}`}
      >
        <SlidersHorizontal size={17} />
      </button>
      <div
        id="search-filters"
        hidden={!isOpen}
        className="absolute top-full right-0 left-0 z-30 mt-1.5 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-xl max-lg:-left-11"
      >
        <div className="space-y-5">
          <FormField
            name="from"
            label={t.common.from}
            maxLength={200}
            autoCapitalize="none"
            autoComplete="off"
            defaultValue={filters.from}
            placeholder={t.searchForm.partHint}
          />
          <FormField
            name="to"
            label={t.common.to}
            maxLength={200}
            autoCapitalize="none"
            autoComplete="off"
            defaultValue={filters.to}
            placeholder={t.searchForm.partHint}
          />
          {hasMany && (
            <div>
              <label htmlFor="search-box" className="mb-1.5 block text-sm font-medium">
                {t.common.mailbox}
              </label>
              <select id="search-box" name="box" defaultValue={filters.mailboxId} className="field">
                <option value="">{t.common.all}</option>
                {mailboxes.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">{t.searchForm.period}</legend>
            <div className="grid gap-2 sm:grid-cols-2 sm:gap-4">
              <div className="flex items-center gap-2 text-sm">
                <input
                  name="after"
                  type="date"
                  aria-label={t.searchForm.after}
                  defaultValue={filters.after}
                  className="field min-w-0 flex-1"
                />
                {t.searchForm.afterSuffix}
              </div>
              <div className="flex items-center gap-2 text-sm">
                <input
                  name="before"
                  type="date"
                  aria-label={t.searchForm.before}
                  defaultValue={filters.before}
                  className="field min-w-0 flex-1"
                />
                {t.searchForm.beforeSuffix}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {periods.map(({ label, days }) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setPeriod(daysAgo(days))}
                  className="btn h-8 px-3 text-xs"
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <label className="flex min-h-8 items-center gap-2.5">
              <input type="checkbox" name="file" defaultChecked={filters.hasFile} className="size-4" />
              {t.searchForm.hasFile}
            </label>
            <label className="flex min-h-8 items-center gap-2.5">
              <input type="checkbox" name="unread" defaultChecked={filters.isUnread} className="size-4" />
              {t.common.unreadOnly}
            </label>
          </div>
        </div>
        <div className="mt-5 flex justify-end border-t border-line pt-4">
          <button className="btn btn-primary px-6">{t.common.search}</button>
        </div>
      </div>
    </form>
  );
}
