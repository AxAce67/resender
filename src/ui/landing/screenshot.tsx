import { lang } from "../../lib/i18n";

type ScreenshotProps = { name: string; alt: string; width: number; height: number; className: string };

/** Images made from the sample app, one for each language */
export const Screenshot = ({ name, alt, width, height, className }: ScreenshotProps) => (
  <img
    src={`/lp/${lang}/${name}.webp`}
    alt={alt}
    width={width}
    height={height}
    loading="lazy"
    className={`h-auto w-full ${className}`}
  />
);
