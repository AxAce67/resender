import { Fragment } from "react";

/** Line breaks are preferred at each "|" */
export const Phrases = ({ text }: { text: string }) =>
  text.includes("|")
    ? text.split("|").map((phrase) => (
        <Fragment key={phrase}>
          {phrase.startsWith(" ") && " "}
          <span className="inline-block">{phrase.trim()}</span>
        </Fragment>
      ))
    : text;
