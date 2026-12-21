// Run with bun run test:browser.
import { chromium, devices } from "playwright-core";
import assert from "node:assert/strict";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const origin = "http://127.0.0.1:3100";
const browser = await chromium.launch({ channel: "chrome", headless: true });
async function capture(page, name) {
  if (process.env.RADIO_SCREENSHOTS) {
    await page.screenshot({path: join(process.env.RADIO_SCREENSHOTS, `${name}.png`), fullPage: true, caret: "initial"});
  }
}
try {
  const phone = await browser.newPage({ viewport: { width: 375, height: 812 } });
  const studio = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  const policyErrors = [];
  for (const p of [phone, studio]) {
    p.setDefaultTimeout(15000);
    p.on("console", message => {
      if (message.type() === "error" && /Content Security Policy/i.test(message.text())) policyErrors.push(message.text());
    });
  }
  const [a,b] = await Promise.all([phone.goto(origin), studio.goto(origin + "/studio")]);
  assert.equal(a.status(), 200);
  for (const response of [a,b]) {
    const policy = response.headers()["content-security-policy"] ?? "";
    assert.match(policy, /script-src [^;]*'sha256-/);
    assert.doesNotMatch(policy, /script-src [^;]*'unsafe-(?:inline|eval)'/);
    assert.match(policy, /frame-ancestors 'none'/);
    assert.match(response.headers()["permissions-policy"] ?? "", /microphone=\(\)/);
  }
  await phone.getByRole("heading", { name: "Vianoce na gympli" }).waitFor();
  await phone.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await phone.locator(".hero").evaluate(el => el.getAnimations({subtree:true}).length), 0);
  assert.equal((await phone.request.get(origin + "/studio/api")).status(), 401);
  await studio.getByLabel("Heslo").fill("zle-heslo");
  await studio.getByRole("button", { name: "Prihlásiť sa" }).click();
  await studio.getByText("Nesprávne heslo.").waitFor();
  await studio.getByLabel("Heslo").fill("radio-local");
  await studio.getByRole("button", { name: "Prihlásiť sa" }).click();
  await studio.getByText("Príjem otvorený").waitFor();
  await studio.setViewportSize({width:375, height:812});
  await studio.getByRole("button", {name:"QR kód"}).click();
  const dialog = studio.getByRole("dialog");
  await dialog.waitFor();
  await capture(studio, "studio-qr-375");
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  const scanner = await browser.newPage();
  await scanner.addScriptTag({path:fileURLToPath(import.meta.resolve("jsqr"))});
  for (const [format, mime] of [["SVG", "image/svg+xml"], ["JPG", "image/jpeg"]]) {
    const button = dialog.getByRole("button", {name:`Stiahnuť ${format}`});
    assert.ok(await button.isVisible(), `missing ${format} download`);
    const [download] = await Promise.all([studio.waitForEvent("download"), button.click()]);
    assert.ok(download.suggestedFilename().endsWith(`.${format.toLowerCase()}`));
    const file = await readFile(await download.path());
    if (format === "JPG") assert.equal(file.readUInt16BE(), 0xffd8);
    else assert.match(file.toString(), /<svg\b/);
    const url = await scanner.evaluate(async source => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 512;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0, 512, 512);
      return window.jsQR(ctx.getImageData(0, 0, 512, 512).data, 512, 512)?.data;
    }, `data:${mime};base64,${file.toString("base64")}`);
    assert.equal(url, `${origin}/`, `${format} must scan to the student page`);
  }
  await scanner.close();
  await studio.keyboard.press("Escape");
  await studio.setViewportSize({width:1360, height:900});
  await capture(phone, "radio-intro-375");
  await phone.route("**/api/search?*", r => r.abort(), { times: 1 });
  await phone.getByRole("searchbox").fill("Test rádia");
  await phone.getByText(/Vyhľadávanie je nedostupné/).waitFor();
  let release;
  const stall = new Promise(resolve => { release = resolve; });
  await phone.route("**/api/search?*", async r => { await stall; await r.abort(); });
  const requested = phone.waitForRequest("**/api/search?*");
  await phone.getByRole("searchbox").fill("Test rádia 2");
  await requested;
  await phone.getByText("Zadať ručne").click();
  await phone.getByLabel("Interpret").waitFor({timeout:1000});
  release();
  await phone.getByLabel("Interpret").fill("Gympel");
  await phone.getByText("Pridať venovanie").click();
  await phone.getByLabel("Pre koho").fill("4. B");
  await phone.getByLabel("Odkaz do éteru").fill("Zdravíme školu!");
  // The write arrives, but the student's connection drops before receiving the receipt.
  await phone.route("**/api/requests", async route => {
    if (route.request().method() !== "POST") return route.continue();
    const saved = await route.fetch();
    assert.equal(saved.status(), 200);
    await route.abort();
    await phone.unroute("**/api/requests");
  });
  await phone.getByRole("button", { name: "Poslať do rádia" }).click();
  await phone.getByRole("alert").filter({hasText:"Spojenie zlyhalo"}).waitFor();
  await studio.getByRole("button", { name: "Pozastaviť", exact:true }).click();
  await studio.getByText("Príjem pozastavený").waitFor();
  await phone.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await phone.getByText(/Príjem žiadostí je pozastavený/).waitFor();
  await phone.getByRole("button", { name: "Overiť odoslanie" }).click();
  await phone.getByText("Žiadosť je v štúdiu").waitFor();
  assert.equal((await (await studio.request.get(origin + "/studio/api")).json()).items.length, 1);
  await studio.getByRole("button", { name: "Otvoriť", exact:true }).click();
  await studio.getByText("Zdravíme školu!").first().waitFor();
  const spotify = studio.getByRole("link", {name: "Prehrať cez Spotify"});
  assert.ok(await spotify.isVisible(), "studio should offer Spotify for manual requests");
  assert.equal(decodeURIComponent(await spotify.getAttribute("href")), "https://open.spotify.com/search/Gympel Test rádia 2");
  await studio.getByRole("button", { name: "Schváliť", exact: true }).first().click();
  await studio.getByRole("button", { name: "Označiť ako hrajúcu" }).first().click();
  await phone.locator(".receipt").getByText("Práve hrá", { exact: true }).waitFor();
  await phone.getByRole("heading", { name: "Vo vysielaní" }).waitFor({timeout:35000});
  const start = await phone.locator(".receipt .stamp").innerText();
  assert.match(start, /^od \d{2}:\d{2}$/);
  assert.equal(await phone.locator(".nowPlaying .stamp").innerText(), `Práve hrá ${start}`);
  assert.equal(await studio.locator(".entry.playing .stamp").innerText(), start);
  await capture(phone, "radio-live-375");
  await studio.reload();
  await studio.getByText("Označiť ako odohrané").click();
  await phone.getByText("Odohrané", { exact: true }).waitFor();
  const finished = await phone.locator(".receipt .stamp").innerText();
  assert.match(finished, /^dnes o \d{2}:\d{2}$/);
  const recent = phone.locator(".recent li").filter({hasText: "Test rádia 2"});
  await recent.waitFor({timeout:35000});
  assert.equal(await phone.locator(".nowPlaying").count(), 0);
  assert.equal(await recent.locator(".stamp").innerText(), finished);
  await phone.getByRole("heading", { name: "Naposledy odohrané" }).waitFor();
  const publicText = await phone.locator(".onair").innerText();
  assert.ok(!publicText.includes("Zdravíme školu!") && !publicText.includes("4. B"), "dedications stay private");
  assert.equal(await phone.getByText("Invalid Date").count(), 0);
  const clear = phone.getByRole("button", {name:"Vymazať históriu z prehliadača"});
  phone.once("dialog", dialog => dialog.dismiss());
  await clear.click();
  await phone.locator(".receipt").waitFor();
  phone.once("dialog", dialog => dialog.accept());
  await clear.click();
  await phone.locator(".receipt").waitFor({state:"detached"});
  await phone.reload();
  await phone.getByRole("button",{name:"Moje žiadosti"}).click();
  await phone.getByText(/Tu nájdeš stav/).waitFor();
  await studio.getByRole("button", { name: /História/ }).click();
  await studio.getByText("Test rádia 2").waitFor();
  assert.equal(await studio.locator(".entry.played .stamp").innerText(), finished);
  await capture(phone, "radio-played-375");
  await capture(studio, "radio-studio-history");
  const listenerContext = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const listener = await listenerContext.newPage();
  await listener.goto(origin);
  await listener.locator(".recent").getByText("Test rádia 2").waitFor();
  assert.equal(await listener.locator(".recent .stamp").innerText(), finished);
  assert.doesNotMatch(await listener.locator("body").innerText(), /Zdravíme školu!|4\. B/);
  await capture(listener, "radio-played-1366");
  async function sendLink(url, title) {
    await listener.getByRole("searchbox").fill(url);
    await listener.getByText("Zadať ručne").click();
    await listener.getByLabel("Názov pesničky").fill(title);
    await listener.getByRole("button", {name: "Poslať do rádia"}).click();
    await listener.getByText("Žiadosť je v štúdiu").waitFor();
  }
  const trackUrl = "https://open.spotify.com/track/2FRnf9qhLbvw8fu4IBXx78";
  await sendLink(`${trackUrl}?si=share`, "Last Christmas");
  await studio.getByRole("button", {name: /Na schválenie/}).click();
  await studio.getByText("Last Christmas").waitFor();
  assert.equal(await spotify.getAttribute("href"), trackUrl, "use the exact Spotify track when available");
  await listener.getByRole("button", {name:"Vybrať ďalšiu pesničku"}).click();
  const secondTab = await listener.context().newPage();
  await secondTab.goto(origin);
  await secondTab.getByRole("button",{name:"Moje žiadosti"}).click();
  await secondTab.locator(".receipt").waitFor();
  await listener.route("**/api/requests", async route => {
    if (route.request().method() !== "POST") return route.continue();
    const saved = await route.fetch();
    secondTab.once("dialog", dialog => dialog.accept());
    await secondTab.getByRole("button", {name:"Vymazať históriu z prehliadača"}).click();
    await secondTab.locator(".receipt").waitFor({state:"detached"});
    await route.fulfill({response:saved});
  });
  await sendLink("https://music.youtube.com/watch?v=jNQXAC9IVRw", "A/B & C");
  const savedReceipts = await listener.evaluate(() => JSON.parse(localStorage.getItem("radio:ids")).length);
  await secondTab.close();
  const music = studio.getByRole("article").filter({hasText:"A/B & C"});
  await music.getByRole("link", {name:"Otvoriť YouTube Music"}).waitFor();
  assert.equal(await music.getByRole("link", {name:"Prehrať cez Spotify"}).getAttribute("href"),
    "https://open.spotify.com/search/A%2FB%20%26%20C");
  const mobileStudio = await browser.newPage({
    ...devices["iPhone 13"], storageState: await studio.context().storageState()
  });
  await mobileStudio.goto(origin + "/studio");
  const mobileSong = mobileStudio.getByRole("article").filter({hasText:"A/B & C"});
  assert.equal(await mobileSong.getByRole("link", {name:"Prehrať cez Spotify"}).getAttribute("href"),
    "https://open.spotify.com/search/all/A%2FB%20%26%20C");
  const direct = mobileStudio.getByRole("article").filter({hasText:"Last Christmas"});
  assert.equal(await direct.getByRole("link", {name:"Prehrať cez Spotify"}).getAttribute("href"), trackUrl);
  assert.equal(await direct.getByRole("link", {name:"Dohľadať na YouTube"}).getAttribute("href"),
    "https://www.youtube.com/results?search_query=Last+Christmas");
  await mobileStudio.close();
  const other = await browser.newPage();
  await other.goto(origin + "/studio");
  await other.getByLabel("Heslo").fill("radio-local");
  await other.getByRole("button",{name:"Prihlásiť sa"}).click();
  await other.getByText("Príjem otvorený").waitFor();
  await other.getByRole("button",{name:/História/}).click();
  await other.getByText("Zdravíme školu!").waitFor();
  await other.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
  await other.locator(".board").waitFor({state:"detached"});
  const revalidated = other.waitForResponse(r => r.url().includes("/studio/api") && r.ok());
  await other.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow")));
  await revalidated;
  await other.getByText("Zdravíme školu!").waitFor();
  await other.context().setOffline(true);
  await other.getByText(/spojenie so štúdiom/).waitFor();
  const offlineDedications = await other.getByText("Zdravíme školu!").count();
  const all = studio.getByRole("button",{name:"Odhlásiť všetky zariadenia"});
  studio.once("dialog", dialog => dialog.dismiss());
  await all.click();
  await studio.getByText("Príjem otvorený").waitFor();
  studio.once("dialog", dialog => dialog.accept());
  await all.click();
  await studio.getByLabel("Heslo").waitFor();
  await other.context().setOffline(false);
  await other.getByLabel("Heslo").waitFor();
  await other.close();
  await studio.getByLabel("Heslo").fill("radio-local");
  await studio.getByRole("button",{name:"Prihlásiť sa"}).click();
  await studio.getByText("Príjem otvorený").waitFor();
  await studio.getByRole("button", { name: "Odhlásiť sa" }).click();
  await studio.getByLabel("Heslo").waitFor();
  assert.equal(await studio.getByText("Test rádia 2").count(), 0);
  await studio.reload();
  await studio.getByLabel("Heslo").waitFor();
  for (const p of [phone, studio, listener]) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(policyErrors, []);
  assert.deepEqual({savedReceipts,offlineDedications},{savedReceipts:1,offlineDedications:0});
  console.log("OK: CSP, QR scans, submission, login, moderation, air times, dedication privacy, local history clearing and logout across devices");
} finally {
  await browser.close();
}
