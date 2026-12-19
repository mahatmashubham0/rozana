import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { parseEnv } from "node:util";

// Local Compose only. Keep the migrator URL out of the API environment.
const envFile = "backend/.env";
const env = parseEnv(readFileSync(".env", "utf8"));
const url = new URL(env.DATABASE_URL);
if (
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.port !== String(env.POSTGRES_PORT || 5432) ||
  url.pathname !== "/" + env.POSTGRES_DB
)
  throw Error(
    "Use the local Compose database URL with matching port and database.",
  );
const exists = existsSync(envFile);
url.username = "razona_runtime";
url.password = randomBytes(32).toString("hex");
if (exists) {
  const current = new URL(
    parseEnv(readFileSync(envFile, "utf8")).APP_DATABASE_URL,
  );
  url.password = current.password;
  if (current.href !== url.href || !/^[a-f0-9]{64}$/.test(url.password))
    throw Error(
      "Existing API env differs from local Compose. Review it manually.",
    );
}
const init = exists
  ? ""
  : `CREATE ROLE razona_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD '${url.password}';`;
const result = spawnSync(
  "docker",
  [
    "compose",
    "exec",
    "-T",
    "db",
    "sh",
    "-c",
    'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
  ],
  {
    input: [
      "BEGIN;",
      init,
      readFileSync("prisma/runtime.sql", "utf8"),
      "COMMIT;",
    ].join("\n"),
  },
);
if (result.status !== 0)
  throw Error(
    "Runtime setup failed. Confirm database migrations and local role ownership. Existing roles are never replaced.",
  );
if (!exists)
  writeFileSync(
    envFile,
    readFileSync("backend/.env.example", "utf8").replace(
      "LOCAL_RUNTIME_URL",
      url.href,
    ),
    { flag: "wx", mode: 0o600 },
  );
console.log("Local API role and grants ready.");
