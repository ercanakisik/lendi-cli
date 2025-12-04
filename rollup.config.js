import run from "@rollup/plugin-run";
import terser from "@rollup/plugin-terser";
import typescript from "@rollup/plugin-typescript";
import builtins from "builtin-modules";
import { readFileSync } from "fs";
import shebang from "rollup-plugin-add-shebang";

const config = JSON.parse(readFileSync("package.json"));
const deps = [...builtins, ...Object.keys(config.dependencies)];
const debug = process.env.ROLLUP_WATCH === "true";

process.env.NODE_ENV = debug ? "development" : "production";

export default [
  {
    input: "src/main.ts",
    output: {
      dir: "dist",
      sourcemap: debug,
    },
    external: (id) =>
      deps.find((dep) => id === dep || id.startsWith(`${dep}/`)),
    plugins: [
      typescript(),
      debug ? run() : [shebang({ include: "dist/main.js" }), terser()],
    ],
  },
];
