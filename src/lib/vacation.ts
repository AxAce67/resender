import { useQuery } from "@tanstack/react-query";
import { callApi } from "./appwrite";
import { useAuth } from "./auth-context";

export type Vacation = {
  isOn: boolean;
  subject: string;
  text: string;
  from: string | null;
  until: string | null;
  onlyKnown: boolean;
};

export function useVacation() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["vacation", user?.id],
    enabled: Boolean(user),
    // Empty until it is saved for the first time
    queryFn: () => callApi<Partial<Vacation>>("GET", "/vacation"),
    staleTime: 5 * 60_000
  });
}

export const saveVacation = (vacation: Vacation) => callApi<Vacation>("PUT", "/vacation", vacation);

export function isAway({ isOn, from, until }: Partial<Vacation>) {
  const now = Date.now();
  return Boolean(isOn) && (!from || Date.parse(from) <= now) && (!until || now < Date.parse(until));
}

const twoDigits = (value: number) => String(value).padStart(2, "0");

/** The value of a date input. The end is stored as the following midnight, so "isEnd" goes back a day */
export function toDay(value: string | null | undefined, isEnd = false) {
  if (!value) return "";
  const date = new Date(value);
  if (isEnd) date.setDate(date.getDate() - 1);
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}

export function fromDay(day: string, isEnd = false) {
  if (!day) return null;
  const date = new Date(`${day}T00:00`);
  if (isEnd) date.setDate(date.getDate() + 1);
  return date.toISOString();
}
