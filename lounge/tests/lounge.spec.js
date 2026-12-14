const { test, expect } = require("@playwright/test");

const FIXTURE = "/?time=day&month=1&cats=peeking";
const isTouch = (name) => name.endsWith("-touch");
const isChromium = (name) => name.startsWith("chromium");
const isDesktop = (name) => name.endsWith("-desktop");

function collectErrors(page) {
  const errors = [];
  const missing = [];
  const analytics = [];
  const audio = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  page.on("response", (response) => {
    if (response.url().startsWith("http://127.0.0.1:4173/") && response.status() >= 400) {
      missing.push(`${response.status()} ${response.url()}`);
    }
  });
  page.on("request", (request) => {
    if (request.url().includes("googletagmanager.com")) analytics.push(request.url());
    if (request.url().endsWith(".mp3")) audio.push(request.url());
  });
  return { errors, missing, analytics, audio };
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
    return { small, overlapping, overflow: document.documentElement.scrollWidth - window.innerWidth };
  });
}

test.describe("room and reading page", () => {
  test("initial room has icon controls, no callout and no modal", async ({ page }, testInfo) => {
    const tracker = collectErrors(page);
    await openScene(page);
    await expect(page.locator(".wordmark")).toContainText("James Palmer");
    await expect(page.locator("#work-link")).toHaveAccessibleName("Work");
    await expect(page.locator(".primary-nav a[aria-label='LinkedIn']")).toHaveAccessibleName("LinkedIn");
    await expect(page.locator("#sound-toggle")).toHaveAccessibleName("Sound on");
    await expect(page.locator("#sound-toggle")).toHaveAttribute("aria-pressed", "true");
    expect((await page.locator(".primary-nav").innerText()).trim()).toBe("");
    await expect(page.locator("#cats-hint")).toHaveCount(0);
    await expect(page.locator("dialog")).toHaveCount(0);
    await expect(page.locator("#stage-world")).toHaveAttribute("data-cats", "peeking");
    await expect(page.locator("#stage-world")).toHaveAttribute("data-theme", "day");
    await expect(page.locator("#stage-world")).toHaveAttribute("data-lights", "off");
    await expect(page.locator("#explore")).toBeVisible();
    await expect(page.locator("#about")).toBeAttached();
    await expect(page.locator("#work")).toBeAttached();
    const imageSource = await page.locator("#scene-base-image").evaluate((image) => image.currentSrc);
    expect(imageSource).toContain("scene-base-");

    const audit = await controlsAudit(page);
    expect(audit.overflow).toBeLessThanOrEqual(0);
    expect(audit.small).toEqual([]);
    expect(audit.overlapping).toEqual([]);
    expect(tracker.analytics).toEqual([]);
    expect(tracker.audio).toEqual([]);
    expect(tracker.missing).toEqual([]);
    expect(tracker.errors).toEqual([]);

    if (isTouch(testInfo.project.name)) {
      await expect(page.locator("#stage-pan")).toBeVisible();
      await expect(page.locator("[data-room-view='sofa']")).toHaveAttribute("aria-current", "true");
    }
  });

  test("Work scrolls to a complete reading section with no modal", async ({ page }, testInfo) => {
    await openScene(page);
    await activate(page, "#work-link", testInfo.project.name);
    await expect(page).toHaveURL(/#work$/);
    await expect(page.locator("#work")).toBeInViewport();
    await expect(page.locator("#work h2")).toHaveText("Work");
    await expect(page.locator(".work-overview .chapter-list a").first()).toContainText("Atlassian");
    await expect(page.locator(".current-tag")).toHaveText("Current");
    await expect(page.locator("dialog")).toHaveCount(0);

    await page.goto("/#atlassian", { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.lounge?.enhanced === true);
    await expect(page).toHaveURL(/#atlassian$/);
    await expect(page.locator("#atlassian h2")).toBeInViewport();
    await expect(page.locator("dialog")).toHaveCount(0);
  });

  test("posters link directly to company pages", async ({ page }) => {
    test.skip(!isChromium(test.info().project.name) || isTouch(test.info().project.name));
    await openScene(page);
    const posters = await page.evaluate(() => [...document.querySelectorAll(".poster-control")].map((link) => ({
      poster: link.dataset.poster,
      href: link.href,
      target: link.target
    })));
    expect(posters).toEqual([
      { poster: "lehman", href: "https://en.wikipedia.org/wiki/Lehman_Brothers", target: "_blank" },
      { poster: "equilend", href: "https://www.equilend.com/", target: "_blank" },
      { poster: "jcdecaux", href: "https://www.jcdecaux.com/", target: "_blank" },
      { poster: "rokt", href: "https://www.rokt.com/", target: "_blank" },
      { poster: "atlassian", href: "https://www.atlassian.com/", target: "_blank" }
    ]);
    await expect(page.locator("dialog")).toHaveCount(0);
  });

  test("James scrolls to About without a modal", async ({ page }) => {
    test.skip(!isChromium(test.info().project.name) || isTouch(test.info().project.name));
    await openScene(page);
    await activate(page, "#james-control", "chromium-desktop");
    await expect(page.locator("#about")).toBeInViewport({ ratio: 0.1 });
    await expect(page.locator("#fallback-about-title")).toBeFocused();
    await expect(page.locator("#about-copy")).toContainText("I grew up in Essex");
    await expect(page.locator("dialog")).toHaveCount(0);
  });
});

test.describe("room interactions", () => {
  test("cats leave, settle, take a scratch and return without flicker crossfades", async ({ page }, testInfo) => {
    test.skip(!isDesktop(testInfo.project.name) && testInfo.project.name !== "chromium-touch");
    await openScene(page);
    const gaitTransition = await page.locator(".gait-a").first().evaluate((element) => getComputedStyle(element).transitionDuration);
    expect(gaitTransition).toBe("0s");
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
    await expect(page.locator("dialog")).toHaveCount(0);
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

  test("lamp and wall switch choose evening with the lamp on", async ({ page }, testInfo) => {
    test.skip(!["chromium-desktop", "firefox-desktop", "webkit-desktop"].includes(testInfo.project.name));
    await openScene(page);
    await expect.poll(async () => state(page)).toMatchObject({ theme: "day", lamp: "off", lights: false });
    await activate(page, "#lamp-control", testInfo.project.name);
    await expect.poll(async () => state(page)).toMatchObject({ theme: "evening", lamp: "warm", lights: true });
    await expect(page.locator("html")).toHaveClass(/theme-evening/);
    await expect(page.locator("#lamp-lights")).toHaveCSS("opacity", "1");
    await expect(page.locator("#lamp-control")).toHaveAttribute("aria-label", "Switch to daylight");

    await activate(page, "#switch-control", testInfo.project.name);
    await expect.poll(async () => state(page)).toMatchObject({ theme: "day", lamp: "off", lights: false });
    await page.evaluate(() => window.lounge.actions.reset());
    await page.waitForTimeout(300);
    await page.evaluate(() => window.lounge.actions.theme("day"));
    await activate(page, "#switch-control", testInfo.project.name);
    await expect.poll(async () => state(page)).toMatchObject({ theme: "evening", lamp: "warm", lights: true });
    await expect(page.locator("dialog")).toHaveCount(0);
  });

  test("sound is on by default but waits for a gesture, then mutes cleanly", async ({ page }, testInfo) => {
    test.skip(!["chromium-desktop", "firefox-desktop", "webkit-desktop"].includes(testInfo.project.name));
    const tracker = collectErrors(page);
    await openScene(page);
    await expect(page.locator("#sound-toggle")).toHaveAccessibleName("Sound on");
    expect(tracker.audio).toEqual([]);
    await activate(page, "#lamp-control", testInfo.project.name);
    await expect.poll(async () => state(page)).toMatchObject({ soundReady: true });
    await expect.poll(async () => (await state(page)).audioActive).toBeGreaterThan(0);
    await activate(page, "#sound-toggle", testInfo.project.name);
    await expect(page.locator("#sound-toggle")).toHaveAccessibleName("Sound off");
    await expect.poll(async () => (await state(page)).audioActive).toBe(0);
  });

  test("padel and globe stay in-room, with no quiz modal", async ({ page }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    await openScene(page);
    await activate(page, "#padel-control", "chromium-desktop");
    await waitForState(page, { ball: "basket" }, 7000);
    await expect(page.locator("#ball-layer")).toBeVisible();
    await activate(page, "#padel-control", "chromium-desktop");
    await waitForState(page, { ball: "basket" }, 7000);
    expect(await page.locator("#ball-layer").count()).toBe(1);

    await activate(page, "#globe-control", "chromium-desktop");
    await expect(page.locator("#globe-note")).toBeVisible({ timeout: 6000 });
    await expect(page.locator("#globe-note")).toContainText("Made in Essex");
    await expect(page.locator("#globe-note a[href*='flagbreaker']")).toBeVisible();
    await expect(page.locator("#quiz-link")).toHaveCount(0);
    await expect(page.locator("dialog")).toHaveCount(0);
  });

  test("drawing, scarf and vacuum have visible actions", async ({ page }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    await openScene(page);
    await activate(page, "#drawing-control", "chromium-desktop");
    await expect(page.locator(".doodle-cats")).toHaveCSS("opacity", "1");
    await activate(page, "#scarf-control", "chromium-desktop");
    await expect(page.locator("#spurs-note")).toBeVisible();
    await expect(page.locator("#spurs-note")).toContainText("Come on you Spurs");
    await page.locator("#spurs-note .note-close").click();
    await expect(page.locator("#spurs-note")).toBeHidden();

    await page.locator("#explore").scrollIntoViewIfNeeded();
    await page.locator("#home-vacuum").click();
    await waitForState(page, { vacuum: true }, 3000);
    await expect(page.locator("#vacuum-layer")).toHaveCSS("opacity", "1");
    await waitForState(page, { vacuum: false }, 7000);
    await expect(page.locator("dialog")).toHaveCount(0);
  });
});

test.describe("persistence and fallbacks", () => {
  test("stable preferences survive reload, and reset clears only this key", async ({ page }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    await openScene(page);
    await activate(page, "#cats-control", "chromium-desktop");
    await waitForState(page, { cats: "settled" }, 9000);
    await activate(page, "#lamp-control", "chromium-desktop");
    await page.waitForTimeout(300);
    await activate(page, "#sound-toggle", "chromium-desktop");
    await page.locator("#explore").scrollIntoViewIfNeeded();
    await page.locator("#shortcuts-toggle").check();
    await page.locator("#explore-pause").click();
    await page.waitForTimeout(250);

    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.lounge?.enhanced === true);
    await expect.poll(async () => state(page)).toMatchObject({
      cats: "settled",
      theme: "evening",
      sound: false,
      shortcuts: true,
      paused: true
    });
    await expect(page.locator("#sound-toggle")).toHaveAccessibleName("Sound off");
    await expect(page.locator("#explore-pause")).toHaveText("Resume motion");

    await page.evaluate(() => localStorage.setItem("unrelated.key", "keep"));
    await page.locator("#explore").scrollIntoViewIfNeeded();
    await page.locator("#explore-reset").click();
    await expect.poll(async () => state(page)).toMatchObject({
      cats: "peeking",
      themeSetting: "auto",
      sound: true,
      shortcuts: false,
      paused: false
    });
    await expect(page.locator("#sound-toggle")).toHaveAccessibleName("Sound on");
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

  test("failed artwork keeps the reading page instead of an empty room", async ({ browser }) => {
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
    await expect(page.locator(".explore-section")).toBeHidden();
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
    await activate(page, "#padel-control", "chromium-desktop");
    await expect(page.locator("#stage-world")).toHaveAttribute("data-ball", "basket");
    await activate(page, "#globe-control", "chromium-desktop");
    await expect(page.locator("#globe-note")).toBeVisible();
    await context.close();
  });

  test("December window lights follow Sydney month and can be hidden", async ({ page }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    await openScene(page, "/?time=evening&month=12&cats=peeking&sound=off");
    await expect(page.locator("#string-lights")).toHaveCSS("opacity", "0.92");
    await page.locator("#explore").scrollIntoViewIfNeeded();
    await expect(page.locator("#season-block")).toBeVisible();
    await expect(page.locator("#season-switch")).toHaveAttribute("aria-checked", "true");
    await page.locator("#season-switch").click();
    await expect(page.locator("#season-switch")).toHaveAttribute("aria-checked", "false");
    await expect(page.locator("#string-lights")).toHaveCSS("opacity", "0");

    await page.reload({ waitUntil: "networkidle" });
    await page.waitForFunction(() => window.lounge?.enhanced === true);
    await expect(page.locator("#string-lights")).toHaveCSS("opacity", "0");

    await page.goto("/?time=day&month=1&cats=peeking&sound=off", { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.lounge?.enhanced === true);
    await page.locator("#explore").scrollIntoViewIfNeeded();
    await expect(page.locator("#season-block")).toBeHidden();
  });

  test("Reset during the cat sequence returns to a safe composed state", async ({ page }) => {
    test.skip(test.info().project.name !== "chromium-desktop");
    await openScene(page);
    await activate(page, "#cats-control", "chromium-desktop");
    await expect.poll(async () => state(page)).toMatchObject({ catSurface: "leaving" });
    await page.locator("#explore").scrollIntoViewIfNeeded();
    await page.locator("#explore-reset").click();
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
    await page.locator("#padel-control").focus();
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
      expect(await page.locator("dialog").count()).toBe(0);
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
