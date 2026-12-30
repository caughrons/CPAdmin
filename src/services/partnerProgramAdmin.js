// Partner Program admin (CruisaPalooza docs/PARTNER_PROGRAM_PLAN.md, Phase 1).
// Partner registry changes go through Cloud Functions
// (functions/src/partnerProgram/*.ts), which check the admin claim, require a
// reason for status changes and write the audit log. Program config versions,
// alerts and the audit trail are read/written directly in Firestore, as the
// rules allow for admins.
import firebase from "firebase/compat/app";
import "firebase/compat/firestore";
import "firebase/compat/functions";
import "firebase/compat/database";
import "firebase/compat/auth";

import { firebaseConfig } from "@/config";

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const functions = firebase.functions();
const firestore = firebase.firestore();

// After a page refresh Firebase restores the signed-in admin a moment after
// the page starts loading; a call sent before that goes out unauthenticated
// and comes back "Admin access required". Wait for the restore first.
let authReady = null;
const waitForAuth = () => {
  if (!authReady) {
    authReady = new Promise((resolve) => {
      const stop = firebase.auth().onAuthStateChanged(() => {
        stop();
        resolve();
      });
    });
  }
  return authReady;
};

async function call(name, data) {
  await waitForAuth();
  try {
    const { data: result } = await functions.httpsCallable(name)(data ?? {});
    return result;
  } catch (e) {
    // A stale token without the admin claim: refresh it once and retry.
    const user = firebase.auth().currentUser;
    if (user && /permission-denied|unauthenticated/.test(e?.code ?? "")) {
      await user.getIdToken(true);
      const { data: result } = await functions.httpsCallable(name)(data ?? {});
      return result;
    }
    throw e;
  }
}

// ── Partners ────────────────────────────────────────────────────────────────

export const listPartners = () => call("adminListPartners");

/** { uid | cpid, communityId?, youtubeChannelUrl?, facebookPageUrl?, notes?, reason? } */
export const upsertPartner = (data) => call("adminUpsertPartner", data);

/** { uid, seat, reason } */
export const seatFounder = (data) => call("adminSeatFounder", data);

/**
 * { uid, action, reason }. Actions: set_inactive, reactivate, remove_partner,
 * remove_founder, start_founder_wind_down, graduate_founder.
 */
export const updatePartnerStatus = (data) =>
  call("adminUpdatePartnerStatus", data);

/**
 * { uid, dryRun: true } previews; { uid, reason, confirm: "ERASE" } erases.
 * For test accounts and mistakes: deletes the partner and everything tied to
 * them, as if never in the program. Refused once money is involved.
 */
export const erasePartner = (data) => call("adminErasePartner", data);

/** Hold or release one partner's community ad payouts (earnings keep carrying). */
export const setContentAdHold = (data) => call("adminSetContentAdHold", data);

export const STATUS_ACTIONS = {
  set_inactive: "Set inactive",
  reactivate: "Reactivate",
  remove_founder: "Remove from founding seat (3-month wind-down)",
  start_founder_wind_down: "Start founder wind-down (early graduation)",
  graduate_founder: "Mark founder graduated",
  remove_partner: "Remove from the program",
};

/** Audit entries for one partner, newest first. */
export async function partnerAudit(uid) {
  await waitForAuth();
  const snap = await firestore
    .collection("admin_audit")
    .where("entityId", "==", uid)
    .limit(200)
    .get();
  return snap.docs
    .map((d) => ({
      id: d.id,
      ...d.data(),
      timestamp: d.data().timestamp?.toDate?.() ?? null,
    }))
    .sort(
      (a, b) => (b.timestamp?.getTime() ?? 0) - (a.timestamp?.getTime() ?? 0)
    );
}

// ── Referral links ──────────────────────────────────────────────────────────

export const listReferralLinks = () => call("adminListReferralLinks");

/** { partnerUid, code } */
export const createReferralLink = (data) =>
  call("adminCreateReferralLink", data);

// ── Alerts ──────────────────────────────────────────────────────────────────

export async function listAlerts({ includeAcknowledged = false } = {}) {
  await waitForAuth();
  const snap = await firestore
    .collection("alerts")
    .orderBy("createdAt", "desc")
    .limit(200)
    .get();
  return snap.docs
    .map((d) => ({
      id: d.id,
      ...d.data(),
      createdAt: d.data().createdAt?.toDate?.() ?? null,
    }))
    .filter((a) => includeAcknowledged || !a.acknowledged);
}

export async function acknowledgeAlert(id) {
  await waitForAuth();
  await firestore
    .collection("alerts")
    .doc(id)
    .update({
      acknowledged: true,
      acknowledgedBy: firebase.auth().currentUser?.uid ?? null,
      acknowledgedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
}

// ── Program config versions ─────────────────────────────────────────────────
// programConfig/{version}: the newest version whose activeFrom has passed is
// in effect. A version can be edited until then and is read-only after.

export async function listConfigVersions() {
  await waitForAuth();
  const snap = await firestore.collection("programConfig").get();
  return snap.docs
    .map((d) => {
      const v = d.data();
      return {
        id: d.id,
        ...v,
        activeFrom: v.activeFrom?.toDate?.() ?? null,
        broadcast: {
          ...(v.broadcast ?? {}),
          legacyPartnerBroadcastUntil:
            v.broadcast?.legacyPartnerBroadcastUntil?.toDate?.() ?? null,
        },
      };
    })
    .sort(
      (a, b) => (b.activeFrom?.getTime() ?? 0) - (a.activeFrom?.getTime() ?? 0)
    );
}

/** The version in effect now, or null (the functions then use their defaults). */
export function currentConfig(versions, now = new Date()) {
  return versions.find((v) => v.activeFrom && v.activeFrom <= now) ?? null;
}

/**
 * Creates a new version, copying `base` and applying `changes`. Firestore
 * Timestamps are rebuilt from Dates.
 */
export async function createConfigVersion(
  versionId,
  base,
  changes,
  activeFrom
) {
  await waitForAuth();
  const ref = firestore.collection("programConfig").doc(versionId);
  if ((await ref.get()).exists)
    throw new Error(`Version ${versionId} already exists.`);
  const { id, activeFrom: _ignored, ...rest } = base ?? {};
  const merged = deepMerge(rest, changes);
  const legacy = merged.broadcast?.legacyPartnerBroadcastUntil;
  if (merged.broadcast) {
    merged.broadcast.legacyPartnerBroadcastUntil = legacy
      ? firebase.firestore.Timestamp.fromDate(new Date(legacy))
      : null;
  }
  await ref.set({
    ...merged,
    activeFrom: firebase.firestore.Timestamp.fromDate(activeFrom),
    createdBy: firebase.auth().currentUser?.uid ?? null,
    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
  });
}

function deepMerge(a, b) {
  const out = { ...(a ?? {}) };
  for (const [k, v] of Object.entries(b ?? {})) {
    out[k] =
      v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)
        ? deepMerge(out[k], v)
        : v;
  }
  return out;
}

// ── Phase 2: revenue, monthly close, payouts ───────────────────────────────

const toDate = (v) => v?.toDate?.() ?? null;

export async function listRevenueMonths() {
  await waitForAuth();
  const snap = await firestore.collection("revenueMonths").get();
  return snap.docs
    .map((d) => ({
      id: d.id,
      ...d.data(),
      finalizedAt: toDate(d.data().finalizedAt),
      closedAt: toDate(d.data().closedAt),
    }))
    .sort((a, b) => b.id.localeCompare(a.id));
}

/** Pulls the last `days` days from AdMob now (needs the ADMOB_* secrets). */
export const runAdmobImport = (days = 35) =>
  call("adminRunAdmobImport", { days });

/** { month, admobFinalizedCents, note?, reason? (required when re-finalizing) } */
export const finalizeMonth = (data) => call("adminFinalizeMonth", data);

/** Preview (default) or commit the close of `month`. */
export const closeProgramMonth = (month, commit = false) =>
  call("adminCloseMonth", { month, preview: !commit });

export async function getProgramState() {
  await waitForAuth();
  const doc = await firestore.collection("programState").doc("current").get();
  return doc.exists ? doc.data() : null;
}

export async function listProgramMonths() {
  await waitForAuth();
  const snap = await firestore.collection("programMonths").get();
  return snap.docs
    .map((d) => ({
      id: d.id,
      ...d.data(),
      closedAt: toDate(d.data().closedAt),
    }))
    .sort((a, b) => b.id.localeCompare(a.id));
}

export const startEarlyGraduation = (reason) =>
  call("adminStartEarlyGraduation", { reason });

export async function listPayouts() {
  await waitForAuth();
  const snap = await firestore.collection("payouts").get();
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data(), paidAt: toDate(d.data().paidAt) }))
    .sort(
      (a, b) =>
        b.month.localeCompare(a.month) || a.partnerId.localeCompare(b.partnerId)
    );
}

/** { payoutId, externalRef } */
export const markPayoutPaid = (data) => call("adminMarkPayoutPaid", data);

/** { partnerId?, month?, amountCents (non-zero, may be negative), reason } */
export const addAdjustment = (data) => call("adminAddAdjustment", data);

export async function listStatements() {
  await waitForAuth();
  const snap = await firestore.collection("statements").get();
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => b.month.localeCompare(a.month));
}

export const getStatementUrl = (statementId) =>
  call("getStatementUrl", { statementId });

export async function listAdjustments() {
  await waitForAuth();
  const snap = await firestore
    .collection("ledger")
    .where("type", "==", "adjustment")
    .get();
  return snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    createdAt: toDate(d.data().createdAt),
  }));
}

export const money = (cents) =>
  cents == null
    ? "—"
    : `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toLocaleString(
        "en-US",
        { minimumFractionDigits: 2, maximumFractionDigits: 2 }
      )}`;

// ── Phase 3: sponsorship ────────────────────────────────────────────────────

export async function listCampaigns() {
  await waitForAuth();
  const snap = await firestore.collection("campaigns").get();
  return snap.docs
    .map((d) => {
      const v = d.data();
      return {
        id: d.id,
        ...v,
        createdAt: toDate(v.createdAt),
        paidAt: toDate(v.paidAt),
        startAt: toDate(v.startAt),
        endAt: toDate(v.endAt),
      };
    })
    .sort(
      (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
    );
}

/** { campaignId, decision: 'approve' | 'reject', notes } */
export const reviewCampaign = (data) => call("adminReviewCampaign", data);

/** CP-sold community product or platform campaign. */
export const createCampaign = (data) => call("adminCreateCampaign", data);

/** { campaignId, action: 'pause' | 'resume' | 'cancel', reason } */
export const setCampaignStatus = (data) => call("adminSetCampaignStatus", data);

/** { campaignId, toCommunityId, reason } */
export const moveCampaign = (data) => call("adminMoveCampaign", data);

/** { campaignId, reason } */
export const refundCampaignRemainder = (data) =>
  call("adminRefundCampaignRemainder", data);

/** { campaignId, whiteLabel } → { campaign, days, totals } */
export const getCampaignReport = (data) => call("getCampaignReport", data);

export const runSponsorshipDaily = () => call("adminRunSponsorshipDaily");

// ── Google Ad Manager (plan 7.11) ──────────────────────────────────────────

/** { campaignId } → { plan, creative, lineItemId, delivered }: the line item settings to create in Ad Manager. */
export const getLineItemPlan = (campaignId) =>
  call("adminGetLineItemPlan", { campaignId });

/** { campaignId, lineItemId } → links the Ad Manager line item; the campaign goes live. */
export const linkLineItem = (data) => call("adminLinkLineItem", data);

/** Syncs delivery from Ad Manager now (it also runs hourly). */
export const runGamSync = () => call("adminRunGamSync");

export const AD_SIZES = {
  community_sponsor: [320, 100],
  community_ads: [300, 250],
  platform: [300, 250],
};

/** Checks an ad image is a standard size (1× or 2×), PNG/JPG/GIF, 150 KB or less. */
export async function checkAdImage(file, [w, h]) {
  await waitForAuth();
  if (!["image/png", "image/jpeg", "image/gif"].includes(file.type))
    throw new Error("The image must be a PNG, JPG or GIF.");
  if (file.size > 150 * 1024)
    throw new Error("The image must be 150 KB or smaller.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Couldn't read that image."));
      i.src = url;
    });
    const ok =
      (img.naturalWidth === w && img.naturalHeight === h) ||
      (img.naturalWidth === w * 2 && img.naturalHeight === h * 2);
    if (!ok)
      throw new Error(
        `The image is ${img.naturalWidth}×${
          img.naturalHeight
        }. It must be exactly ${w}×${h} (or ${w * 2}×${h * 2}).`
      );
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Base64 of a file, for uploadAdCreative (sent through the function, so the
// bucket needs no CORS rule for browser uploads).
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("Couldn't read that image."));
    r.readAsDataURL(file);
  });
}

/** Uploads an ad image for a campaign of `type` and returns its public URL. The server re-checks size and format. */
export async function uploadAdImage(file, type) {
  await waitForAuth();
  const { url } = await call("uploadAdCreative", {
    type,
    dataBase64: await fileToBase64(file),
  });
  return url;
}

export async function listForecasts() {
  await waitForAuth();
  const snap = await firestore.collection("communityForecasts").get();
  return snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    updatedAt: toDate(d.data().updatedAt),
  }));
}

export async function listBlocklist() {
  await waitForAuth();
  const snap = await firestore.collection("sponsorBlocklist").get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function addBlocklistEntry(kind, value) {
  await waitForAuth();
  await firestore.collection("sponsorBlocklist").add({
    kind,
    value: value.trim().toLowerCase(),
    addedBy: firebase.auth().currentUser?.uid ?? null,
    addedAt: firebase.firestore.FieldValue.serverTimestamp(),
  });
}

export const removeBlocklistEntry = (id) =>
  firestore.collection("sponsorBlocklist").doc(id).delete();

/** Content Partner communities (where community sponsorship can run). */
export async function listPartnerCommunities() {
  await waitForAuth();
  const rtdb = firebase.database();
  const snap = await rtdb.ref("feed_groups").get();
  const out = [];
  snap.forEach((c) => {
    const v = c.val() ?? {};
    const t = String(v.groupType ?? v.group_type ?? "").toLowerCase();
    // Content Partner communities only: Sponsor Partners are sponsors, not sellers.
    if (t === "partner")
      out.push({
        id: c.key,
        name: v.name ?? c.key,
        ownerId: v.ownerId ?? v.createdBy ?? null,
        type: t,
      });
  });
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** CSV of a campaign report (aggregates only). */
export function reportCsv(report) {
  const rows = [["day", "impressions", "clicks", "ctr"]];
  for (const d of report.days)
    rows.push([d.day, d.impressions, d.clicks, (d.ctr * 100).toFixed(2) + "%"]);
  rows.push([
    "total",
    report.totals.impressions,
    report.totals.clicks,
    (report.totals.ctr * 100).toFixed(2) + "%",
  ]);
  rows.push(["source", "Google Ad Manager"]);
  return rows.map((r) => r.join(",")).join("\n");
}

// ── Phase 4: Stripe Connect payouts, YouTube activity ──────────────────────

/** Sends one pending payout as a Stripe transfer (partner must have finished Stripe setup). */
export const sendPayout = (payoutId) => call("adminSendPayout", { payoutId });

/** Sends every pending payout (optionally one month) to partners set up in Stripe. */
export const sendPendingPayouts = (month) =>
  call("adminSendPendingPayouts", month ? { month } : {});

export const runYoutubeActivity = () => call("adminRunYoutubeActivity");

/**
 * Setup checks CPAdmin can't make itself: Stripe webhooks and live mode, the
 * Stripe balance, AdMob sign-in, the Ad Manager connection and the portal
 * address. Each part carries its own result or error.
 */
export const getProgramSetup = () => call("adminGetProgramSetup");
