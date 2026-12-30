/** Settings from environment variables, checked once at startup. */
import { resolve } from "node:path";
import { z } from "zod";

const environmentSchema = z.object({
  HOUSE_DIR: z.string().min(1).default("./examples/demo-house"),
  HOST: z.string().min(1).default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  ALLOWED_HOSTS: z.string().min(1).default("localhost,127.0.0.1"),
});

export interface Config {
  houseDir: string;
  host: string;
  port: number;
  allowedHosts: ReadonlySet<string>;
}

/** @throws ZodError if a variable has an invalid value */
export function readConfig(environment: NodeJS.ProcessEnv): Config {
  const values = environmentSchema.parse(environment);
  const hostNames = values.ALLOWED_HOSTS.split(",").map((name) => name.trim().toLowerCase());
  return {
    houseDir: resolve(values.HOUSE_DIR),
    host: values.HOST,
    port: values.PORT,
    allowedHosts: new Set(hostNames.filter((name) => name !== "")),
  };
}
