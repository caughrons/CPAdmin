// Labels and status logic shared by the Sponsorship pages.

export const PRODUCTS = {
  community_ads: {
    label: "In-house ads",
    long: "In-house ads in a partner community",
    description:
      "300×250 ads in one partner community's ad slots until the impressions are delivered. The partner earns 20%.",
    size: [300, 250],
  },
  community_sponsor: {
    label: "Community Sponsor",
    long: "Community Sponsor month",
    description:
      "A 320×100 banner pinned at the top of one partner community for a calendar month. One sponsor per community per month. The partner earns 20%.",
    size: [320, 100],
  },
  platform: {
    label: "Platform",
    long: "Platform campaign",
    description:
      "300×250 ads across the whole app: Feed, News, Events and Spots, between the dates you set. If a Founding Partner sold it, they earn 25%.",
    size: [300, 250],
  },
};

export const CATEGORY_SUGGESTIONS = [
  "sailing school",
  "charter",
  "marina",
  "boatyard",
  "boat dealer",
  "marine electronics",
  "marine supplies",
  "boat insurance",
  "yacht club",
  "apparel",
  "travel",
  "food and drink",
  "event",
];

/** What a campaign's status means for the person looking at it. */
export function campaignState(c) {
  // Paid, but the partner chose to add the sponsor's ad later.
  if (c.status === "pending_review" && !c.creative)
    return {
      key: "waiting_ad",
      label: "Waiting for partner's ad",
      tone: "default",
      todo: false,
    };
  if (c.status === "pending_review")
    return {
      key: "review",
      label: "Needs review",
      tone: "warning",
      todo: true,
    };
  if (c.status === "approved" && !c.gam?.lineItemId)
    return {
      key: "setup",
      label: "Needs Ad Manager setup",
      tone: "warning",
      todo: true,
    };
  if (c.status === "approved" && c.gam?.error)
    return {
      key: "sync",
      label: "Live · sync problem",
      tone: "error",
      todo: true,
    };
  if (c.status === "approved")
    return { key: "live", label: "Live", tone: "success" };
  if (c.status === "paused")
    return { key: "paused", label: "Paused", tone: "default" };
  if (c.status === "pending_payment")
    return { key: "payment", label: "Awaiting payment", tone: "default" };
  if (c.status === "completed")
    return { key: "ended", label: "Completed", tone: "info" };
  if (c.status === "rejected")
    return { key: "ended", label: "Rejected", tone: "default" };
  if (c.status === "cancelled")
    return { key: "ended", label: "Cancelled", tone: "default" };
  return { key: "other", label: c.status, tone: "default" };
}

export const soldByLabel = (c, names) =>
  c.soldBy?.kind === "founder"
    ? names[c.soldBy.partnerId] ?? "Founding Partner"
    : "CruisaPalooza";

export const AD_UNIT = {
  inline: { code: "cp_inline", text: "cp_inline (300×250, in-list ad slots)" },
  communityTop: {
    code: "cp_community_top",
    text: "cp_community_top (320×100, top of the community)",
  },
};
