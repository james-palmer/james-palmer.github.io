const { test, expect } = require("@playwright/test");

const FIXTURE = "/?time=day&month=1&cats=peeking&sound=off";
const CHAPTERS = [
  ["atlassian", "Atlassian"],
  ["rokt", "Rokt"],
  ["jcdecaux", "JCDecaux"],
  ["equilend", "EquiLend"],
  ["lehman-brothers", "Lehman Brothers"]
];

const isTouch = (name) => name.endsWith("-touch");
const isChromium = (name) => name.startsWith("chromium");
const isDesktop = (name) => name.endsWith("-desktop");

function collectErrors(page) {
  const errors = [];
  const missing = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  page.on("response", (response) => {
    if (response.url().startsWith("http://127.0.0.1:4173/") && response.status() >= 400) {
      missing.push(`${response.status()} ${response.url()}`);
    }
  });
  return { errors, missing };
}

async function openScene(page, url = FIXTURE) {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.lounge?.enhanced === true);
  await expect(page.locator(".scene-shell")).toBeVisible();
}

async function state(page) {
  return page.evaluate(() => window.lounge.state);
}

async function activate(page, selector, projectName) {
  const locator = page.locator(selector);
  if (isTouch(projectName)) await locator.tap();
  else await locator.click();
}

async function waitForState(page, predicate, timeout = 8000) {
  await expect.poll(async () => state(page), { timeout }).toMatchObject(predicate);
}

async function controlsAudit(page) {
  return page.evaluate(() => {
    const controls = [...document.querySelectorAll(".object-control")]
      .filter((element) => !element.hidden && getComputedStyle(element).display !== "none")
      .map((element) => ({ id: element.id, rect: element.getBoundingClientRect() }));
    const small = controls
      .filter(({ rect }) => rect.width < 43.5 || rect.height < 43.5)
      .map(({ id, rect }) => ({ id, width: rect.width, height: rect.height }));
    const overlapping = [];
    for (let i = 0; i < controls.length; i += 1) {
      for (let j = i + 1; j < controls.length; j += 1) {
        const a = controls[i].rect;
        const b = controls[j].rect;
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (x > 1 && y > 1) overlapping.push([controls[i].id, controls[j].id, x, y]);
      }
    }
    return {
      small,
      overlapping,
      overflow: document.documentElement.scrollWidth - window.innerWidth
    };
  });
}

test.describe("scene and navigation", () => {
  test("initial room, header and controls hold at this viewport", async ({ page }, testInfo) => {
    const tracker = collectErrors(page);
    const requests = [];
    page.on("request", (request) => requests.push(request.url()));
    await openScene(page);
    await expect(page.locator(".wordmark")).toContainText("James Palmer");
    await expect(page.locator("#work-link")).toHaveAccessibleName("Work");
    await expect(page.locator(".primary-nav a[aria-label='LinkedIn']")).toHaveAccessibleName("LinkedIn");
    await expect(page.locator("#sound-toggle")).toHaveAccessibleName("Sound off");
    await expect(page.locator("#sound-toggle")).toHaveAttribute("aria-pressed", "false");
    expect((await page.locator(".primary-nav").innerText()).trim()).toBe("");
    await expect(page.locator("#cats-hint")).toHaveCount(0);
    await expect(page.locator("#stage-world")).toHaveAttribute("data-cats", "peeking");
    const imageSource = await page.locator("#scene-base-image").evaluate((image) => image.currentSrc);
    expect(imageSource).toContain("scene-base-");

    const audit = await controlsAudit(page);
    expect(audit.overflow).toBeLessThanOrEqual(0);
    expect(audit.small).toEqual([]);
    expect(audit.overlapping).toEqual([]);
    expect(requests.some((url) => url.includes("googletagmanager.com"))).toBe(false);
    expect(tracker.missing).toEqual([]);
    expect(tracker.errors).toEqual([]);

    if (isTouch(testInfo.project.name)) {
      const pan = page.locator("#stage-pan");
      await expect(pan).toBeVisible();
      await expect(page.locator("[data-room-view='sofa']")).toHaveAttribute("aria-current", "true");
    }
  });

  test("Work is linkable, trap-safe and returns focus", async ({ page }, testInfo) => {
    await openScene(page);
    await activate(page, "#work-link", testInfo.project.name);
    await expect(page.locator("#work-dialog")).toHaveJSProperty("open", true);
    await expect(page.locator("#work")).toBeVisible();
    await expect(page.locator("#work .chapter-list a").first()).toContainText("Atlassian");
    await expect(page.locator("#work .current-tag")).toHaveText("Current");

    const close = page.locator("#work-dialog .panel-close");
    for (let i = 0; i < 28; i += 1) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => !!document.activeElement.closest("#work-dialog"))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(page.locator("#work-dialog")).toHaveJSProperty("open", false);
    await expect(page.locator("#work-link")).toBeFocused();
    await expect.poll(async () => page.evaluate(() => location.hash)).toBe("");

    await activate(page, "#work-link", testInfo.project.name);
    await activate(page, ".work-overview [data-work-chapter='atlassian']", testInfo.project.name);
    await expect(page.locator("#atlassian")).toBeVisible();
    await expect(page).toHaveURL(/#atlassian$/);
    await activate(page, "#work-dialog .panel-close", testInfo.project.name);
    await expect(page.locator("#work-dialog")).toHaveJSProperty("open", false);

    await page.goto("/#atlassian", { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.lounge?.enhanced === true);
    await expect(page.locator("#work-dialog")).toHaveJSProperty("open", true);
    await expect(page.locator("#atlassian")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#work-dialog")).toHaveJSProperty("open", false);
  });
});

test.describe("room interactions", () => {
  test("cats leave, settle, take a scratch and return", async ({ page }, testInfo) => {
    test.skip(!isDesktop(testInfo.project.name) && testInfo.project.name !== "chromium-touch");
    await openScene(page);
    await activate(page, "#cats-control", testInfo.project.name);
    await waitForState(page, { cats: "settled" }, 9000);
    await expect(page.locator("#scratch-white")).toBeVisible();
    await expect(page.locator("#scratch-tabby")).toBeVisible();
    await expect(page.locator("#stage-world")).toHaveAttribute("data-cats", "settled");
    await activate(page, "#scratch-white", testInfo.project.name);
    await activate(page, "#scratch-tabby", testInfo.project.name);
    await activate(page, "#cats-control", testInfo.project.name);
    await waitForState(page, { cats: "peeking" }, 9000);
    await expect(page.locator("#cats-peek")).toHaveCSS("opacity", "1");
  });

  test("Work and sound controls stay responsive while the cats move", async ({ page }, testInfo) => {
    test.skip(!["chromium-desktop", "firefox-desktop", "webkit-desktop"].includes(testInfo.project.name));
    await openScene(page);
    await activate(page, "#cats-control", testInfo.project.name);
    await page.waitForTimeout(650);
    await activate(page, "#work-link", testInfo.project.name);
    await expect(page.locator("#work-dialog")).toHaveJSProperty("open", true);
    await page.keyboard.press("Escape");
    await expect(page.locator("#sound-toggle")).toBeEnabled();
    await waitForState(page, { cats: "settled" }, 9000);
  });

  test("rapid taps do not duplicate the cat sequence or trap an animal", async ({ page }, testInfo) => {
    test.skip(!["chromium-desktop", "firefox-desktop", "webkit-desktop"].includes(testInfo.project.name));
    await openScene(page);
    for (let i = 0; i < 6; i += 1) {
      await page.locator("#cats-control").click({ force: true });
      await page.waitForTimeout(45);
    }
    await waitForState(page, { cats: "settled" }, 9000);
    await expect(page.locator(".scene-cat")).toHaveCount(4);
    await expect(page.locator("#cat-white-settled")).toHaveCSS("opacity", "1");
    await expect(page.locator("#cat-tabby-settled")).toHaveCSS("opacity", "1");
  });

  test("smart-home controls, lamp colours and wall switch stay in sync", async ({ page }, testInfo) => {
    test.skip(!["chromium-desktop", "firefox-desktop", "webkit-desktop"].includes(testInfo.project.name));
    await openScene(page);
    await activate(page, "#laptop-control", testInfo.project.name);
    await expect(page.locator("#home-dialog")).toHaveJSProperty("open", true);
    await activate(page, "[data-lamp='blue']", testInfo.project.name);
    await expect(page.locator("#home-last")).toContainText("Lamp blue");
    await expect(page.locator("#lamp-shade-overlay")).toHaveCSS("opacity", "1");
    await page.keyboard.press("Escape");

    await activate(page, "#switch-control", testInfo.project.name);
    await expect(page.locator("#stage-world")).toHaveAttribute("data-lights", "off");
    await expect(page.locator("#home-last")).toBeHidden();
    await expect(page.locator("#laptop-glow")).not.toHaveCSS("opacity", "0");
    await activate(page, "#switch-control", testInfo.project.name);
    await expect(page.locator("#stage-world")).toHaveAttribute("data-lights", "on");
    await expect(page.locator("#stage-world")).toHaveAttribute("data-lamp", "blue");

    await activate(page, "#lamp-control", testInfo.project.name);
    await expect(page.locator("#stage-world")).toHaveAttribute("data-lamp", "off");
    await expect(page.locator("#stage-world")).toHaveAttribute("data-lights", "off");
    await activate(page, "#lamp-control", testInfo.project.name);
    await expect(page.locator("#stage-world")).toHaveAttribute("data-lamp", "warm");
  });
});

test.describe("signature toys", () => {
  test("padel, globe and the flag quiz complete and replay", async ({ page }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    await openScene(page);
    await activate(page, "#padel-control", "chromium-desktop");
    await waitForState(page, { ball: "basket" }, 7000);
    await expect(page.locator("#ball-layer")).toBeVisible();
    await activate(page, "#padel-control", "chromium-desktop");
    await waitForState(page, { ball: "basket" }, 7000);
    expect(await page.locator("#ball-layer").count()).toBe(1);

    await activate(page, "#globe-control", "chromium-desktop");
    await waitForState(page, { quizUnlocked: true }, 7000);
    await expect(page.locator("#globe-note")).toBeVisible();
    await activate(page, "#quiz-link", "chromium-desktop");
    await expect(page.locator("#quiz-dialog")).toHaveJSProperty("open", true);
    await expect(page.locator("[data-quiz-option]")).toHaveCount(3);
    await activate(page, "[data-quiz-option='0']", "chromium-desktop");
    await expect(page.locator("#quiz-feedback")).toContainText("Australia");
    await page.keyboard.press("Escape");
    await expect(page.locator("#quiz-dialog")).toHaveJSProperty("open", false);
  });

  test("family drawing, Spurs scarf and vacuum have visible actions", async ({ page }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    await openScene(page);
    await activate(page, "#drawing-control", "chromium-desktop");
    await expect(page.locator(".doodle-cats")).toHaveCSS("opacity", "1");
    await activate(page, "#scarf-control", "chromium-desktop");
    await expect(page.locator("#spurs-note")).toBeVisible();
    await expect(page.locator("#spurs-note")).toContainText("Come on you Spurs");
    await page.locator("#spurs-note .note-close").click();
    await expect(page.locator("#spurs-note")).toBeHidden();

    await activate(page, "#laptop-control", "chromium-desktop");
    await activate(page, "#home-vacuum", "chromium-desktop");
    await waitForState(page, { vacuum: true }, 3000);
    await expect(page.locator("#vacuum-layer")).toHaveCSS("opacity", "1");
    await waitForState(page, { vacuum: false }, 7000);
  });

  test("sound stays muted until a gesture, then caps and mutes cleanly", async ({ page }) => {
    test.skip(!["chromium-desktop", "firefox-desktop", "webkit-desktop"].includes(test.info().project.name));
    const requests = [];
    page.on("request", (request) => {
      if (request.url().endsWith(".mp3")) requests.push(request.url());
    });
    await openScene(page);
    expect(requests).toEqual([]);
    await activate(page, "#sound-toggle", test.info().project.name);
    await expect(page.locator("#sound-toggle")).toHaveAccessibleName("Sound on");
    await expect(page.locator("#sound-toggle")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => state(page)).toMatchObject({ soundReady: true });
    await activate(page, "#scarf-control", test.info().project.name);
    await expect.poll(async () => (await state(page)).audioActive).toBeGreaterThan(0);
    await activate(page, "#sound-toggle", test.info().project.name);
    await expect(page.locator("#sound-toggle")).toHaveAccessibleName("Sound off");
    await expect.poll(async () => (await state(page)).audioActive).toBe(0);
  });
});

test.describe("persistence and fallbacks", () => {
  test("stable preferences survive reload, and reset clears only this key", async ({ page }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    await openScene(page);
    await activate(page, "#cats-control", "chromium-desktop");
    await waitForState(page, { cats: "settled" }, 9000);
    await activate(page, "#laptop-control", "chromium-desktop");
    await activate(page, "[data-lamp='pink']", "chromium-desktop");
    await activate(page, "[data-theme-setting='evening']", "chromium-desktop");
    await page.keyboard.press("Escape");
    await activate(page, "#sound-toggle", "chromium-desktop");
    await page.waitForTimeout(900);
    await activate(page, "#explore-open", "chromium-desktop");
    await page.locator("#shortcuts-toggle").check();
    await page.locator("#explore-pause").click();
    await page.keyboard.press("Escape");

    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.lounge?.enhanced === true);
    await expect.poll(async () => state(page)).toMatchObject({
      cats: "settled",
      lamp: "pink",
      theme: "evening",
      sound: true,
      shortcuts: true,
      paused: true
    });
    await expect(page.locator("#pause-toggle")).toHaveText("Resume motion");
    await expect(page.locator("#sound-toggle")).toHaveAccessibleName("Sound on");

    await page.evaluate(() => localStorage.setItem("unrelated.key", "keep"));
    await activate(page, "#explore-open", "chromium-desktop");
    await activate(page, "#explore-reset", "chromium-desktop");
    await expect.poll(async () => state(page)).toMatchObject({
      cats: "peeking",
      lamp: "warm",
      themeSetting: "auto",
      sound: false,
      shortcuts: false,
      paused: false
    });
    expect(await page.evaluate(() => localStorage.getItem("jp.lounge.v1"))).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem("unrelated.key"))).toBe("keep");
  });

  test("malformed and unavailable storage do not break the room", async ({ browser }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    const malformed = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    let page = await malformed.newPage();
    await page.addInitScript(() => localStorage.setItem("jp.lounge.v1", "{bad json"));
    await openScene(page, "/?time=day&month=1");
    expect((await state(page)).cats).toBe("peeking");
    await malformed.close();

    const blocked = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    page = await blocked.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() { throw new Error("storage blocked"); }
      });
    });
    await openScene(page, "/?time=day&month=1");
    expect((await state(page)).cats).toBe("peeking");
    await blocked.close();
  });

  test("failed artwork keeps the reading page instead of the empty room", async ({ browser }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    await page.route("**/lounge/art/**", (route) => route.abort());
    await page.goto("/?time=day&month=1", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#fallback")).toBeVisible();
    await expect(page.locator(".scene-shell")).toBeHidden();
    await expect(page.locator("#fallback-status")).toBeVisible();
    await expect(page.locator("#work h2")).toHaveText("Work");
    await expect(page.locator(".scene-shell")).toHaveAttribute("inert", "");
    await context.close();
  });

  test("no-JavaScript reading page remains complete", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#fallback")).toBeVisible();
    await expect(page.locator(".scene-shell")).toBeHidden();
    await expect(page.locator(".skip-link")).toHaveAttribute("href", "#fallback");
    await expect(page.locator("#work h2")).toHaveText("Work");
    await expect(page.locator("#atlassian")).toBeVisible();
    await page.goto("/#atlassian", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#atlassian h2")).toBeVisible();
    await context.close();
  });

  test("reduced motion chooses the composed end states", async ({ browser }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    await openScene(page);
    await activate(page, "#cats-control", "chromium-desktop");
    await expect.poll(async () => state(page)).toMatchObject({ cats: "settled" });
    await expect(page.locator("#cat-white-settled")).toHaveCSS("opacity", "1");
    await page.evaluate(() => window.lounge.actions.pause(false));
    await activate(page, "#padel-control", "chromium-desktop");
    await expect(page.locator("#stage-world")).toHaveAttribute("data-ball", "basket");
    await activate(page, "#globe-control", "chromium-desktop");
    await expect(page.locator("#globe-note")).toBeVisible();
    await context.close();
  });
});

test.describe("season and recovery", () => {
  test("December window lights follow Sydney month and can be hidden", async ({ page }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    await openScene(page, "/?time=evening&month=12&cats=peeking&sound=off");
    await expect(page.locator("#string-lights")).toHaveCSS("opacity", "0.92");
    await activate(page, "#laptop-control", "chromium-desktop");
    await expect(page.locator("#season-block")).toBeVisible();
    await expect(page.locator("#season-switch")).toHaveAttribute("aria-checked", "true");
    await activate(page, "#season-switch", "chromium-desktop");
    await expect(page.locator("#season-switch")).toHaveAttribute("aria-checked", "false");
    await expect(page.locator("#string-lights")).toHaveCSS("opacity", "0");
    await page.keyboard.press("Escape");

    await page.reload({ waitUntil: "networkidle" });
    await page.waitForFunction(() => window.lounge?.enhanced === true);
    await expect(page.locator("#string-lights")).toHaveCSS("opacity", "0");

    await page.goto("/?time=day&month=1&cats=peeking&sound=off", { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.lounge?.enhanced === true);
    await activate(page, "#laptop-control", "chromium-desktop");
    await expect(page.locator("#season-block")).toBeHidden();
  });

  test("Reset during the cat sequence returns to a safe composed state", async ({ page }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    await openScene(page);
    await activate(page, "#cats-control", "chromium-desktop");
    await expect.poll(async () => state(page)).toMatchObject({ catSurface: "leaving" });
    await activate(page, "#explore-open", "chromium-desktop");
    await activate(page, "#explore-reset", "chromium-desktop");
    await expect.poll(async () => state(page)).toMatchObject({ cats: "peeking", catSurface: "peeking" });
    await expect(page.locator("#cats-peek")).toHaveCSS("opacity", "1");
    await expect(page.locator("#door-panel")).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
  });
});

test.describe("phones and landscape", () => {
  test("touch panning, drag suppression and focus all stay in the room", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-touch");
    await openScene(page);
    await expect(page.locator("[data-room-view='sofa']")).toHaveAttribute("aria-current", "true");
    for (const view of ["desk", "sofa", "door"]) {
      await page.locator(`[data-room-view='${view}']`).tap();
      await page.waitForTimeout(650);
      await expect(page.locator(`[data-room-view='${view}']`)).toHaveAttribute("aria-current", "true");
    }
    await page.locator("[data-room-view='sofa']").tap();
    await page.waitForTimeout(500);

    await page.mouse.move(200, 300);
    await page.mouse.down();
    await page.mouse.move(275, 300, { steps: 5 });
    await page.mouse.up();
    await page.locator("#cats-control").tap();
    await page.waitForTimeout(250);
    expect((await state(page)).cats).toBe("peeking");
    await page.waitForTimeout(500);
    await page.locator("#cats-control").tap();
    await expect.poll(async () => (await state(page)).catSurface).not.toBe("peeking");

    await page.evaluate(() => window.lounge.actions.reset());
    await page.waitForTimeout(400);
    await page.locator("#stage-pan").evaluate((pan) => pan.scrollTo({ left: 0, behavior: "auto" }));
    await page.waitForTimeout(300);
    await page.focus("#padel-control");
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.activeElement.id)).toBe("padel-control");
    expect(await page.evaluate(() => document.querySelector("#stage-pan").scrollLeft)).toBeGreaterThan(300);
  });

  test("portrait to landscape keeps the cat sequence coherent", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-touch");
    await openScene(page);
    await page.waitForTimeout(900);
    await page.locator("#cats-control").tap();
    await expect.poll(async () => (await state(page)).catSurface).not.toBe("peeking");
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await waitForState(page, { cats: "settled" }, 9000);
    await expect(page.locator("#cat-white-settled")).toHaveCSS("opacity", "1");
    await expect(page.locator("#cat-tabby-settled")).toHaveCSS("opacity", "1");
  });
});

test.describe("project review matrix", () => {
  test("all required viewports avoid overflow and clipped targets", async ({ browser }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    const sizes = [
      [1672, 941], [1440, 900], [1280, 720], [1024, 768],
      [768, 1024], [390, 844], [360, 800], [844, 390]
    ];
    for (const [width, height] of sizes) {
      const touch = width < 900;
      const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch && width <= 820,
        deviceScaleFactor: 1
      });
      const page = await context.newPage();
      await openScene(page);
      const audit = await controlsAudit(page);
      expect(audit.overflow, `${width}x${height} page overflow`).toBeLessThanOrEqual(0);
      expect(audit.small, `${width}x${height} small targets`).toEqual([]);
      expect(audit.overlapping, `${width}x${height} overlapping targets`).toEqual([]);
      const stage = await page.locator("#stage-fit").boundingBox();
      expect(stage.width).toBeGreaterThan(0);
      expect(stage.height).toBeGreaterThan(0);
      await context.close();
    }
  });

  test("legacy pages still load and Run Club keeps its destination", async ({ page, request }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    for (const path of ["/", "/roktrunclub.html", "/apple/", "/mc/", "/rokt/", "/demos/faherty/", "/demos/hellofresh/"]) {
      const response = await request.get(path);
      expect(response.status(), path).toBeLessThan(400);
    }
    await page.goto("/roktrunclub.html", { waitUntil: "domcontentloaded" });
    await expect(page.locator("h1")).toHaveText("Rokt Run Club");
    await expect(page.locator("a[href='https://www.strava.com/clubs/953670']")).toBeVisible();
  });
});
