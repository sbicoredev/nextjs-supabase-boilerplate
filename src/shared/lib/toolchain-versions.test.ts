import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const pkg = JSON.parse(read("package.json")) as {
  packageManager: string;
  engines: { node: string; pnpm: string };
};
const dockerfile = read("Dockerfile");
const ci = read(".github/workflows/ci.yaml");

const DOCKER_NODE = /ARG NODE_VERSION=(\d+\.\d+\.\d+)/u;
const DOCKER_PNPM = /ARG PNPM_VERSION=(\S+)/u;
const CI_NODE = /NODE_VERSION: "(\S+)"/u;
const CI_PNPM = /PNPM_VERSION: "(\S+)"/u;
const PNPM_PIN = /^pnpm@(\S+)$/u;
const RANGE_PART = /^(\^|>=)(\d+)\.(\d+)\.(\d+)$/u;

const grab = (text: string, pattern: RegExp) => pattern.exec(text)?.[1] ?? "";
const parts = (version: string) => version.split(".").map(Number);
const atLeast = (a: number[], b: number[]) => {
  for (let index = 0; index < 3; index += 1) {
    const [x, y] = [a[index] ?? 0, b[index] ?? 0];
    if (x !== y) {
      return x > y;
    }
  }
  return true;
};

/** Just enough semver for the `^x.y.z || >=x.y.z` ranges used in `engines`. */
function satisfies(version: string, range: string) {
  const v = parts(version);
  return range.split("||").some((alternative) => {
    const match = RANGE_PART.exec(alternative.trim());
    if (!match) {
      return false;
    }
    const [, operator, major, minor, patch] = match;
    const floor = [Number(major), Number(minor), Number(patch)];
    const aboveFloor = atLeast(v, floor);
    return operator === ">=" ? aboveFloor : aboveFloor && v[0] === floor[0];
  });
}

describe("pinned toolchain versions", () => {
  it("pins the same pnpm in package.json, the Dockerfile and CI", () => {
    const pinned = grab(pkg.packageManager, PNPM_PIN);
    expect(pinned).not.toBe("");
    expect(grab(dockerfile, DOCKER_PNPM)).toBe(pinned);
    expect(grab(ci, CI_PNPM)).toBe(pinned);
  });

  it("meets the pnpm minimum in engines", () => {
    const minimum = pkg.engines.pnpm.replace(">=", "");
    expect(
      atLeast(parts(grab(pkg.packageManager, PNPM_PIN)), parts(minimum))
    ).toBe(true);
  });

  it("uses the same Node in the Dockerfile and CI, inside the engines range", () => {
    const node = grab(ci, CI_NODE);
    expect(grab(dockerfile, DOCKER_NODE)).toBe(node);
    expect(satisfies(node, pkg.engines.node)).toBe(true);
  });
});
