/** Where mail is stored. Another name gives a separate place for tests, without touching real mail */
export const databaseId = import.meta.env.VITE_MAIL_DATABASE || "mail";
export const bucketId = databaseId === "mail" ? "attachments" : `${databaseId}_files`;
