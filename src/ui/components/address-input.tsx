import { useId, useState, type ComponentProps } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../lib/auth-context";
import { splitAddresses } from "../../lib/format";
import { listContacts } from "../../lib/mail";
import { t } from "../../lib/i18n";

type AddressInputProps = Omit<ComponentProps<"input">, "value" | "onChange"> & {
  value: string;
  onChange: (value: string) => void;
};

export function AddressInput({ value, onChange, ...input }: AddressInputProps) {
  const listId = useId();
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(0);
  const { data: contacts = [] } = useQuery({
    queryKey: ["contacts", user?.id],
    enabled: Boolean(user),
    queryFn: () => listContacts(user!.id),
    staleTime: 5 * 60_000
  });

  const parts = splitAddresses(value);
  const typed = parts.at(-1)!.trim().toLowerCase();
  const already = parts.slice(0, -1).join(",").toLowerCase();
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

  function choose(index: number) {
    const { name, address } = options[index];
    const entry = name === address || /[",<>]/.test(name) ? address : `${name} <${address}>`;
    onChange([...parts.slice(0, -1).map((part) => part.trim()), entry, ""].join(", "));
    setIsOpen(false);
  }

  return (
    <div className="relative min-w-0 flex-1">
      <input
        {...input}
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={options.length > 0}
        aria-controls={listId}
        aria-activedescendant={options.length ? `${listId}-${current}` : undefined}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        onChange={(event) => {
          onChange(event.target.value);
          setIsOpen(true);
          setActive(0);
        }}
        onBlur={() => setIsOpen(false)}
        onKeyDown={(event) => {
          if (!options.length || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey) return;
          if (event.key === "ArrowDown") setActive((current + 1) % options.length);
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
