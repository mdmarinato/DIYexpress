# Browser access and recovery

DIYexpress uses one isolated browser session and one serial queue. A task reads up to three result pages by following visible Next controls. Each page contributes up to three distinct candidate listings per SKU target. Two terms with the same normalized search URL and SKU signature share one discovery task. Different SKU signatures can require separate inspections of one listing.

## Recovery behavior

- Complete CAPTCHA, robot checks or sign-in yourself in the managed Chrome window. Select Resume only after the store has accepted the check. Destination confirmation is a separate step.
- A missing page, including a recognized localized 404 heading on an HTTP 200 response, fails the task once. Other queries can proceed. Failed refreshes retain history and do not enqueue stale cards from the failed query.
- Main-frame denials, unusual traffic and store HTTP 429 responses halt the queue. This includes 429 on store fetch and XHR traffic initiated by the page. The observer reads status and origin without logging headers, URLs, cookies or bodies. It initiates no network requests. Never close a warning to automate further navigation.
- Wait for the marketplace to restore access, then explicitly confirm recovery. Re-enter the postal code if needed. A blocked checkpoint survives restart. A country change invalidates mismatched observations for scheduling purposes.
- A previously observed canonical Next link can be restored from the query and page number alone. Only pages 2 and 3 qualify. The checkpoint stores collected cards without retaining opaque pagination URLs or session tokens. JavaScript-only controls and links with additional parameters require reopening the unfinished query to find visible controls again. Completed tasks in the same scope stay in the checkpoint.
- Progress JSON is written atomically at intermediate page checkpoints. The offline HTML refreshes at task completion or interruption. The default delay between tasks is 1.4 seconds. Generic read errors allow at most one retry. Store denials and missing pages never trigger automatic retries.

## Open-source review

| Project and inspected revision | License | Assessment |
| --- | --- | --- |
| [Playwright network events](https://github.com/microsoft/playwright/blob/39fbf06a2696f194d06ffa611b2d990293d43445/docs/src/network.md) | Apache-2.0 | The existing Playwright Core dependency supports passive response notifications, visible locators and controlled test fixtures. Retained. |
| [Puppeteer](https://github.com/puppeteer/puppeteer/blob/58e9f614bb3ebd8219d2df925a459456484f6cf6/README.md) | Apache-2.0 | DevTools Protocol and WebDriver BiDi are viable alternatives. A second browser stack would duplicate the managed-session lifecycle. |
| [Selenium](https://github.com/SeleniumHQ/selenium/blob/5e2b6414999af963505e3d98b86acb3a231312e9/README.md) | Apache-2.0 | W3C WebDriver could control browsers with another driver setup. It would require changing the existing locator and recovery tests. |
| [p-queue](https://github.com/sindresorhus/p-queue/blob/7f272ab5ff2254c0dc2537b7977e88ede1cd55e8/readme.md) | MIT | Queue concurrency and interval limits are useful. The ESM-only package adds a module boundary to the CommonJS collector and does not provide application checkpoints. |

No new third-party code, proxy, paid service or automated challenge solver is used. The app makes no direct requests to AliExpress product APIs. Follow the store's terms and stop whenever access is restricted.

## Reproduce locally

From `src`, set `CHROME_PATH` to a test Chromium executable and run `node --test recovery-checkpoint.test.cjs crawler.test.cjs destination-resume.test.cjs market-locale.test.cjs quality-crawler.test.cjs`. The tests use synthetic pages and controlled readers. In the page-two denial fixture the observed sequence is 1, 2, then 2 after explicit recovery. No live AliExpress response, real destination or market price is established by these tests.
