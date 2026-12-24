import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { browserLang, isLang, type Lang } from "./lang";

export function usePageLang(): Lang {
  const [searchParams] = useSearchParams();
  const asked = searchParams.get("lang");
  const lang = isLang(asked) ? asked : browserLang;
  useEffect(() => {
    document.documentElement.lang = lang;
    return () => {
      document.documentElement.lang = "ja";
    };
  }, [lang]);
  return lang;
}
