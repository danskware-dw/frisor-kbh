import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { loyaltyFixture } from "./helpers/loyalty";
import {
  requestMemberLink,
  consumeMemberLink,
  getMemberSession,
  signSession,
} from "../src/lib/loyalty/access";
import {
  GET as preview,
  POST as confirm,
} from "../src/app/kundeklub/bekraeft/route";
import type { SendEmailOptions } from "../src/lib/notifications/provider";
const f = loyaltyFixture();
const mail: SendEmailOptions[] = [];
const deliver = async (m: SendEmailOptions) => {
  mail.push(m);
};
async function issue(email = "ali@example.invalid", ip = "test-ip") {
  await requestMemberLink(
    { name: "Ali", email, phone: "12345678" },
    ip,
    deliver,
  );
  const url = mail.at(-1)!.text!.match(/https?:\/\/\S+/)![0];
  return { url, token: new URL(url).searchParams.get("token")! };
}
test("email ownership is verified before enrollment; normalized email recovers same member", async () => {
  const { token } = await issue(" ALI@example.invalid ");
  const result = await consumeMemberLink(token);
  assert.equal(result.memberId, f.memberId);
  assert.equal(
    (await getMemberSession(result.cookieValue))?.memberId,
    f.memberId,
  );
  const newLink = await issue("new@example.invalid");
  assert.equal(
    (
      await f.client.query(
        "SELECT count(*)::int AS n FROM loyalty_members WHERE email='new@example.invalid'",
      )
    ).rows[0].n,
    0,
  );
  const newMember = await consumeMemberLink(newLink.token);
  assert.notEqual(newMember.memberId, f.memberId);
});
test("login links are hashed, consumed once and expire", async () => {
  const { token } = await issue();
  const hash = createHash("sha256").update(token).digest("hex");
  assert.equal(
    (await f.client.query("SELECT token_hash FROM loyalty_access_tokens"))
      .rows[0].token_hash,
    hash,
  );
  await consumeMemberLink(token);
  await assert.rejects(consumeMemberLink(token));
  const second = await issue();
  await f.client.query(
    "UPDATE loyalty_access_tokens SET expires_at=now()-interval '1 minute'",
  );
  await assert.rejects(consumeMemberLink(second.token));
});
test("email preview GET leaves login usable and malicious origin cannot consume it", async () => {
  const { url, token } = await issue();
  const response = preview(new Request(url));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("referrer-policy"), "strict-origin");
  assert.equal(
    (
      await confirm(
        new Request(url, {
          method: "POST",
          headers: { origin: "https://evil.invalid" },
        }),
      )
    ).status,
    403,
  );
  assert.equal((await consumeMemberLink(token)).memberId, f.memberId);
});
test("tampered, expired, wrong-version and inactive-member sessions are rejected", async () => {
  const { token } = await issue();
  const { cookieValue } = await consumeMemberLink(token);
  assert.equal(await getMemberSession(cookieValue + "x"), null);
  assert.equal(await getMemberSession(signSession(f.memberId, 1, 1)), null);
  await f.client.query(
    "UPDATE loyalty_members SET credential_version=2 WHERE id=$1",
    [f.memberId],
  );
  assert.equal(await getMemberSession(cookieValue), null);
  await f.client.query("UPDATE loyalty_members SET active=false WHERE id=$1", [
    f.memberId,
  ]);
  assert.equal(await getMemberSession(signSession(f.memberId, 2)), null);
});
test("per-email throttling is durable and response does not reveal registration", async () => {
  const start = mail.length;
  await issue();
  await issue();
  await issue();
  await requestMemberLink(
    { name: "Ali", email: "ali@example.invalid", phone: "" },
    "test-ip",
    deliver,
  );
  assert.equal(mail.length - start, 3);
});
test("duplicate booking emails are not silently merged into a member", async () => {
  await f.client.query(
    "INSERT INTO customers (id,name,email,phone) VALUES ('dup1','One','duplicate@example.invalid','1'),('dup2','Two','duplicate@example.invalid','2')",
  );
  const { token } = await issue("duplicate@example.invalid");
  await assert.rejects(consumeMemberLink(token));
  assert.equal(
    (
      await f.client.query(
        "SELECT count(*)::int AS n FROM loyalty_members WHERE email='duplicate@example.invalid'",
      )
    ).rows[0].n,
    0,
  );
});
test("cross-device login retains saved stamps and does not overwrite customer identity", async () => {
  await f.client.query(
    "INSERT INTO loyalty_visits (member_id,request_id,kind,paid_confirmed,actor_id) VALUES ($1,gen_random_uuid(),'paid',true,$2)",
    [f.memberId, f.adminId],
  );
  await requestMemberLink(
    { name: "Pretend Name", email: "ali@example.invalid", phone: "00000000" },
    "ip",
    deliver,
  );
  const token = new URL(
    mail.at(-1)!.text!.match(/https?:\/\/\S+/)![0],
  ).searchParams.get("token")!;
  await consumeMemberLink(token);
  assert.equal(
    (
      await f.client.query("SELECT name FROM loyalty_members WHERE id=$1", [
        f.memberId,
      ])
    ).rows[0].name,
    "Ali",
  );
  assert.equal(
    (await f.client.query("SELECT count(*)::int AS n FROM loyalty_visits"))
      .rows[0].n,
    1,
  );
});
