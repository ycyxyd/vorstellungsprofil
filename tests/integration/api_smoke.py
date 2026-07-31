"""API-level tests against the running backend, focused on endpoints added in
Phase 0-3 that have no existing E2E coverage."""
import json
import time
import urllib.error
import urllib.request

BASE = "http://localhost:4000"
results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(f"{'PASS' if cond else 'FAIL'}: {name}" + (f"  [{detail}]" if detail else ""))


def req(method, path, body=None, token=None, extra_headers=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if extra_headers:
        headers.update(extra_headers)
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(f"{BASE}{path}", data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.status, json.loads(raw or "{}")
        except json.JSONDecodeError:
            return e.status, {"raw": raw}
    except Exception as e:
        return 0, {"error": str(e)}


print("=== AUTH ===")
email = f"apitest_{int(time.time()*1000)}@e2e.test"
status, body = req("POST", "/api/auth/register",
                   {"email": email, "password": "Test1234!", "name": "API Test", "language": "en"})
check("Register returns 200 + token", status == 200 and "token" in body, f"status={status}")
token = body.get("token")

status, _ = req("POST", "/api/auth/register",
                {"email": email, "password": "Test1234!", "name": "Dup", "language": "en"})
check("Duplicate email rejected with 409", status == 409, f"status={status}")

status, _ = req("POST", "/api/auth/register",
                {"email": f"weak_{int(time.time())}@e2e.test", "password": "short", "name": "X", "language": "en"})
check("Password <8 chars rejected with 400", status == 400, f"status={status}")

status, _ = req("POST", "/api/auth/login", {"email": email, "password": "WrongPassword!"})
check("Wrong password rejected with 401", status == 401, f"status={status}")

status, body = req("GET", "/api/auth/me", token=token)
check("GET /me with token works", status == 200 and body.get("email") == email, f"status={status}")

status, _ = req("GET", "/api/auth/me")
check("GET /me without token is 401", status == 401, f"status={status}")

print("\n=== AUTH GUARDS on protected routes ===")
for path in ["/api/profile", "/api/jobs", "/api/quiz/questions", "/api/interviews"]:
    status, _ = req("GET", path)
    check(f"Unauthed {path} rejected", status == 401, f"status={status}")

print("\n=== NOTIFICATIONS (Phase 2) ===")
status, body = req("GET", "/api/notifications/vapid-public-key")
# VAPID is intentionally unconfigured in dev -> must 503 with guidance, never a fake key
check("VAPID key endpoint 503s when unconfigured", status == 503, f"status={status}")
check("VAPID 503 includes setup guidance",
      "generate-vapid-keys" in json.dumps(body), json.dumps(body)[:120])

status, body = req("POST", "/api/notifications/subscribe",
                   {"platform": "expo", "token": "ExponentPushToken[test-xxxxxxxxxxxxxxxxxx]"}, token=token)
check("Expo push subscribe succeeds", status in (200, 201), f"status={status}")

# Idempotency: same token again must not create a duplicate row
status2, _ = req("POST", "/api/notifications/subscribe",
                 {"platform": "expo", "token": "ExponentPushToken[test-xxxxxxxxxxxxxxxxxx]"}, token=token)
check("Re-subscribing same token is idempotent", status2 == 200, f"status={status2}")

status, body = req("GET", "/api/notifications/status", token=token)
subs = body.get("subscriptions", [])
check("Status lists exactly 1 subscription (no dupes)", status == 200 and len(subs) == 1,
      f"count={len(subs)}")
check("Status reports webPushConfigured=false", body.get("webPushConfigured") is False)

status, _ = req("POST", "/api/notifications/subscribe",
                {"platform": "web", "subscription": {"endpoint": "https://x.example/1",
                                                     "keys": {"p256dh": "a", "auth": "b"}}}, token=token)
check("Web subscribe 503s while VAPID unconfigured", status == 503, f"status={status}")

status, _ = req("POST", "/api/notifications/subscribe", {"platform": "expo", "token": "t"})
check("Subscribe requires auth", status == 401, f"status={status}")

status, _ = req("POST", "/api/notifications/subscribe", {"platform": "bogus"}, token=token)
check("Invalid platform rejected with 400", status == 400, f"status={status}")

# Cron endpoint must refuse to run without the shared secret configured
status, body = req("POST", "/api/notifications/run-due-reviews")
check("Cron endpoint disabled without secret (503)", status == 503, f"status={status}")
check("Cron accepts empty JSON body from schedulers", status != 400, f"status={status}")

status, _ = req("POST", "/api/notifications/run-due-reviews",
                extra_headers={"Authorization": "Bearer wrong-secret"})
check("Cron endpoint rejects wrong secret", status in (401, 503), f"status={status}")

status, _ = req("POST", "/api/notifications/unsubscribe",
                {"token": "ExponentPushToken[test-xxxxxxxxxxxxxxxxxx]"}, token=token)
check("Unsubscribe succeeds", status == 200, f"status={status}")

status, body = req("GET", "/api/notifications/status", token=token)
check("Subscription removed after unsubscribe", len(body.get("subscriptions", [])) == 0,
      f"count={len(body.get('subscriptions', []))}")

status, _ = req("POST", "/api/notifications/unsubscribe", {}, token=token)
check("Unsubscribe with no identifier is 400", status == 400, f"status={status}")

print("\n=== PROFILE ===")
status, body = req("POST", "/api/profile/resume", {"resumeText": ""}, token=token)
check("Empty resume text rejected", status == 400, f"status={status}")

status, body = req("PUT", "/api/profile", {"linkedinUrl": "https://linkedin.com/in/test"}, token=token)
check("Profile update works", status == 200, f"status={status}")

status, body = req("GET", "/api/profile", token=token)
check("Profile persisted linkedinUrl",
      body.get("linkedinUrl") == "https://linkedin.com/in/test", str(body.get("linkedinUrl")))
check("parsedSkills deserialized to array", isinstance(body.get("parsedSkills"), list),
      type(body.get("parsedSkills")).__name__)

status, _ = req("POST", "/api/profile/import-url", {"url": "not-a-url"}, token=token)
check("Invalid import URL rejected with 400", status == 400, f"status={status}")

print("\n=== JOBS ===")
status, _ = req("POST", "/api/jobs", {"title": "X"}, token=token)
check("Job missing required fields rejected with 400", status == 400, f"status={status}")

status, job = req("POST", "/api/jobs", {
    "title": "Senior Backend Engineer",
    "domain": "software_engineering",
    "description": "We need a backend engineer with strong TypeScript and PostgreSQL experience building APIs.",
    "requirements": ["5 years TypeScript", "PostgreSQL experience"],
    "companyName": "TestCorp",
}, token=token)
check("Job creation succeeds", status == 201, f"status={status}")
job_id = job.get("id")
check("Job requirements returned as array", isinstance(job.get("requirements"), list),
      type(job.get("requirements")).__name__)

status, body = req("GET", f"/api/jobs/{job_id}", token=token)
check("Job fetch by id works", status == 200 and body.get("id") == job_id, f"status={status}")

status, _ = req("GET", "/api/jobs/nonexistent-id-12345", token=token)
check("Unknown job id returns 404", status == 404, f"status={status}")

print("\n=== QUIZ (incl. spaced repetition) ===")
status, body = req("GET", "/api/quiz/questions?limit=5", token=token)
check("Quiz questions endpoint works", status == 200, f"status={status}")
check("Free tier flagged as limited", body.get("isLimited") is True, str(body.get("isLimited")))
check("Free limit is 100", body.get("freeLimit") == 100, str(body.get("freeLimit")))

status, body = req("POST", "/api/quiz/sessions", {"mode": "random", "count": 5}, token=token)
# Seeded public questions may or may not exist; both outcomes are valid, but must not 500
check("Quiz session creation does not error", status in (201, 400), f"status={status}")
if status == 201:
    check("Session returns questionIds array", isinstance(body.get("questionIds"), list))
else:
    check("Empty question bank returns clear message",
          "questions available" in json.dumps(body).lower(), json.dumps(body)[:100])

print("\n=== INTERVIEWS ===")
status, _ = req("POST", "/api/interviews", {
    "jobTargetId": job_id, "title": "T", "rounds": ["behavioral"],
    "interviewers": [], "language": "en",
}, token=token)
check("Interview with no interviewers rejected with 400", status == 400, f"status={status}")

status, body = req("POST", "/api/interviews", {
    "jobTargetId": "bogus-job-id", "title": "T", "rounds": ["behavioral"],
    "interviewers": [{"role": "hr", "name": "Sarah"}], "language": "en",
}, token=token)
check("Interview with bogus job target returns 404", status == 404, f"status={status}")

status, sess = req("POST", "/api/interviews", {
    "jobTargetId": job_id, "title": "Test Interview", "rounds": ["behavioral"],
    "interviewers": [{"role": "hr", "name": "Sarah"}], "language": "en",
    "durationMinutesPerRound": 30, "agenda": ["self_intro"],
}, token=token)
check("Interview session created", status == 201, f"status={status}")
sess_id = sess.get("id")

# Free tier = 1 interview/week; the second must be blocked
status, body = req("POST", "/api/interviews", {
    "jobTargetId": job_id, "title": "Second", "rounds": ["behavioral"],
    "interviewers": [{"role": "hr", "name": "Sarah"}], "language": "en",
}, token=token)
check("Free tier blocks 2nd interview this week (403)", status == 403, f"status={status}")
check("403 response flags upgrade path", body.get("upgrade") is True, json.dumps(body)[:120])

if sess_id:
    status, body = req("POST", f"/api/interviews/{sess_id}/complete", token=token)
    check("Completing interview with no answers is rejected", status == 400, f"status={status}")

passed = sum(1 for _, ok, _ in results if ok)
print(f"\n{'='*60}\nAPI: {passed}/{len(results)} passed")
for name, ok, detail in results:
    if not ok:
        print(f"  FAILED: {name}  {detail}")
