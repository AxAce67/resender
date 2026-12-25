import { useId, useRef, useState, type ComponentProps } from "react";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useAuth } from "../../lib/auth-context";
import { isAddress, parseAddress, splitAddresses } from "../../lib/format";
import { listContacts } from "../../lib/mail";
import { t } from "../../lib/i18n";

type AddressInputProps = Omit<ComponentProps<"input">, "value" | "onChange"> & {
  /** Addresses separated by commas. What follows the last comma is still being typed */
  value: string;
  onChange: (value: string) => void;
};

export function AddressInput({ value, onChange, className, placeholder, ...input }: AddressInputProps) {
  const listId = useId();
  const { user } = useAuth();
  const field = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(0);
  const { data: contacts = [] } = useQuery({
    queryKey: ["contacts", user?.id],
    enabled: Boolean(user),
    queryFn: () => listContacts(user!.id),
    staleTime: 5 * 60_000
  });

  const parts = splitAddresses(value);
  const text = parts.at(-1)!.trimStart();
  const chosen = parts
    .slice(0, -1)
    .map((part) => part.trim())
    .filter(Boolean);
  const typed = text.trim().toLowerCase();
  const already = chosen.join(",").toLowerCase();
  const options =
    isOpen && typed
      ? contacts
          .filter(
            ({ name, address }) =>
              !already.includes(address) &&
              address !== typed &&
              (address.includes(typed) || name.toLowerCase().includes(typed))
          )
          .slice(0, 6)
      : [];
  const current = Math.min(active, options.length - 1);

  const update = (addresses: string[], typing = "") => onChange([...addresses, typing].join(", "));

  function choose(index: number) {
    const { name, address } = options[index];
    update([...chosen, name === address || /[",<>]/.test(name) ? address : `${name} <${address}>`]);
    setIsOpen(false);
  }

  function finish() {
    if (!isAddress(text)) return false;
    update([...chosen, text.trim()]);
    setIsOpen(false);
    return true;
  }

  function edit(index: number) {
    const others = chosen.filter((_, at) => at !== index);
    update(isAddress(text) ? [...others, text.trim()] : others, chosen[index]);
    field.current?.focus();
  }

  return (
    <div className={`relative flex min-w-0 flex-1 flex-wrap items-center gap-1.5 ${chosen.length ? "py-1.5" : ""}`}>
      {chosen.map((entry, index) => {
        const { name, address } = parseAddress(entry);
        return (
          <span
            key={`${entry}-${index}`}
            className={`flex h-8 max-w-full items-center rounded-full border text-sm ${
              isAddress(entry) ? "border-line bg-hover" : "border-danger text-danger"
            }`}
          >
            <button
              type="button"
              onClick={() => edit(index)}
              title={address}
              aria-label={t.addressInput.edit(entry)}
              className="h-full min-w-0 truncate rounded-l-full pl-3"
            >
              {name}
            </button>
            <button
              type="button"
              onClick={() => {
                update(
                  chosen.filter((_, at) => at !== index),
                  text
                );
                field.current?.focus();
              }}
              aria-label={t.addressInput.remove(entry)}
              className="flex h-full w-8 shrink-0 items-center justify-center rounded-r-full text-muted hover:text-ink"
            >
              <X size={14} />
            </button>
          </span>
        );
      })}
      <input
        {...input}
        ref={field}
        value={text}
        placeholder={chosen.length ? "" : placeholder}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={options.length > 0}
        aria-controls={listId}
        aria-activedescendant={options.length ? `${listId}-${current}` : undefined}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        className={`${chosen.length ? "h-8" : "h-12"} ${chosen.length && !text ? "min-w-4" : "min-w-32"} flex-1 ${className ?? ""}`}
        onChange={(event) => {
          onChange([...chosen, event.target.value.replaceAll(";", ",")].join(", "));
          setIsOpen(true);
          setActive(0);
        }}
        onBlur={() => {
          setIsOpen(false);
          finish();
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.metaKey || event.ctrlKey) return;
          if (event.key === "Backspace" && !text && chosen.length) update(chosen.slice(0, -1));
          else if (!options.length) {
            if (event.key !== "Enter" || !finish()) return;
          } else if (event.key === "ArrowDown") setActive((current + 1) % options.length);
          else if (event.key === "ArrowUp") setActive((current - 1 + options.length) % options.length);
          else if (event.key === "Enter" || (event.key === "Tab" && !event.shiftKey)) choose(current);
          else if (event.key === "Escape") setIsOpen(false);
          else return;
          event.preventDefault();
          event.stopPropagation();
        }}
      />
      {options.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t.addressInput.suggestions}
          className="absolute top-full left-0 z-20 w-full max-w-md overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-lg"
        >
          {options.map(({ name, address }, index) => (
            <li
              key={address}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === current}
              onMouseDown={(event) => {
                event.preventDefault();
                choose(index);
              }}
              onMouseEnter={() => setActive(index)}
              className="flex cursor-pointer items-baseline gap-2 px-3 py-2.5 text-sm aria-selected:bg-hover"
            >
              <span className="truncate">{name}</span>
              {name !== address && <span className="truncate text-xs text-muted">{address}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
