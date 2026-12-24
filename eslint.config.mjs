import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  {
    ignores: [".next/**", "node_modules/**", "public/sw.js", "next-env.d.ts"]
  },
  ...nextCoreWebVitals,
  ...nextTypescript
];

export default config;
