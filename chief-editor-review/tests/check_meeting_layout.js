#!/usr/bin/env node
// Render the shared template styles against anonymous rankings and topic briefs.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const template = fs.readFileSync(path.join(root, "assets/chief-editor-report-template.html"), "utf8");
const styles = template.match(/<style>[\s\S]*?<\/style>/)[0];
const fixture = fs.readFileSync(path.join(__dirname, "fixtures/evidence.svg")).toString("base64");
const img = '<img alt="Sample post" src="data:image/svg+xml;base64,' + fixture + '">';

function rankGroup(title) {
  const posts = [1, 2, 3].map(n => `<article class="evidence">
    <a href="#post-${n}" class="evidence-media">${img}</a>
    <div class="evidence-body"><b>${n} interactions</b>
    <a class="evidence-title" href="#post-${n}">Example post with a long original title</a></div>
    </article>`).join("");
  return `<div><h3>${title}</h3><div class="rank-posts">${posts}</div></div>`;
}
function briefs(count) {
  return Array.from({length: count}, (_, i) => `<article class="card">
    <h3>Topic ${i + 1}</h3><p>A complete proposed execution.</p>
    <div class="brief-reference"><a href="#example">${img}</a>
    <div><b>18 interactions</b><a class="evidence-title" href="#example">參考原帖</a></div></div>
    </article>`).join("");
}
async function rowSizes(locator) {
  return locator.evaluateAll(cards => {
    const rows = new Map();
    for (const card of cards) {
      const top = Math.round(card.getBoundingClientRect().top);
      rows.set(top, (rows.get(top) || 0) + 1);
    }
    return [...rows.values()];
  });
}
async function main() {
  const macChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  const executablePath = process.env.CHROME_EXECUTABLE || (fs.existsSync(macChrome) ? macChrome : undefined);
  const browser = await chromium.launch({executablePath});
  try {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">${styles}<main>
      <div class="rank-pair">${rankGroup("Top 3")}${rankGroup("Bottom 3")}</div>
      <div class="topic-brief-grid">${briefs(8)}</div></main>`);
    for (const [width, ranks, topics] of [
      [1440, [6], [4, 4]], [1024, [6], [4, 4]],
      [768, [3, 3], [2, 2, 2, 2]], [390, [3, 3], Array(8).fill(1)],
    ]) {
      await page.setViewportSize({width, height: 900});
      assert.deepEqual(await rowSizes(page.locator(".rank-posts article")), ranks);
      assert.deepEqual(await rowSizes(page.locator(".topic-brief-grid article")), topics);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.ok(await page.locator("img").evaluateAll(images =>
        images.every(image => image.naturalWidth && getComputedStyle(image).objectFit === "contain")));
    }
    await page.setViewportSize({width: 1440, height: 900});
    await page.locator(".topic-brief-grid").evaluate((grid, markup) => {grid.innerHTML = markup;}, briefs(5));
    assert.deepEqual(await rowSizes(page.locator(".topic-brief-grid article")), [4, 1]);
    await page.evaluate(() => {document.body.dataset.reader = "focus";});
    const sizes = await page.locator(".topic-brief-grid").evaluate(grid =>
      [grid.clientWidth, grid.firstElementChild.getBoundingClientRect().width]);
    assert.ok(Math.abs(sizes[0] - sizes[1]) <= 1, "Presentation should use the full content width");
    console.log("PASS: six ranked posts, responsive four-column briefs, partial rows and presentation width");
  } finally {
    await browser.close();
  }
}
main().catch(error => {console.error(error); process.exitCode = 1;});
