// Isolated UI tests. Only Playwright intercepts requests. Production has no test switch.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const fixture = JSON.parse(
  await readFile(new URL("../../evidence/parity-cases.json", import.meta.url)),
)[0].expected;
fixture.results[0].image_url = "https://events.example.invalid/poster.svg";
fixture.results[1].image_url = "https://events.example.invalid/removed.png";
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const mime = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
};
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path !== "/" && !/^\/(?:assets|campus(?:\/leaflet)?)\/[a-zA-Z0-9_.-]+$/.test(path)) {
    res.writeHead(404).end();
    return;
  }
  const file = resolve(dist, path === "/" ? "index.html" : path.slice(1));
  try {
    res.setHeader("Content-Type", mime[extname(file)]);
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok, fail) =>
  server.once("error", fail).listen(0, "127.0.0.1", ok),
);
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: process.env.CHROMIUM_PATH
      ? ["--disable-dev-shm-usage", "--no-sandbox"]
      : [],
  });
  for (const width of [1280, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
    });
    const page = await context.newPage();
    await page.route(fixture.results[0].image_url, route => route.fulfill({
      contentType:"image/svg+xml", body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="24"/>'
    }));
    await page.route(fixture.results[1].image_url, route => route.fulfill({status:404,body:""}));
    let mode = "pending",
      last,
      receive;
    const firstRequest = new Promise((ok) => {
      receive = ok;
    });
    await page.route("**/recommendations", async (route) => {
      last = route.request().postDataJSON();
      if (mode === "pending") {
        receive(route);
        return;
      }
      if (mode === "timeout") return;
      if (mode === "offline") {
        await route.abort();
        return;
      }
      const status =
        mode === "invalid" ? 422 : mode === "unavailable" ? 503 : 200;
      await route.fulfill({
        status,
        json: mode === "empty" ? { ...fixture, results: [] } : fixture,
      });
    });
    await page.route("**/api/live/campus?*",route=>route.fulfill({json:{checked:"2026-11-30T17:05:00Z",stops:{"7514":"Student Union West","7530":"Student Union East"},feeds:{
      parking:{ok:true,data:[{name:"Union Deck",percent:42}]},buses:{ok:true,data:[]},arrivals:{ok:true,data:{stop:"Student Union West",rows:[{route:"Gold",bus:"123",eta:"3 min"}]}},
      cafe:{ok:true,data:{label:"8 AM – 4 PM"}},library:{ok:true,data:{label:"7 AM – midnight"}},recreation:{ok:false},diningNews:{ok:true,data:[]},transitNews:{ok:true,data:[]}}}}));
    await page.goto("http://127.0.0.1:" + server.address().port);
    await page.getByRole("heading",{name:"Today on campus"}).waitFor();
    await page.getByText("42% available").click();
    await page.getByRole("heading",{name:"Parking decks"}).waitFor();
    await page.getByRole("button",{name:"Transit",exact:true}).click();
    await page.getByText("3 min",{exact:true}).waitFor();
    const bounds=await page.locator(".map-canvas").boundingBox();
    assert.equal(bounds.width,width);assert.equal(bounds.height,844);
    await page.getByRole("button",{name:"Map layers"}).click();
    const diningLayer=page.getByRole("button",{name:"Dining & cafés"});await diningLayer.click();
    assert.equal(await diningLayer.getAttribute("aria-pressed"),"true");
    await page.getByRole("searchbox",{name:"Find a place"}).fill("Atkins");
    await page.locator(".map-results button").first().click();
    await page.getByRole("link",{name:/Walking directions/}).waitFor();
    await page.getByRole("button",{name:"Exit map"}).click();
    await page.getByRole("button",{name:"Dining",exact:true}).click();
    await page.getByText("8 AM – 4 PM",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Schedule",exact:true}).click();
    await page.getByRole("button",{name:"Add class"}).click();
    await page.getByLabel("Course name").fill("ITSC 2214");
    await page.getByLabel("Building",{exact:true}).fill("Colvard");
    await page.getByLabel("Room",{exact:true}).fill("2300");
    await page.getByRole("button",{name:"Save class"}).click();
    await page.getByText("ITSC 2214",{exact:true}).first().waitFor();
    await page.getByRole("button",{name:"Campus",exact:true}).click();
    await page.getByText("Finding events…").waitFor();
    const pending = await firstRequest;
    mode = "ok";
    await pending.fulfill({ json: fixture });
    const first = fixture.results[0];
    await page.getByRole("article",{name:new RegExp(first.title.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"))}).waitFor();
    const card=page.locator(".swipe-card"); const boundsCard=await card.boundingBox();
    const sx=boundsCard.x+boundsCard.width/2, sy=boundsCard.y+48;
    await page.mouse.move(sx,sy);await page.mouse.down();await page.mouse.move(sx+100,sy,{steps:8});await page.mouse.up();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("charlotte-event-guide.saved.v1"))[0].event_id),first.event_id);
    await page.getByRole("button",{name:"Undo last swipe"}).click();
    await card.press("ArrowLeft");await page.getByRole("button",{name:"Undo last swipe"}).click();
    await page.getByRole("button",{name:"List",exact:true}).click();
    const save = page.getByRole("button", {
      name: "Save " + first.title,
      exact: true,
    });
    await page.waitForFunction(() => document.querySelector("img.event-photo")?.naturalWidth === 32);
    const missingPhoto = page.getByRole("listitem").filter({has:page.getByRole("heading",{name:fixture.results[1].title,exact:true})});
    await missingPhoto.locator("time.calendar").waitFor();
    assert.equal(await page.title(),"NinerDay");
    await page.getByRole("button",{name:"Campus",exact:true}).click();
    await page.getByRole("button",{name:"Resources",exact:true}).click();
    assert.equal(await page.getByRole("region",{name:"Around campus"}).getByRole("link").count(),6);
    await page.getByRole("button",{name:"Events",exact:true}).click();
    await save.click();
    await page.reload();
    await page
      .getByRole("button", { name: "Unsave " + first.title, exact: true })
      .waitFor();
    assert.deepEqual(last.saved_ids, [first.event_id]);
    await page.getByRole("button", { name: /^Saved/ }).click();
    await page
      .getByRole("button", { name: "Unsave " + first.title, exact: true })
      .click();
    await page.getByText("Save an event to find it here.").waitFor();
    await page.getByRole("button", { name: "Discover events" }).click();
    await page.getByRole("button", { name: "Filters" }).click();
    await page.getByLabel("Number of results").fill("0");
    await page.getByRole("button", { name: "Show events" }).click();
    assert.equal(
      await page
        .getByLabel("Number of results")
        .evaluate((e) => e.validity.rangeUnderflow),
      true,
    );
    await page.getByLabel("Number of results").fill("3");
    await page.getByLabel("Start date").fill("2099-01-01");
    await page.getByLabel("What are you looking for?").fill("coding");
    mode = "empty";
    await page.getByRole("button", { name: "Show events" }).click();
    await page.getByText("No events match these filters.").waitFor();
    assert.equal(last.limit, 3);
    assert.equal(last.free_text, "coding");
    assert.equal(last.as_of, "2099-01-01T05:00:00.000Z");
    assert.deepEqual(last.saved_ids, []);
    for (const [failure, message] of [
      ["invalid", "Check your date"],
      ["unavailable", "temporarily unavailable"],
      ["offline", "Couldn’t connect"],
    ]) {
      mode = failure;
      await page.getByRole("button", { name: "arts", exact: true }).click();
      await page.getByText(message, { exact: false }).waitFor();
      mode = "ok";
      await page.getByRole("button", { name: "Retry search" }).click();
      await save.waitFor();
    }
    await page.clock.install();
    mode = "timeout";
    await page.getByRole("button", { name: "technology", exact: true }).click();
    await page.getByText("Finding events…").waitFor();
    await page.clock.fastForward(46000);
    await page.getByText("The search timed out.", { exact: false }).waitFor();
    mode = "ok";
    await page.getByRole("button", { name: "Retry search" }).click();
    await save.waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    console.log(
      "PASS isolated Chromium UI " +
        width +
        "px: full-screen campus map, layer switch, place search, swipe-to-save, swipe undo, keyboard skip, NinerDay Today widgets, live parking and bus fixtures, dining, timetable persistence, tab navigation, campus resources, organizer photo, missing-photo fallback, loading, ranked results, save, reload, saved_ids, unsave, validation, custom search, empty, 422, 503, offline, timeout, retry, layout",
    );
    await context.close();
  }
} finally {
  await browser?.close();
  server.close();
}
