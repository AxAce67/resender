import { lang } from "../../lib/i18n";

type ScreenshotProps = {
  name: string;
  alt: string;
  width: number;
  height: number;
  className: string;
};

/** Images made from the sample app, one for each language and theme */
export function Screenshot({ name, alt, width, height, className }: ScreenshotProps) {
  return (
    <>
      {(["light", "dark"] as const).map((theme) => (
        <img
          key={theme}
          src={`/lp/${lang}/${name}-${theme}.webp`}
          alt={alt}
          width={width}
          height={height}
          loading="lazy"
          className={`${theme === "dark" ? "hidden dark:block" : "dark:hidden"} h-auto w-full ${className}`}
        />
      ))}
    </>
  );
}
