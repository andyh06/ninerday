// Isolated UI tests. Only Playwright intercepts requests. Production has no test switch.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const fixture = {
  mode: "model",
  sources: {},
  results: ["Campus coding workshop", "Student arts showcase"].map((title, i) => ({
    event_id: "ui-fixture-" + i,
    title,
    description: i===0?"Complimentary refreshments are available.":"Gluten-free food is available for purchase.",
    start_at: "2099-01-02T16:00:00Z",
    location: "Student Union",
    url: "https://campusevents.charlotte.edu/",
    topics: [i ? "arts" : "technology"],
    score: 0.8 - i / 10,
    image_url: "https://events.example.invalid/" + (i ? "removed.png" : "poster.svg"),
  })),
};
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
    await page.route("**/api/live/campus?*",route=>route.fulfill({json:{checked:new Date().toISOString(),stops:{"7514":"Student Union West","7530":"Student Union East"},feeds:{
      libraryOccupancy:{ok:true,data:{isOpen:true,count:321}},
      parking:{ok:true,data:[{name:"Union Deck",percent:42}]},buses:{ok:true,data:[]},arrivals:{ok:true,data:{stop:"Student Union West",rows:[{route:"Gold",bus:"123",eta:"3 min"}]}},
      cafe:{ok:true,data:{label:"8 AM – 4 PM"}},library:{ok:true,data:{label:"7 AM – midnight"}},recreation:{ok:false},diningNews:{ok:true,data:[]},transitNews:{ok:true,data:[]}}}}));
    await page.goto(process.env.UI_BASE_URL || "http://127.0.0.1:" + server.address().port);
    await page.getByRole("heading",{name:"What’s happening today",exact:true}).waitFor();
    await page.getByText("321 inside",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Find an event with AI"}).waitFor();
    await page.getByRole("link",{name:"Campus now",exact:true}).click();
    await page.waitForURL("**/#today-campus");
    await page.getByRole("link",{name:"Calendar",exact:true}).click();
    await page.waitForURL("**/#today-calendar");
    if(width<=680){
      const bookmark=page.getByRole("button",{name:"Add NinerDay to your Home Screen"});
      await bookmark.click();
      await page.getByText(/choose Add to Home screen/).waitFor();
      await page.getByRole("button",{name:"Dismiss bookmark prompt"}).click();
      await page.reload();
      assert.equal(await bookmark.count(),0);
    }
    const agendaStrip=page.getByRole("group",{name:"Choose an agenda day"});
    const initialDays=await agendaStrip.getByRole("button").allTextContents();
    await page.getByRole("button",{name:"Next week",exact:true}).click();
    assert.notDeepEqual(await agendaStrip.getByRole("button").allTextContents(),initialDays);
    await page.getByRole("button",{name:"Previous week",exact:true}).click();
    assert.deepEqual(await agendaStrip.getByRole("button").allTextContents(),initialDays);
    const jump=page.getByLabel("Jump to date",{exact:true});
    const today=await jump.inputValue();
    const future=await page.evaluate(today=>window.NinerCore.addDays(today,75),today);
    await jump.fill(future);
    assert.equal(await jump.inputValue(),future);
    assert.notDeepEqual(await agendaStrip.getByRole("button").allTextContents(),initialDays);
    await page.getByRole("button",{name:/Find events on/}).waitFor();
    await jump.fill(today);
    await page.getByRole("img",{name:"Estimated library occupancy 11 percent"}).waitFor();
    await page.getByRole("heading",{name:"Your day is open"}).waitFor();
    assert.equal(last,undefined);
    await page.getByRole("button",{name:"Add a class",exact:true}).click();
    await page.getByLabel("Course name").waitFor();
    await page.getByRole("button",{name:"Today",exact:true}).click();
    await page.evaluate(() => {
      const tomorrow = window.NinerCore.addDays(new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York"}).format(new Date()), 1);
      const event = {event_id:"test-saved",title:"Saved club meeting",topics:["community"],location:"Student Union",start_at:tomorrow+"T19:00:00Z"};
      localStorage.setItem("charlotte-event-guide.saved.v1", JSON.stringify([event,{...event,event_id:"test-past",title:"Old club meeting",start_at:"2000-01-01T19:00:00Z"}]));
    });
    await page.reload();
    await page.getByRole("group",{name:"Choose an agenda day"}).getByRole("button").nth(1).click();
    await page.getByRole("heading",{name:"Saved club meeting"}).waitFor();
    assert.equal(await page.getByText("Old club meeting").count(),0);
    await page.getByRole("button",{name:"Event details"}).click();
    await page.getByRole("dialog").waitFor();
    await page.evaluate(() => localStorage.removeItem("charlotte-event-guide.saved.v1"));
    await page.reload();
    await page.getByLabel("My bus stop").selectOption("7514");
    await page.getByText("3 min",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Parking",exact:true}).click();
    await page.getByRole("button",{name:"Pin Union Deck",exact:true}).click();
    await page.reload();
    await page.getByText("42% available").waitFor();
    await page.getByRole("group",{name:"Choose an agenda day"}).getByRole("button").nth(1).click();
    await page.getByRole("heading",{name:"What’s happening tomorrow",exact:true}).waitFor();
    assert.equal(last,undefined);
    await page.getByRole("button",{name:"View map"}).click();
    await page.getByRole("heading",{name:"Parking decks"}).waitFor();
    await page.getByRole("button",{name:"Transit",exact:true}).click();
    await page.getByText("3 min",{exact:true}).waitFor();
    const bounds=await page.locator(".map-canvas").boundingBox();
    assert.equal(bounds.width,width);
    assert.equal(bounds.height,width<=840?787:775);
    const navigation=page.getByRole("navigation",{name:width<=840?"Mobile navigation":"Main",exact:true});
    const mapTab=navigation.getByRole("button",{name:"Map",exact:true});
    assert.equal(await mapTab.getAttribute("aria-current"),"page");
    await mapTab.click();
    await page.getByRole("heading",{name:"Niner Transit",exact:true}).waitFor();
    await page.getByRole("button",{name:"Map layers"}).click();
    const diningLayer=page.getByRole("button",{name:"Dining & cafés"});await diningLayer.click();
    assert.equal(await diningLayer.getAttribute("aria-pressed"),"true");
    await page.getByRole("searchbox",{name:"Find a place"}).fill("Atkins");
    await page.locator(".map-results button").first().click();
    await page.getByRole("link",{name:/Walking directions/}).waitFor();
    await page.getByRole("button",{name:"Exit map"}).click();
    await page.getByRole("button",{name:"Dining",exact:true}).click();
    await page.getByRole("link",{name:/All dining and café hours/}).first().waitFor();
    let menuAvailable=false;
    await page.route("**/api/live/menu?*",route=>route.fulfill(menuAvailable?
      {json:{periods:[],selected:"",stations:[{name:"Lunch",items:["Fixture meal"]}]}}:{status:503,body:""}));
    await page.getByRole("button",{name:"Today’s menu"}).first().click();
    await page.getByRole("link",{name:"Official dining hall page"}).waitFor();
    menuAvailable=true;
    await page.getByRole("button",{name:"Retry menu"}).click();
    await page.getByText("Fixture meal").waitFor();
    await page.getByRole("button",{name:"Schedule",exact:true}).click();
    await page.getByRole("button",{name:"Add class"}).click();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.getByLabel("Course name").fill("ITSC 2214");
    await page.getByLabel("Building",{exact:true}).fill("Colvard");
    await page.getByLabel("Room",{exact:true}).fill("2300");
    await page.getByRole("button",{name:"Save class"}).click();
    await page.getByText("ITSC 2214",{exact:true}).first().waitFor();
    await page.getByRole("button",{name:"Today",exact:true}).click();
    await page.getByRole("group",{name:"Choose an agenda day"}).getByRole("button").first().click();
    await page.getByRole("button",{name:"Find events today"}).click();
    await page.getByText("Finding events…").waitFor();
    const pending = await firstRequest;
    assert.equal(last.view,"browse");
    assert.ok(last.until);
    mode = "ok";
    await pending.fulfill({ json: fixture });
    await page.getByRole("button",{name:"Clear dates"}).click();
    await page.getByRole("button",{name:"For You",exact:true}).click();
    await page.getByText("How event ranking works",{exact:true}).click();
    await page.getByText(/The trained model scores events/).waitFor();
    await page.getByText("How event ranking works",{exact:true}).click();
    const first = fixture.results[0];
    await page.getByRole("article",{name:new RegExp(first.title.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"))}).waitFor();
    await page.getByText("Free food",{exact:true}).waitFor();
    const card=page.locator(".swipe-card");
    await card.scrollIntoViewIfNeeded();
    const boundsCard=await card.boundingBox();
    const sx=boundsCard.x+boundsCard.width/2, sy=boundsCard.y+48;
    await page.mouse.move(sx,sy);await page.mouse.down();await page.mouse.move(sx+100,sy,{steps:8});await page.mouse.up();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("charlotte-event-guide.saved.v1"))[0].event_id),first.event_id);
    await page.getByRole("button",{name:"Undo last swipe"}).click();
    await card.press("ArrowLeft");await page.getByRole("button",{name:"Undo last swipe"}).click();
    const keywordInput=page.getByRole("textbox",{name:"Search events"});
    await keywordInput.fill("basketball");
    await keywordInput.press("Enter");
    await page.getByRole("heading",{name:/Results for.*basketball/}).waitFor();
    await page.getByRole("button",{name:"Save " + first.title,exact:true}).waitFor();
    assert.equal(last.view,"search");
    assert.equal(last.free_text,"basketball");
    await page.getByRole("button",{name:"Clear search"}).click();
    await page.getByRole("heading",{name:"Swipe recommendations",exact:true}).waitFor();
    await page.getByRole("button",{name:"By Date",exact:true}).click();
    const save = page.getByRole("button", {
      name: "Save " + first.title,
      exact: true,
    });
    await page.waitForFunction(() => document.querySelector("img.event-photo")?.naturalWidth === 32);
    const missingPhoto = page.getByRole("listitem").filter({has:page.getByRole("heading",{name:fixture.results[1].title,exact:true})});
    await missingPhoto.locator("time.calendar").waitFor();
    assert.equal(await missingPhoto.getByText("Free food",{exact:true}).count(),0);
    assert.equal(await page.title(),"NinerDay");
    await page.getByRole("button",{name:"About NinerDay"}).click();
    assert.equal(await page.getByRole("region",{name:"Campus resources"}).getByRole("link").count(),6);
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
    if(width<=680)await page.getByRole("button",{name:"Interests",exact:true}).click();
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
