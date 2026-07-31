"""Tests the FeatureShowcase component that could not be covered by unit tests
(React 18/19 monorepo conflict blocks jsdom rendering). Verifies the NN/g-grounded
design constraints actually hold in a real browser."""
from playwright.sync_api import sync_playwright

results = []


def check(name, condition, detail=""):
    results.append((name, bool(condition), detail))
    print(f"{'PASS' if condition else 'FAIL'}: {name}" + (f"  [{detail}]" if detail else ""))


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page()

    console_errors = []
    page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: console_errors.append(f"PAGEERROR: {e}"))

    page.goto("http://localhost:3000/")
    page.wait_for_load_state("networkidle")

    # --- Landing page basics ---
    check("Landing page has hero heading", page.locator("h1").count() > 0)
    check("Primary CTA present", page.get_by_role("link", name="Start Free — No Credit Card").count() > 0)

    # --- FeatureShowcase: structure ---
    showcase = page.locator('[aria-roledescription="carousel"]')
    check("Showcase region rendered", showcase.count() == 1)

    tablist = page.get_by_role("tablist")
    check("Has tablist", tablist.count() == 1)

    tabs = page.get_by_role("tab")
    check("Has 3 tabs", tabs.count() == 3, f"found {tabs.count()}")

    # --- ARIA contract ---
    first_selected = tabs.nth(0).get_attribute("aria-selected")
    second_selected = tabs.nth(1).get_attribute("aria-selected")
    check("First tab aria-selected=true", first_selected == "true", f"got {first_selected}")
    check("Second tab aria-selected=false", second_selected == "false", f"got {second_selected}")

    # roving tabindex
    check("Active tab tabindex=0", tabs.nth(0).get_attribute("tabindex") == "0")
    check("Inactive tab tabindex=-1", tabs.nth(1).get_attribute("tabindex") == "-1")

    panel = page.get_by_role("tabpanel")
    check("Tabpanel present", panel.count() == 1)
    check("Panel labelled by active tab",
          panel.get_attribute("aria-labelledby") == "showcase-tab-analysis",
          panel.get_attribute("aria-labelledby"))

    # --- Content of first slide ---
    check("Slide 1 title visible", page.get_by_role("heading", name="Know exactly where you stand").is_visible())

    # --- Click to switch tabs ---
    tabs.nth(1).click()
    page.wait_for_timeout(300)
    check("Click switches to slide 2", page.get_by_role("heading", name="900+ questions, scheduled to stick").is_visible())
    check("Slide 1 content gone after switch",
          page.get_by_role("heading", name="Know exactly where you stand").count() == 0)
    check("aria-selected moved to tab 2", tabs.nth(1).get_attribute("aria-selected") == "true")

    # --- Keyboard navigation (ArrowRight/ArrowLeft) ---
    tabs.nth(1).focus()
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(300)
    check("ArrowRight advances to slide 3",
          page.get_by_role("heading", name="Face the whole panel, not just one bot").is_visible())

    page.keyboard.press("ArrowRight")  # wrap-around
    page.wait_for_timeout(300)
    check("ArrowRight wraps from last to first",
          page.get_by_role("heading", name="Know exactly where you stand").is_visible())

    page.keyboard.press("ArrowLeft")  # wrap backwards
    page.wait_for_timeout(300)
    check("ArrowLeft wraps from first to last",
          page.get_by_role("heading", name="Face the whole panel, not just one bot").is_visible())

    # --- NO AUTOPLAY (the core NN/g-driven design decision) ---
    tabs.nth(0).click()
    page.wait_for_timeout(300)
    before = page.get_by_role("heading", name="Know exactly where you stand").is_visible()
    page.wait_for_timeout(12000)  # far longer than any reasonable autoplay interval
    after = page.get_by_role("heading", name="Know exactly where you stand").is_visible()
    check("Does NOT auto-advance after 12s (NN/g)", before and after)

    # --- Live region for screen readers ---
    live = page.locator('[aria-live="polite"]')
    check("Has aria-live status region", live.count() >= 1)

    # --- Console cleanliness ---
    real_errors = [e for e in console_errors if "favicon" not in e.lower()]
    check("No console/page errors on landing", len(real_errors) == 0, str(real_errors[:3]))

    page.screenshot(path="/tmp/landing.png", full_page=True)
    browser.close()

passed = sum(1 for _, ok, _ in results if ok)
print(f"\n{'='*60}\nSHOWCASE: {passed}/{len(results)} passed")
for name, ok, detail in results:
    if not ok:
        print(f"  FAILED: {name}  {detail}")
