import assert from "node:assert/strict";
import test from "node:test";
import { oauthIdentity } from "../src/auth.js";

test("소셜 가입은 Google의 인증 여부와 GitHub의 인증된 대표 이메일을 확인한다", async t => {
  const providerValues: Record<string, string | undefined> = {};
  for (const provider of ["GOOGLE", "GITHUB"]) {
    for (const field of ["CLIENT_ID", "CLIENT_SECRET"]) {
      const key = `${provider}_${field}`;
      providerValues[key] = process.env[key];
      process.env[key] = "local-test-only";
    }
  }
  t.after(() => {
    for (const [key, value] of Object.entries(providerValues)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  let verified = false;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith("token")) return Response.json({access_token:"test"});
    if (pathname === "/v1/userinfo") return Response.json({sub:"google-user", email:"member@example.test", email_verified:verified});
    if (pathname === "/user") return Response.json({id:123,email:"public@example.test"});
    assert.equal(pathname, "/user/emails");
    if (searchParams.get("page") === "1") return Response.json([
      {email:"pending@example.test",primary:true,verified:false},
      {email:"secondary@example.test",primary:false,verified:true},
    ], {headers:{link:'<https://api.github.com/user/emails?page=2>; rel="next"'}});
    return Response.json([{email:"primary@example.test",primary:true,verified:true}]);
  });
  const identity = (provider: string) => oauthIdentity(provider, "code", "verifier", {webOrigin:"http://localhost:4300"});
  assert.equal(await (await identity("google")).verifiedEmail(), null);
  verified = true;
  assert.equal(await (await identity("google")).verifiedEmail(), "member@example.test");
  const github = await identity("github");
  assert.equal(github.subject, "123");
  assert.equal(await github.verifiedEmail(), "primary@example.test");
});
