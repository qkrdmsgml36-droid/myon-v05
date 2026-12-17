"""End-to-end check of the MYON web build in all four languages.

Runs the PWA served from a local HTTP server at a 390x844 mobile viewport and
verifies: language switching EN/KO/JA/ZH, the chosen language surviving a reload,
a symptom entry saving and surviving a reload, and zero console errors.

Usage: python3 tools/i18n-e2e.py http://127.0.0.1:8765/myon-v05/app/ <out-dir>
"""

import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765/myon-v05/app/"
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "browser")
OUT.mkdir(parents=True, exist_ok=True)

MOBILE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)

# A phrase that only exists in one language's dictionary, used to prove the UI switched.
EXPECT = {
    "en": ["Today’s care", "Home"],
    "ko": ["오늘의 케어", "홈"],
    "ja": ["今日のケア", "ホーム"],
    "zh": ["今日关怀", "首页"],
}

results = []


def check(name, ok, detail=""):
    results.append({"name": name, "ok": bool(ok), "detail": str(detail)})
    # Written after every step so a crash still leaves the checks that ran.
    (OUT / "results.json").write_text(
        json.dumps({"checks": results}, ensure_ascii=False, indent=2), encoding="utf-8"
    )


def goto_home(page):
    page.get_by_role("tab").nth(0).click()
    page.wait_for_timeout(350)


def set_language(page, index):
    page.get_by_role("tab").nth(5).click()
    page.wait_for_timeout(350)
    page.get_by_role("radio").nth(index).click()
    page.wait_for_timeout(450)


def body_text(page):
    return page.inner_text("body")


def scroll_down(page, amount=1600):
    """Scroll the sheet/screen: react-native-web needs a wheel event over the list."""
    page.mouse.move(195, 500)
    page.mouse.wheel(0, amount)
    page.wait_for_timeout(350)


def click_button(page, name, exact=True):
    """Click a button that may sit below the fold inside a ScrollView."""
    target = page.get_by_role("button", name=name, exact=exact).last
    for attempt in range(6):
        try:
            target.click(timeout=2500)
            return True
        except Exception:
            scroll_down(page, 900)
    target.evaluate("el => el.click()")
    return True


with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(**MOBILE, locale="en-US")
    page = ctx.new_page()
    console_errors = []
    page.on("console", lambda m: console_errors.append(f"{m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: console_errors.append(f"pageerror: {e}"))

    page.goto(URL, wait_until="networkidle")
    page.wait_for_timeout(1200)
    page.get_by_role("tab").first.wait_for(timeout=15000)
    check("app boots", page.get_by_role("tab").count() == 6, f"{page.get_by_role('tab').count()} tabs")

    # --- English (default on a fresh profile) --------------------------------
    text = body_text(page)
    check("EN home text", all(s in text for s in EXPECT["en"]), text[:80].replace("\n", " / "))
    page.screenshot(path=str(OUT / "myon-en-home-390x844.png"))

    # --- Japanese ------------------------------------------------------------
    set_language(page, 3)
    goto_home(page)
    text = body_text(page)
    check("JA home text", all(s in text for s in EXPECT["ja"]), text[:90].replace("\n", " / "))
    check("JA is not Korean/English", "오늘의 케어" not in text and "Today’s care" not in text)
    page.screenshot(path=str(OUT / "myon-ja-home-390x844.png"))
    page.get_by_role("tab").nth(2).click()
    page.wait_for_timeout(450)
    ja_symptoms = body_text(page)
    check("JA symptom screen", "更年期の症状" in ja_symptoms, ja_symptoms[:70].replace("\n", " / "))
    page.screenshot(path=str(OUT / "myon-ja-symptoms-390x844.png"))
    page.get_by_role("tab").nth(4).click()
    page.wait_for_timeout(450)
    check("JA daily screen", "今日のわたし" in body_text(page))
    page.screenshot(path=str(OUT / "myon-ja-daily-390x844.png"))
    page.get_by_role("tab").nth(1).click()
    page.wait_for_timeout(450)
    check("JA care screen", "一緒に呼吸しましょう" in body_text(page))
    page.screenshot(path=str(OUT / "myon-ja-care-390x844.png"))

    # --- Chinese ------------------------------------------------------------
    set_language(page, 4)
    goto_home(page)
    text = body_text(page)
    check("ZH home text", all(s in text for s in EXPECT["zh"]), text[:90].replace("\n", " / "))
    page.screenshot(path=str(OUT / "myon-zh-home-390x844.png"))
    page.get_by_role("tab").nth(2).click()
    page.wait_for_timeout(450)
    check("ZH symptom screen", "更年期症状" in body_text(page))
    page.screenshot(path=str(OUT / "myon-zh-symptoms-390x844.png"))

    # --- language survives a reload -----------------------------------------
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(1200)
    page.get_by_role("tab").first.wait_for(timeout=15000)
    text = body_text(page)
    check("ZH language survives reload", all(s in text for s in EXPECT["zh"]), text[:90].replace("\n", " / "))
    stored = page.evaluate("() => { const o = {}; for (let i = 0; i < localStorage.length; i += 1) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; }")
    app_key = next((k for k in stored if "mayon_native_v1" in k and not k.endswith(".bak")), None)
    payload = json.loads(stored[app_key]) if app_key else {}
    check("locale stored on device", payload.get("settings", {}).get("locale") == "zh", f"{app_key} → {payload.get('settings', {}).get('locale')}")

    # --- KO and EN still switch ---------------------------------------------
    set_language(page, 2)
    goto_home(page)
    text = body_text(page)
    check("KO home text", all(s in text for s in EXPECT["ko"]), text[:90].replace("\n", " / "))
    page.screenshot(path=str(OUT / "myon-ko-home-390x844.png"))

    set_language(page, 1)
    goto_home(page)
    text = body_text(page)
    check("EN home text after switching back", all(s in text for s in EXPECT["en"]), text[:90].replace("\n", " / "))

    # --- symptom entry saves and survives a reload (in Japanese) ------------
    set_language(page, 3)
    page.get_by_role("tab").nth(2).click()
    page.wait_for_timeout(500)
    page.get_by_role("button", name="症状を記録").first.click()
    page.wait_for_timeout(600)
    page.get_by_text("ほてり（のぼせ）", exact=True).first.click()
    page.wait_for_timeout(200)
    click_button(page, "保存")
    page.wait_for_timeout(800)
    before = body_text(page)
    check("JA entry saved", "ほてり（のぼせ）" in before)
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(1500)
    page.get_by_role("tab").first.wait_for(timeout=15000)
    page.get_by_role("tab").nth(2).click()
    page.wait_for_timeout(600)
    after = body_text(page)
    check("JA entry survives reload", "ほてり（のぼせ）" in after)
    stored = page.evaluate("() => { const o = {}; for (let i = 0; i < localStorage.length; i += 1) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; }")
    payload = json.loads(stored[app_key]) if app_key else {}
    check("symptom log persisted", len(payload.get("symptomLogs", [])) >= 1, f"{len(payload.get('symptomLogs', []))} log(s)")
    check("locale still ja after reload", payload.get("settings", {}).get("locale") == "ja", payload.get("settings", {}).get("locale"))
    page.screenshot(path=str(OUT / "myon-ja-symptom-saved-390x844.png"))

    # --- ZH record + report preview (same stored data, Chinese UI) ----------
    set_language(page, 4)
    page.get_by_role("tab").nth(2).click()
    page.wait_for_timeout(500)
    zh_symptom_text = body_text(page)
    check("ZH shows the same record", "潮热" in zh_symptom_text, zh_symptom_text[:60].replace("\n", " / "))
    page.screenshot(path=str(OUT / "myon-zh-symptom-saved-390x844.png"))

    check("console errors: none", len(console_errors) == 0, " | ".join(console_errors[:5]))

    ctx.close()
    browser.close()

failed = [r for r in results if not r["ok"]]
print(json.dumps({"passed": len(results) - len(failed), "failed": len(failed), "checks": results}, ensure_ascii=False, indent=2))
sys.exit(1 if failed else 0)
