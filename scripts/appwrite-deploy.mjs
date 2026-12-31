// Deploys functions/ to Appwrite Functions. Run npm run appwrite:schema first.
// Usage: npm run appwrite:deploy
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AppwriteException, Client, Functions, ID, Proxy, Query } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import { generateVAPIDKeys } from "web-push";

if (!process.env.APP_URL) throw new Error("Set APP_URL in .env.local");
const { VITE_APPWRITE_ENDPOINT, VITE_APPWRITE_PROJECT_ID, APPWRITE_API_KEY } = process.env;
const host = new URL(VITE_APPWRITE_ENDPOINT).hostname;
const appUrl = new URL(process.env.APP_URL).origin;
const inboundDomain = process.env.APPWRITE_INBOUND_DOMAIN || `resender-inbound.functions.${host}`;

let encryptionKey = process.env.RESEND_CONFIG_ENC_KEY;
if (!encryptionKey) {
  encryptionKey = randomBytes(32).toString("base64");
  appendFileSync(
    ".env.local",
    `\n# Encrypts the stored Resend API keys. Keep a copy somewhere safe: if it is lost, everyone must register their key again\nRESEND_CONFIG_ENC_KEY=${encryptionKey}\n`
  );
  console.log("Generated an encryption key and saved it to .env.local");
}

// Identifies this server to browser push services. Changing it makes everyone set up notifications again
let { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  ({ publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY } = generateVAPIDKeys());
  appendFileSync(
    ".env.local",
    `\n# Keys for sending push notifications. If they are lost, everyone must set up notifications again\nVAPID_PUBLIC_KEY=${VAPID_PUBLIC_KEY}\nVAPID_PRIVATE_KEY=${VAPID_PRIVATE_KEY}\n`
  );
  console.log("Generated notification keys and saved them to .env.local");
}

const client = new Client()
  .setEndpoint(VITE_APPWRITE_ENDPOINT)
  .setProject(VITE_APPWRITE_PROJECT_ID)
  .setKey(APPWRITE_API_KEY);
const functions = new Functions(client);
const proxy = new Proxy(client);

const common = { runtime: "node-22", timeout: 30, commands: "npm ci --omit=dev --ignore-scripts", logging: true };
const targets = [
  {
    functionId: "mail-api",
    name: "Mail API",
    entrypoint: "src/api.js",
    execute: ["users"],
    scopes: ["rows.read", "rows.write", "files.read", "files.write", "users.read", "users.write"]
  },
  {
    functionId: "signup",
    name: "Sign up",
    entrypoint: "src/signup.js",
    execute: ["any"],
    scopes: ["users.read", "users.write"],
    variables: {
      WEBHOOK_URL: `${appUrl}/webhooks/resend`,
      SIGNUP_OPEN: String(process.env.VITE_SIGNUP_OPEN === "true"),
      MAX_USERS: process.env.MAX_USERS || "100",
      TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY ?? ""
    }
  },
  {
    functionId: "resend-inbound",
    name: "Resend inbound webhook",
    entrypoint: "src/inbound.js",
    execute: ["any"],
    scopes: ["rows.read", "rows.write", "files.read", "files.write"]
  },
  {
    functionId: "wake-snoozed",
    name: "Wake snoozed mail",
    entrypoint: "src/wake.js",
    execute: [],
    schedule: "*/5 * * * *",
    scopes: ["rows.read", "rows.write"]
  },
  {
    functionId: "clean-files",
    name: "Clean up unused files and accounts",
    entrypoint: "src/clean.js",
    execute: [],
    schedule: "30 18 * * *",
    timeout: 300,
    scopes: ["rows.read", "rows.write", "files.read", "files.write", "users.read", "users.write"]
  }
];
const shared = {
  RESEND_CONFIG_ENC_KEY: encryptionKey,
  WEBHOOK_URL: `${appUrl}/webhooks/resend`,
  VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY,
  STORAGE_LIMIT_MB: process.env.STORAGE_LIMIT_MB || "500"
};
const secrets = ["RESEND_CONFIG_ENC_KEY", "VAPID_PRIVATE_KEY", "TURNSTILE_SECRET_KEY"];

const notFound = (error) => {
  if (error instanceof AppwriteException && error.code === 404) return null;
  throw error;
};

const workDir = mkdtempSync(join(tmpdir(), "resender-"));
const archive = join(workDir, "code.tar.gz");
try {
  execFileSync("tar", ["-czf", archive, "-C", "functions", "package.json", "package-lock.json", "src"], {
    env: { ...process.env, COPYFILE_DISABLE: "1" }
  });

  await Promise.all(
    targets.map(async ({ variables = shared, ...target }) => {
      const { functionId } = target;
      const exists = await functions.get({ functionId }).catch(notFound);
      await (exists ? functions.update({ ...common, ...target }) : functions.create({ ...common, ...target }));

      const current = (await functions.listVariables({ functionId })).variables;
      for (const [key, value] of Object.entries(variables)) {
        const found = current.find((variable) => variable.key === key);
        if (found) await functions.updateVariable({ functionId, variableId: found.$id, key, value });
        else if (value) {
          await functions.createVariable({
            functionId,
            variableId: ID.unique(),
            key,
            value,
            secret: secrets.includes(key)
          });
        }
      }

      const { $id: deploymentId } = await functions.createDeployment({
        functionId,
        code: InputFile.fromPath(archive, "code.tar.gz"),
        activate: true,
        entrypoint: target.entrypoint,
        commands: common.commands
      });
      const deadline = Date.now() + 240_000;
      for (;;) {
        const deployment = await functions.getDeployment({ functionId, deploymentId });
        if (deployment.status === "ready") break;
        if (["failed", "canceled"].includes(deployment.status)) {
          throw new Error(`${functionId}: build failed\n${deployment.buildLogs}`);
        }
        if (Date.now() > deadline) throw new Error(`${functionId}: build did not finish within 4 minutes`);
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      console.log(`Deployed: ${functionId}`);
    })
  );
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

const { rules } = await proxy.listRules({ queries: [Query.equal("domain", inboundDomain)] });
if (!rules.length) {
  await proxy.createFunctionRule({ domain: inboundDomain, functionId: "resend-inbound" });
  console.log(`Added domain: ${inboundDomain}`);
}
