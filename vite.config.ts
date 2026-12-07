import { defineConfig } from "vite";
export default defineConfig({ base: "./", build: { outDir: "dist", target: "es2022" }, server: { headers: { "Access-Control-Allow-Origin": "*" } } });
