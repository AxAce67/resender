// Creates an account while public sign-up is closed.
// Usage: npm run appwrite:add-user -- you@example.com
// The account gets a random password that is never shown: set your own from "forgot password".
import { randomBytes } from "node:crypto";
import { Client, ID, Users } from "node-appwrite";

const email = process.argv[2];
if (!email?.includes("@")) {
  console.error("Usage: npm run appwrite:add-user -- you@example.com");
  process.exit(1);
}

const client = new Client()
  .setEndpoint(process.env.VITE_APPWRITE_ENDPOINT)
  .setProject(process.env.VITE_APPWRITE_PROJECT_ID)
  .setKey(process.env.APPWRITE_API_KEY);

try {
  await new Users(client).create({
    userId: ID.unique(),
    email,
    password: randomBytes(32).toString("base64url"),
  });
  console.log(`Account created. Set your password from "forgot password" at ${process.env.APP_URL || "the sign-in page"}.`);
} catch (error) {
  console.error(`Could not create the account: ${error.message}`);
  process.exit(1);
}
