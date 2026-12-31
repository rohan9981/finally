import { execFileSync } from "node:child_process";
import { join } from "node:path";

export function compose(...args: string[]) {
  const file = join(__dirname, "docker-compose.test.yml");
  execFileSync("docker", ["compose", "--file", file, ...args], { stdio: "pipe" });
}

/** Replace the app container, which also gives it an empty database. */
export function freshApp() {
  compose("up", "--detach", "--wait", "--force-recreate");
}

/** Playwright global setup: build the image, and remove the container when done. */
export default function setup() {
  compose("build");
  return () => compose("down", "--volumes");
}
