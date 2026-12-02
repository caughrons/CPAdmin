import firebase from "firebase/compat/app";
import "firebase/compat/firestore";
import { firebaseConfig } from "@/config";

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const firestore = firebase.firestore();

// The app watches this doc (AppVersionService in the mobile app):
//   { ios: {latestVersion, latestBuild, minBuild, notes, storeUrl}, android: {...} }
// Builds below latestBuild get a dismissible "new version" notice; builds
// below minBuild are blocked until they update.
const CONFIG_REF = firestore.collection("app_config").doc("app_version");

// One doc per user: the version their phone last ran (app 1.0.2+ reports it).
const REPORTS_REF = firestore.collection("client_versions");

export const PLATFORMS = ["ios", "android"];

function toPlatform(raw) {
  return {
    latestVersion: raw?.latestVersion ?? "",
    latestBuild: raw?.latestBuild ?? 0,
    minBuild: raw?.minBuild ?? 0,
    notes: raw?.notes ?? "",
    storeUrl: raw?.storeUrl ?? "",
  };
}

export async function getVersionConfig() {
  const doc = await CONFIG_REF.get();
  const data = doc.data() ?? {};
  return {
    ios: toPlatform(data.ios),
    android: toPlatform(data.android),
    updatedAt: data.updatedAt?.toDate() ?? null,
    updatedBy: data.updatedBy ?? null,
  };
}

export async function saveVersionConfig(platform, values, updatedBy) {
  if (!PLATFORMS.includes(platform)) throw new Error(`Unknown platform ${platform}`);
  await CONFIG_REF.set(
    {
      [platform]: {
        latestVersion: values.latestVersion.trim() || null,
        latestBuild: values.latestBuild,
        minBuild: values.minBuild,
        notes: values.notes.trim() || null,
        storeUrl: values.storeUrl.trim() || null,
      },
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedBy,
    },
    { merge: true }
  );
}

/** Version reports from phones seen in the last `days` days. */
export async function listReports(days = 30) {
  const since = firebase.firestore.Timestamp.fromDate(
    new Date(Date.now() - days * 24 * 60 * 60 * 1000)
  );
  const snap = await REPORTS_REF.where("lastSeenAt", ">=", since).get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      uid: doc.id,
      platform: d.platform ?? "ios",
      version: d.version ?? "",
      build: d.build ?? 0,
      testFlight: d.testFlight === true,
      cpid: d.cpid ?? null,
      lastSeenAt: d.lastSeenAt?.toDate() ?? null,
    };
  });
}
