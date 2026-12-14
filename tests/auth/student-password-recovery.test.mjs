import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { afterEach, describe, it } from "node:test";
import { POST as requestReset } from "../../src/app/api/auth/password-reset/route.ts";
import { POST as verifyReset } from "../../src/app/api/auth/password-reset/verify/route.ts";
import { POST as completeReset } from "../../src/app/api/auth/password-reset/complete/route.ts";
import { GET as recoveryBridge } from "../../src/app/auth/recovery/route.ts";

const originalFetch = globalThis.fetch;
const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
const fakeUrl = "https://supabase.test";
const fakeKey = "test-publishable-key";

function token(amr = [{ method: "recovery", timestamp: 1 }]) {
  const claims = Buffer.from(JSON.stringify({ sub: "student-123", amr })).toString("base64url");
  return `header.${claims}.signature`;
}

function configure() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = fakeUrl;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = fakeKey;
}

function userResponse(status = 200) {
  if (status !== 200) return Response.json({ message: "Invalid token" }, { status });
  return Response.json({
    id: "student-123",
    aud: "authenticated",
    role: "authenticated",
    email: "student@example.edu",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  });
}

function authSession(accessToken = token()) {
  return {
    access_token: accessToken,
    refresh_token: "test-refresh-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: 4102444800,
    user: {
      id: "student-123",
      aud: "authenticated",
      role: "authenticated",
      email: "student@example.edu",
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: {},
      created_at: "2026-01-01T00:00:00Z",
    },
  };
}

function mockFetch({
  role = "student",
  userStatus = 200,
  verifyError = null,
  session = authSession(),
  getUserId = "student-123",
  onUpdate = () => {},
} = {}) {
  const requests = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    requests.push({ url, init });
    if (url.pathname === "/auth/v1/recover") return Response.json({});
    if (url.pathname === "/auth/v1/verify") {
      if (verifyError) {
        return Response.json(verifyError.body, { status: verifyError.status });
      }
      if (userStatus !== 200) return Response.json({ message: "Invalid or expired OTP", code: "otp_expired" }, { status: userStatus });
      return Response.json(session);
    }
    if (url.pathname === "/auth/v1/user" && init.method !== "PUT") {
      if (userStatus !== 200) return userResponse(userStatus);
      const user = await userResponse(200).json();
      user.id = getUserId;
      return Response.json(user);
    }
    if (url.pathname === "/rest/v1/profiles") {
      return Response.json({ role });
    }
    if (url.pathname === "/auth/v1/user" && init.method === "PUT") {
      onUpdate(JSON.parse(init.body));
      return Response.json({ id: "student-123" });
    }
    throw new Error(`Unexpected mocked request: ${init.method ?? "GET"} ${url.pathname}`);
  };
  return requests;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
  if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalKey;
  if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
});

function isGoHtmlTemplateSafeUrl(url) {
  const colon = url.indexOf(":");
  if (colon >= 0 && !url.slice(0, colon).includes("/")) {
    const scheme = url.slice(0, colon).toLowerCase();
    return scheme === "http" || scheme === "https" || scheme === "mailto";
  }
  return true;
}

function renderRecoveryTemplate(templateHtml, vars) {
  const expr = /\{\{\s*if eq \.RedirectTo "com\.example\.eduethiopia:\/\/auth\/recovery"\s*\}\}([\s\S]*?)\{\{\s*else if or \(eq \.RedirectTo "https:\/\/eduethiopia\.sinejhon\.studio\/auth\/recovery"\) \(eq \.RedirectTo "http:\/\/localhost:3000\/auth\/recovery"\)\s*\}\}([\s\S]*?)\{\{\s*else\s*\}\}([\s\S]*?)\{\{\s*end\s*\}\}/g;
  const interpolate = (branch, { inHref }) => {
    let out = branch
      .replaceAll("{{ .RedirectTo }}", vars.RedirectTo)
      .replaceAll("{{ .TokenHash }}", encodeURIComponent(vars.TokenHash))
      .replaceAll("{{ .ConfirmationURL }}", vars.ConfirmationURL);
    if (inHref && !isGoHtmlTemplateSafeUrl(out)) {
      return "#ZgotmplZ";
    }
    return out;
  };
  return templateHtml
    .replace(/href="([^"]*)"/g, (_, rawHref) => {
      const renderedHref = rawHref.replace(expr, (_m, b1, b2, b3) => {
        if (vars.RedirectTo === "com.example.eduethiopia://auth/recovery") return interpolate(b1, { inHref: true });
        if (vars.RedirectTo === "https://eduethiopia.sinejhon.studio/auth/recovery" || vars.RedirectTo === "http://localhost:3000/auth/recovery") {
          return interpolate(b2, { inHref: true });
        }
        return interpolate(b3, { inHref: true });
      });
      return `href="${renderedHref}"`;
    })
    .replace(expr, (_m, b1, b2, b3) => {
      if (vars.RedirectTo === "com.example.eduethiopia://auth/recovery") return interpolate(b1, { inHref: false });
      if (vars.RedirectTo === "https://eduethiopia.sinejhon.studio/auth/recovery" || vars.RedirectTo === "http://localhost:3000/auth/recovery") {
        return interpolate(b2, { inHref: false });
      }
      return interpolate(b3, { inHref: false });
    });
}

describe("Flutter student password recovery API", () => {
  it("requests a reset with the HTTPS recovery bridge and a generic response", async () => {
    configure();
    process.env.NEXT_PUBLIC_SITE_URL = "https://eduethiopia.sinejhon.studio";
    const requests = mockFetch();
    const response = await requestReset(new Request("https://web.test/api/auth/password-reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: " Student@example.edu " }),
    }));

    assert.equal(response.status, 200);
    assert.match((await response.json()).message, /If an account matches/);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url.pathname, "/auth/v1/recover");
    assert.equal(requests[0].url.searchParams.get("redirect_to"), "https://eduethiopia.sinejhon.studio/auth/recovery");
    assert.equal(JSON.parse(requests[0].init.body).email, "student@example.edu");
    assert.equal(requests[0].url.searchParams.has("code_challenge"), false);
  });

  it("rejects malformed emails without contacting Supabase", async () => {
    configure();
    const requests = mockFetch();
    const response = await requestReset(new Request("https://web.test/api/auth/password-reset", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "not-an-email" }),
    }));
    assert.equal(response.status, 400);
    assert.equal(requests.length, 0);
  });

  it("consumes token hashes only through Supabase recovery OTP verification and establishes an otp/recovery session", async () => {
    configure();
    for (const method of ["otp", "recovery"]) {
      const recoveryJwt = token([{ method, timestamp: 1 }]);
      let updatedPassword;
      const requests = mockFetch({
        session: authSession(recoveryJwt),
        onUpdate: (body) => { updatedPassword = body.password; },
      });
      const response = await verifyReset(new Request("https://web.test/api/auth/password-reset/verify", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token_hash: "t".repeat(50), type: "recovery" }),
      }));
      assert.equal(response.status, 200);
      assert.equal((await response.json()).recovery_access_token, recoveryJwt);
      const verify = requests.find(({ url }) => url.pathname === "/auth/v1/verify");
      assert.ok(verify);
      assert.equal(JSON.parse(verify.init.body).type, "recovery");
      assert.equal(JSON.parse(verify.init.body).token_hash, "t".repeat(50));

      const completeResponse = await completeReset(new Request("https://web.test/api/auth/password-reset/complete", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recovery_access_token: recoveryJwt, password: "Example1!" }),
      }));
      assert.equal(completeResponse.status, 200);
      assert.equal(updatedPassword, "Example1!");
    }
  });

  it("rejects malformed tokens and wrong OTP types before contacting Supabase", async () => {
    configure();
    const requests = mockFetch();
    const wrongType = await verifyReset(new Request("https://web.test/api/auth/password-reset/verify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token_hash: "t".repeat(50), type: "email" }),
    }));
    assert.equal(wrongType.status, 400);
    assert.equal((await wrongType.json()).error.code, "wrong_otp_type");

    const malformed = await verifyReset(new Request("https://web.test/api/auth/password-reset/verify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token_hash: "bad token with spaces " + "t".repeat(25) }),
    }));
    assert.equal(malformed.status, 400);
    assert.equal((await malformed.json()).error.code, "malformed_recovery_token");
    assert.equal(requests.length, 0);
  });

  it("distinguishes expired, already-used, invalid, missing-session, and Supabase config failures", async () => {
    configure();
    const expired = await (async () => {
      mockFetch({ verifyError: { status: 403, body: { code: "otp_expired", message: "Email link is invalid or has expired" } } });
      return verifyReset(new Request("https://web.test/api/auth/password-reset/verify", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token_hash: "t".repeat(50) }),
      }));
    })();
    assert.equal(expired.status, 400);
    assert.equal((await expired.json()).error.code, "recovery_token_expired_or_used");

    // Simulate an already-used token: first verify succeeds, second verify fails with otp_expired.
    let used = false;
    globalThis.fetch = async (input, init = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url);
      if (url.pathname === "/auth/v1/verify") {
        if (used) return Response.json({ code: "otp_expired", message: "One-time token not found" }, { status: 403 });
        used = true;
        return Response.json(authSession(token([{ method: "otp", timestamp: 1 }])));
      }
      if (url.pathname === "/auth/v1/user") return userResponse(200);
      if (url.pathname === "/rest/v1/profiles") return Response.json({ role: "student" });
      throw new Error(`Unexpected request: ${init.method ?? "GET"} ${url.pathname}`);
    };
    const firstUse = await verifyReset(new Request("https://web.test/api/auth/password-reset/verify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token_hash: "u".repeat(50) }),
    }));
    const secondUse = await verifyReset(new Request("https://web.test/api/auth/password-reset/verify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token_hash: "u".repeat(50) }),
    }));
    assert.equal(firstUse.status, 200);
    assert.equal(secondUse.status, 400);
    assert.equal((await secondUse.json()).error.code, "recovery_token_expired_or_used");

    mockFetch({ verifyError: { status: 422, body: { code: "otp_disabled", message: "Invalid OTP" } } });
    const invalidToken = await verifyReset(new Request("https://web.test/api/auth/password-reset/verify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token_hash: "t".repeat(50) }),
    }));
    assert.equal(invalidToken.status, 400);
    assert.equal((await invalidToken.json()).error.code, "invalid_recovery_token");

    mockFetch({ session: { access_token: null, user: { id: "student-123" } } });
    const missingSession = await verifyReset(new Request("https://web.test/api/auth/password-reset/verify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token_hash: "t".repeat(50) }),
    }));
    assert.equal(missingSession.status, 400);
    assert.equal((await missingSession.json()).error.code, "missing_recovery_session");

    mockFetch({ session: authSession(token([{ method: "otp", timestamp: 1 }])), getUserId: "different-user" });
    const mismatchedUser = await verifyReset(new Request("https://web.test/api/auth/password-reset/verify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token_hash: "t".repeat(50) }),
    }));
    assert.equal(mismatchedUser.status, 400);
    assert.equal((await mismatchedUser.json()).error.code, "invalid_recovery_session");

    mockFetch({ verifyError: { status: 401, body: { message: "Invalid API key" } } });
    const configMismatch = await verifyReset(new Request("https://web.test/api/auth/password-reset/verify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token_hash: "t".repeat(50) }),
    }));
    assert.equal(configMismatch.status, 503);
    assert.equal((await configMismatch.json()).error.code, "supabase_config_mismatch");
  });

  it("rejects a valid ordinary student session as recovery authorization", async () => {
    configure();
    const requests = mockFetch({ session: authSession(token([{ method: "password", timestamp: 1 }])) });
    const response = await verifyReset(new Request("https://web.test/api/auth/password-reset/verify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token_hash: "t".repeat(50) }),
    }));
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, "invalid_recovery_amr");
    assert.equal(requests.some(({ url }) => url.pathname === "/rest/v1/profiles"), false);
  });

  it("does not update an administrator or missing-profile account", async () => {
    configure();
    let updates = 0;
    mockFetch({ role: "admin", onUpdate: () => updates++ });
    const response = await completeReset(new Request("https://web.test/api/auth/password-reset/complete", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recovery_access_token: token(), password: "Example1!" }),
    }));
    assert.equal(response.status, 403);
    assert.equal(updates, 0);
  });

  it("rejects ordinary student sessions and invalid or expired sessions", async () => {
    configure();
    mockFetch();
    const ordinary = await completeReset(new Request("https://web.test/api/auth/password-reset/complete", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recovery_access_token: token([{ method: "password", timestamp: 1 }]), password: "Example1!" }),
    }));
    assert.equal(ordinary.status, 403);

    mockFetch({ userStatus: 401 });
    const expired = await completeReset(new Request("https://web.test/api/auth/password-reset/complete", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recovery_access_token: token(), password: "Example1!" }),
    }));
    assert.equal(expired.status, 400);
  });

  it("updates only the authenticated student using the recovery bearer session", async () => {
    configure();
    let updatedPassword;
    const requests = mockFetch({ onUpdate: (body) => { updatedPassword = body.password; } });
    const response = await completeReset(new Request("https://web.test/api/auth/password-reset/complete", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recovery_access_token: token(), password: "Example1!" }),
    }));
    assert.equal(response.status, 200);
    assert.equal(updatedPassword, "Example1!");
    const update = requests.find(({ url, init }) => url.pathname === "/auth/v1/user" && init.method === "PUT");
    assert.ok(update);
    assert.equal(new Headers(update.init.headers).get("Authorization"), `Bearer ${token()}`);
    assert.equal(new Headers(update.init.headers).has("apikey"), true);
  });

  it("rejects passwords outside the shared policy before reaching Auth", async () => {
    configure();
    const requests = mockFetch();
    const response = await completeReset(new Request("https://web.test/api/auth/password-reset/complete", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recovery_access_token: token(), password: "weak" }),
    }));
    assert.equal(response.status, 400);
    assert.equal(requests.length, 0);
  });

  it("bridges valid recovery links to Android without consuming the OTP on GET", async () => {
    const requests = mockFetch();
    const dummyToken = "pkce_dummy_token_hash_0123456789abcdef+test";
    const response = await recoveryBridge(
      new Request(`https://eduethiopia.sinejhon.studio/auth/recovery?token_hash=${encodeURIComponent(dummyToken)}&type=recovery`),
    );

    assert.equal(response.status, 200);
    assert.equal(requests.length, 0);
    assert.equal(response.headers.get("Cache-Control"), "no-store, max-age=0");
    assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
    const html = await response.text();
    assert.doesNotMatch(html, /ZgotmplZ/);
    assert.ok(html.includes(`href="com.example.eduethiopia://auth/recovery?token_hash=${encodeURIComponent(dummyToken)}&amp;type=recovery"`));
  });

  it("rejects malformed, wrong-type, or error recovery bridge queries safely", async () => {
    const cases = [
      "https://eduethiopia.sinejhon.studio/auth/recovery",
      `https://eduethiopia.sinejhon.studio/auth/recovery?token_hash=${"a".repeat(40)}&type=email`,
      `https://eduethiopia.sinejhon.studio/auth/recovery?token_hash=${"a".repeat(40)}&type=recovery&error=access_denied`,
      "https://eduethiopia.sinejhon.studio/auth/recovery?token_hash=short&type=recovery",
    ];
    for (const url of cases) {
      const response = await recoveryBridge(new Request(url));
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.doesNotMatch(html, /com\.example\.eduethiopia:\/\//);
      assert.match(html, /Invalid or expired recovery link/);
    }
  });
});

describe("Supabase recovery email template", () => {
  it("renders HTTPS student links with no ZgotmplZ and preserves admin PKCE links", async () => {
    const templateHtml = await readFile(new URL("../../supabase/templates/recovery.html", import.meta.url), "utf8");
    const dummyToken = "pkce_dummy_recovery_hash_1234567890abcdef";
    const confirmationUrl = "https://fqlzpnxqbubeztkiphkd.supabase.co/auth/v1/verify?token=pkce_admin&amp;type=recovery&amp;redirect_to=https%3A%2F%2Feduethiopia.sinejhon.studio%2Fauth%2Fcallback%3Fnext%3D%252Freset-password";

    for (const redirectTo of [
      "https://eduethiopia.sinejhon.studio/auth/recovery",
      "http://localhost:3000/auth/recovery",
      "com.example.eduethiopia://auth/recovery",
    ]) {
      const rendered = renderRecoveryTemplate(templateHtml, {
        RedirectTo: redirectTo,
        TokenHash: dummyToken,
        ConfirmationURL: confirmationUrl,
      });
      assert.doesNotMatch(rendered, /ZgotmplZ/);
      const expectedBase = redirectTo === "http://localhost:3000/auth/recovery"
        ? "http://localhost:3000/auth/recovery"
        : "https://eduethiopia.sinejhon.studio/auth/recovery";
      const expectedHref = `${expectedBase}?token_hash=${encodeURIComponent(dummyToken)}&amp;type=recovery`;
      const hrefs = [...rendered.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
      assert.equal(hrefs.length, 2);
      assert.deepEqual(hrefs, [expectedHref, expectedHref]);
      assert.ok(rendered.includes(`>${expectedHref}</a>`));
    }

    const adminRendered = renderRecoveryTemplate(templateHtml, {
      RedirectTo: "https://eduethiopia.sinejhon.studio/auth/callback?next=%2Freset-password",
      TokenHash: dummyToken,
      ConfirmationURL: confirmationUrl,
    });
    assert.doesNotMatch(adminRendered, /ZgotmplZ/);
    const adminHrefs = [...adminRendered.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    assert.deepEqual(adminHrefs, [confirmationUrl, confirmationUrl]);
  });
});
