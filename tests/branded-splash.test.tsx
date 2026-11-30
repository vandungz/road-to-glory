import assert from "node:assert/strict";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { BrandedSplash } from "../components/shared/BrandedSplash";
import vi from "../i18n/messages/vi.json";
import en from "../i18n/messages/en.json";

for (const [locale, messages] of [["vi", vi], ["en", en]] as const) {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} timeZone="UTC" messages={messages}>
      <BrandedSplash />
    </NextIntlClientProvider>,
  );
  assert.match(html, /<img[^>]*src="\/icon\.svg"/);
  assert.match(html, /width="88" height="88"/);
  assert.match(html, /alt=""/);
  assert.doesNotMatch(html, /loading="lazy"|>RTG</);
  assert.match(html, /Road to Glory/);
  assert.match(html, /role="status"/);
  assert.ok(html.includes(messages.ui.loadingPage));
}
console.log("Branded splash: shared brand icon, reserved dimensions, eager loading and VI/EN status passed.");
