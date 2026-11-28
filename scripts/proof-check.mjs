/** Drive the Proof Run harness to completion in Demo Mode and screenshot it. */
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:4173/shoal/";
const EXEC = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`;
const OUT = new URL("./shots/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: EXEC,
  args: ["--no-sandbox", "--disable-gpu"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto(BASE, { waitUntil: "networkidle2", timeout: 60000 });
await sleep(1000);
await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  btns.find((b) => b.textContent?.trim() === "Demo")?.click();
  btns.find((b) => b.textContent?.includes("Proof Run"))?.click();
});
await sleep(600);
await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  btns.find((b) => b.textContent?.includes("Run all twelve"))?.click();
});
console.log("proof run started");
await page.waitForFunction(
  () => document.body.textContent?.includes("12 of 12 complete"),
  { timeout: 300000 },
);
await sleep(1200);
await page.screenshot({ path: `${OUT}09-proof-done.png` });
console.log("proof run complete, screenshot saved");
await browser.close();
