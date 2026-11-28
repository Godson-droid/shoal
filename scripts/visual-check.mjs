/**
 * Local visual verification driver. Serves nothing itself: expects the
 * production build to be reachable at BASE_URL (vite preview). Walks the
 * real UI in Demo Mode: Ask, Evolution mid run, Result, Proof Run, and a
 * mobile pass, saving screenshots to scripts/shots/.
 */
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:4173/shoal/";
const EXEC = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`;
const OUT = new URL("./shots/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: EXEC,
  args: ["--no-sandbox", "--disable-gpu", "--force-device-scale-factor=1"],
});
const page = await browser.newPage();
page.on("console", (msg) => {
  if (msg.type() === "error" || msg.type() === "warning") {
    console.log(`[console.${msg.type()}]`, msg.text().slice(0, 300));
  }
});
page.on("pageerror", (err) => console.log("[pageerror]", String(err).slice(0, 300)));

await page.setViewport({ width: 1440, height: 900 });
await page.goto(BASE, { waitUntil: "networkidle2", timeout: 60000 });
await sleep(1500);
await page.screenshot({ path: `${OUT}01-ask-desktop.png` });
console.log("shot 01 ask desktop");

// Switch to Demo Mode and run the default question.
const buttons = await page.$$("button");
for (const b of buttons) {
  const t = await b.evaluate((el) => el.textContent?.trim());
  if (t === "Demo") {
    await b.click();
    break;
  }
}
await sleep(300);
await page.screenshot({ path: `${OUT}02-ask-demo.png` });
console.log("shot 02 demo selected");

await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  const run = btns.find((b) => b.textContent?.includes("Release the Shoal"));
  run?.scrollIntoView();
  run?.click();
});
await sleep(3500);
await page.screenshot({ path: `${OUT}03-evolution-early.png` });
console.log("shot 03 evolution early");
await sleep(5000);
await page.screenshot({ path: `${OUT}04-evolution-mid.png` });
console.log("shot 04 evolution mid");

// Wait for the Result view (auto navigation after completion).
await page.waitForFunction(
  () => document.body.textContent?.includes("The crowned answer"),
  { timeout: 120000 },
);
await sleep(1500);
await page.screenshot({ path: `${OUT}05-result.png`, fullPage: false });
console.log("shot 05 result");

// Open the ledger drawer.
await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  btns.find((b) => b.textContent?.includes("Read the full ledger"))?.click();
});
await sleep(900);
await page.screenshot({ path: `${OUT}06-ledger.png` });
console.log("shot 06 ledger");
await page.keyboard.press("Escape");
await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  btns.find((b) => b.textContent?.trim() === "Close")?.click();
});
await sleep(500);

// Proof Run view.
await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  btns.find((b) => b.textContent?.includes("Proof Run"))?.click();
});
await sleep(800);
await page.screenshot({ path: `${OUT}07-proof.png` });
console.log("shot 07 proof");

// Mobile pass: Ask view at a phone viewport.
await page.setViewport({ width: 390, height: 844 });
await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  btns.find((b) => b.textContent?.trim() === "Ask")?.click();
});
await sleep(1000);
await page.screenshot({ path: `${OUT}08-ask-mobile.png` });
console.log("shot 08 ask mobile");

await browser.close();
console.log("done");
