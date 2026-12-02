import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { loyaltyFixture } from "./helpers/loyalty";
import { signSession, MEMBER_COOKIE } from "../src/lib/loyalty/access";
import { GET as card } from "../src/app/api/loyalty/card/route";
import { POST as requestStamp } from "../src/app/api/loyalty/requests/route";
import { recordVisit } from "../src/lib/loyalty/ledger";
import {
  listMembersForAdmin,
  listPendingRequestsForAdmin,
  getMemberDetail,
} from "../src/lib/loyalty/queries";
import { siteConfig } from "../src/data/site";
const f = loyaltyFixture();
const requestIntent = randomUUID();
function req(path = "/api/loyalty/card", body?: unknown) {
  return new Request(new URL(path, siteConfig.url), {
    method: body ? "POST" : "GET",
    headers: {
      cookie: `${MEMBER_COOKIE}=${signSession(f.memberId, 1)}`,
      origin: new URL(siteConfig.url).origin,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify({...body as object,intentId:requestIntent,expectedMemberId:f.memberId}) : undefined,
  });
}
test("private card requires a session and reads only the signed-in member", async () => {
  assert.equal(
    (await card(new Request("https://example.invalid/api/loyalty/card")))
      .status,
    401,
  );
  const response = await card(
    req("/api/loyalty/card?memberId=" + randomUUID()),
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.equal(body.summary.memberId, f.memberId);
  assert.equal(body.email, "ali@example.invalid");
});
test("customer request creates no stamp; repeated submissions return the same pending request", async () => {
  const a = await requestStamp(req("/api/loyalty/requests", { kind: "stamp" }));
  const b = await requestStamp(req("/api/loyalty/requests", { kind: "stamp" }));
  assert.equal(a.status, 200);
  assert.equal((await a.json()).id, (await b.json()).id);
  const view = await (await card(req())).json();
  assert.equal(view.summary.stampBalance, 0);
  assert.equal(view.request.status, "pending");
});
test("spoofed member ID and foreign origins cannot create requests", async () => {
  assert.equal(
    (
      await requestStamp(
        req("/api/loyalty/requests", { kind: "stamp", memberId: randomUUID() }),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await requestStamp(
        new Request(new URL("/api/loyalty/requests", siteConfig.url), {
          method: "POST",
          headers: { origin: "https://evil.invalid" },
          body: JSON.stringify({ kind: "stamp" }),
        }),
      )
    ).status,
    403,
  );
});
test("dashboard search and customer card use the same persistent balance and visit history", async () => {
  await recordVisit(
    {
      memberId: f.memberId,
      requestId: randomUUID(),
      bookingIds: [],
      kind: "paid",
      paidConfirmed: true,
    },
    f.adminId,
  );
  const data = await listMembersForAdmin({ query: "ALI@", page: 1 }, f.adminId);
  assert.equal(data.total, 1);
  assert.equal(data.rows[0].stampBalance, 1);
  assert.equal((await (await card(req())).json()).summary.stampBalance, 1);
  assert.equal((await getMemberDetail(f.memberId, f.adminId)).visits.length, 1);
  assert.equal(
    (await listMembersForAdmin({ query: "notfound", page: 1 }, f.adminId))
      .total,
    0,
  );
});
test("unauthorized staff cannot read customer directory and pending queue", async () => {
  await assert.rejects(
    listMembersForAdmin({ query: "", page: 1 }, randomUUID()),
  );
  await f.client.query("UPDATE admin_users SET role='manager' WHERE id=$1", [
    f.adminId,
  ]);
  await assert.rejects(listPendingRequestsForAdmin(f.adminId));
});
test("private loyalty tables deny direct public-role reads", async () => {
  for (const table of [
    "loyalty_members",
    "loyalty_requests",
    "loyalty_visits",
    "loyalty_visit_bookings",
    "loyalty_access_tokens",
  ]) {
    const {
      rows: [r],
    } = await f.client.query(
      "SELECT relrowsecurity FROM pg_class WHERE oid=$1::regclass",
      [`${f.schema}.${table}`],
    );
    assert.equal(r.relrowsecurity, true);
    const {
      rows: [grants],
    } = await f.client.query(
      "SELECT has_table_privilege('anon',$1,'SELECT') AS anon,has_table_privilege('authenticated',$1,'SELECT') AS authenticated",
      [`${f.schema}.${table}`],
    );
    assert.equal(grants.anon, false);
    assert.equal(grants.authenticated, false);
  }
});
