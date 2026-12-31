"""Chromium smoke test of the built standalone app and ephemeral PostgreSQL.
No external sites, APIs, credentials or actual learners are used."""
import os
import subprocess
import time
import urllib.error
import urllib.request
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:3210"
API = BASE + "/api/family"
if os.environ.get("CI") != "true" or os.environ.get("LINDA_E2E_DISPOSABLE") != "true":
    raise RuntimeError("Run only against the disposable CI service")

def wait_server():
    for _ in range(80):
        try:
            urllib.request.urlopen(BASE + "/account", timeout=1).close()
            return
        except (OSError, urllib.error.URLError):
            time.sleep(0.25)
    raise RuntimeError("Built Node application did not start")

def isolated(browser, mobile=False):
    options = {"viewport": {"width": 390, "height": 844}, "is_mobile": True, "has_touch": True} if mobile else {"viewport": {"width": 1280, "height": 900}}
    context = browser.new_context(**options)
    context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(BASE + "/") else route.abort())
    page = context.new_page()
    page.goto(BASE + "/account")
    expect(page.get_by_role("heading", name="تسجيل الدخول")).to_be_visible()
    return context, page

def login(page, username, password):
    page.locator('input[name="username"]').fill(username)
    page.locator('input[name="password"]').fill(password)
    page.get_by_role("button", name="دخول", exact=True).click()

def create_child(page, username, nickname, password):
    expect(page.get_by_role("heading", name="إضافة حساب للطفل")).to_be_visible()
    page.locator('input[name="nickname"]').fill(nickname)
    page.locator('input[name="username"]').fill(username)
    page.locator('input[name="password"]').fill(password)
    page.locator('select[name="level"]').select_option("primary")
    page.get_by_role("button", name="إنشاء الحساب").click()
    expect(page.get_by_role("button", name=nickname, exact=False)).to_be_visible()
    data = page.request.get(API + "/children")
    assert data.status == 200
    children = data.json()["children"]
    assert len(children) == 1 and children[0]["username"] == username
    return children[0]["id"]

def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        a, pa = isolated(browser)
        b, pb = isolated(browser)
        child, pc = isolated(browser, mobile=True)
        other_child, po = isolated(browser)
        assert pa.request.get(API + "/children").status == 401
        login(pa, "guardian_alpha", "synthetic-guardian-a")
        aid = create_child(pa, "learner_alpha", "Synthetic learner A", "synthetic-learner-a")
        login(pb, "guardian_beta", "synthetic-guardian-b")
        bid = create_child(pb, "learner_beta", "Synthetic learner B", "synthetic-learner-b")
        assert aid != bid
        assert pa.request.get(API + f"/children/{bid}/progress").status == 404
        assert pa.request.post(API + "/logout", data={}, headers={"Origin": "https://untrusted.invalid"}).status == 403
        assert "password_hash" not in pa.request.get(API + "/session").json()["account"]
        cookies = [c for c in a.cookies() if c["name"] == "linda_family_session"]
        assert len(cookies) == 1 and cookies[0]["httpOnly"] and cookies[0]["sameSite"] == "Strict"
        login(pc, "learner_alpha", "synthetic-learner-a")
        expect(pc.get_by_role("heading", name="الدروس التجريبية")).to_be_visible()
        assert pc.request.get(API + "/children").status == 403
        catalog = pc.request.get(API + "/catalog").json()["lessons"]
        assert len(catalog) == 6 and all("correct" not in q for item in catalog for q in item["questions"])
        pc.get_by_role("button", name="الرياضيات: الأعداد", exact=True).last.click()
        pc.get_by_role("radio", name="12", exact=True).check()
        pc.get_by_role("radio", name="14", exact=True).check()
        expect(pc.get_by_role("button", name="تسليم الإجابات")).to_be_enabled()
        with pc.expect_response(lambda response: response.url == API + "/attempts" and response.status == 201) as captured:
            pc.get_by_role("button", name="تسليم الإجابات").click()
        first = captured.value.json()["record"]
        expect(pc.get_by_text("نتيجتك: 2 من 2")).to_be_visible()
        replay = pc.request.post(API + "/attempts", headers={"Origin": BASE}, data={"attemptId": first["attempt_id"], "lessonId": "math-v1", "answers": [0, 0]})
        assert replay.status == 200 and replay.json()["replayed"] is True and replay.json()["record"]["correct"] == 2
        pc.reload()
        expect(pc.get_by_role("heading", name="تقدمي الدراسي")).to_be_visible()
        progress = pc.request.get(API + "/progress").json()["progress"]
        assert len(progress) == 1 and progress[0]["attempts"] == 1 and progress[0]["best_correct"] == 2
        assert pb.request.get(API + f"/children/{aid}/progress").status == 404
        pa.reload()
        expect(pa.get_by_role("button", name="Synthetic learner A", exact=False)).to_be_visible()
        pa.get_by_role("button", name="Synthetic learner A", exact=False).click()
        expect(pa.get_by_role("heading", name="أفضل النتائج لكل درس")).to_be_visible()
        expect(pa.get_by_text("2/2 · 1", exact=True)).to_be_visible()
        login(po, "learner_beta", "synthetic-learner-b")
        expect(po.get_by_role("heading", name="الدروس التجريبية")).to_be_visible()
        assert po.request.get(API + "/progress").json()["progress"] == []
        pc.get_by_role("button", name="خروج", exact=True).click()
        expect(pc.get_by_role("heading", name="تسجيل الدخول")).to_be_visible()
        assert pc.request.get(API + "/session").status == 401
        for context in [a, b, child, other_child]:
            context.close()
        browser.close()
        print("Browser E2E passed: desktop/mobile login, two families, server grading, replay, persistence, isolation, origin protection and logout.")

if __name__ == "__main__":
    env = {**os.environ, "NODE_ENV": "production", "PORT": "3210",
           "FAMILY_ACCOUNTS_ENABLED": "true", "FAMILY_ALLOW_INSECURE_LOCAL": "true",
           "FAMILY_ORIGIN": BASE, "TUTOR_REMOTE_ENABLED": "false",
           "DATABASE_URL": "postgresql://linda_app:e2e-runtime-only@127.0.0.1:5432/linda_e2e"}
    server = subprocess.Popen(["node", "dist/index.js"], env=env)
    try:
        wait_server()
        run()
    finally:
        server.terminate()
        try:
            server.wait(timeout=10)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait()
