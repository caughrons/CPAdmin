// Partner Program → Overview: the place to start, written for someone who
// isn't here every day. Three parts:
// 1. Needs attention: what's waiting now, each with the button to go do it.
// 2. Setup checklist: every one-time step in order, with its status checked
//    live where possible (getProgramSetup for what the browser can't see).
// 3. Routine: what to do when, and where things were left.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link as RouterLink } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Chip,
  Grid,
  LinearProgress,
  Link,
  Stack,
  Typography,
} from "@mui/material";
import {
  CheckCircle2,
  Circle,
  CircleAlert,
  CircleDashed,
  RefreshCw,
} from "lucide-react";

import {
  currentConfig,
  getProgramSetup,
  listAlerts,
  listCampaigns,
  listConfigVersions,
  listPartners,
  listPayouts,
  listRevenueMonths,
  money,
} from "@/services/partnerProgramAdmin";
import { Loading, PageHeader, Section, errText, monthLabel } from "./ui";
import { useHelpPanelOpen } from "./help";
import { campaignState } from "./sponsorshipShared";

const SP = "/help/SponsorshipPlaybook.html";
const PY = "/help/PaymentsPlaybook.html";

function monthAdd(month, n) {
  const [y, m] = month.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

const STATUS = {
  done: { label: "Done", color: "success", Icon: CheckCircle2 },
  todo: { label: "To do", color: "warning", Icon: Circle },
  problem: { label: "Problem", color: "error", Icon: CircleAlert },
  check: { label: "Check", color: "info", Icon: CircleDashed },
  later: { label: "When ready", color: "default", Icon: CircleDashed },
  checking: { label: "Checking…", color: "default", Icon: CircleDashed },
};

/** One numbered setup step. */
function Step({ n, item, onConfirm }) {
  const st = STATUS[item.status] ?? STATUS.todo;
  const { Icon } = st;
  return (
    <Box
      sx={{
        display: "flex",
        gap: 3,
        py: 3,
        borderTop: 1,
        borderColor: "divider",
        "&:first-of-type": { borderTop: 0, pt: 0 },
      }}
    >
      <Box
        sx={{
          color: `${
            st.color === "default" ? "text.disabled" : `${st.color}.main`
          }`,
          pt: "2px",
          flexShrink: 0,
        }}
      >
        <Icon size={22} />
      </Box>
      <Box flex={1} minWidth={0}>
        <Stack
          direction="row"
          spacing={2}
          alignItems="center"
          flexWrap="wrap"
          useFlexGap
        >
          <Typography fontWeight={600}>
            {n}. {item.title}
          </Typography>
          <Chip
            size="small"
            label={st.label}
            color={st.color}
            variant={item.status === "done" ? "outlined" : "filled"}
          />
        </Stack>
        <Typography variant="body2" color="text.secondary" mt={1}>
          {item.detail}
        </Typography>
        {item.error && (
          <Typography
            variant="body2"
            color="error"
            mt={1}
            sx={{ overflowWrap: "anywhere" }}
          >
            {item.error}
          </Typography>
        )}
      </Box>
      <Stack
        direction="column"
        spacing={1}
        alignItems="flex-end"
        flexShrink={0}
      >
        {item.action &&
          (item.action.to ? (
            <Button
              size="small"
              variant={item.status === "done" ? "text" : "contained"}
              component={RouterLink}
              to={item.action.to}
            >
              {item.action.label}
            </Button>
          ) : (
            <Button
              size="small"
              variant={item.status === "done" ? "text" : "contained"}
              href={item.action.href}
              target="_blank"
              rel="noopener"
            >
              {item.action.label} ↗
            </Button>
          ))}
        {item.help && (
          <Link
            variant="caption"
            href={item.help}
            target="_blank"
            rel="noopener"
          >
            How to do it ↗
          </Link>
        )}
        {onConfirm && (item.status === "check" || item.confirmed) && (
          <Link component="button" variant="caption" onClick={onConfirm}>
            {item.confirmed ? "Undo" : "I've checked this"}
          </Link>
        )}
      </Stack>
    </Box>
  );
}

const CONFIRMED_KEY = "cpadmin.partnerSetup.confirmed";
const readConfirmed = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(CONFIRMED_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
};

function ProgramOverview() {
  const helpOpen = useHelpPanelOpen();
  // "Check" steps CPAdmin can't verify: the user confirms them (remembered in this browser).
  const [confirmed, setConfirmed] = useState(readConfirmed);
  const toggleConfirmed = (title) =>
    setConfirmed((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      localStorage.setItem(CONFIRMED_KEY, JSON.stringify([...next]));
      return next;
    });
  const [data, setData] = useState(null);
  const [setup, setSetup] = useState(null);
  const [setupError, setSetupError] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    setSetup(null);
    setSetupError(null);
    getProgramSetup().then(setSetup, (e) => setSetupError(errText(e)));
    try {
      const [p, versions, campaigns, months, payouts, alerts] =
        await Promise.all([
          listPartners(),
          listConfigVersions(),
          listCampaigns(),
          listRevenueMonths(),
          listPayouts(),
          listAlerts(),
        ]);
      setData({
        partners: p.partners ?? [],
        cfg: currentConfig(versions) ?? {},
        campaigns,
        months,
        payouts,
        alerts,
      });
    } catch (e) {
      setError(errText(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const view = useMemo(() => {
    if (!data) return null;
    const { partners, cfg, campaigns, months, payouts, alerts } = data;
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;
    const start = cfg.programStartMonth ?? null;
    const lastClosed =
      months
        .filter((m) => m.status === "closed")
        .map((m) => m.id)
        .sort()
        .pop() ?? null;
    const next = start ? (lastClosed ? monthAdd(lastClosed, 1) : start) : null;
    const nextRow = months.find((m) => m.id === next) ?? null;
    const states = campaigns.map(campaignState);
    const pending = payouts.filter((p) => p.status === "pending");
    return {
      cfg,
      start,
      lastClosed,
      next,
      nextReady: next && next < currentMonth,
      nextFinalized: nextRow?.status === "finalized",
      review: states.filter((s) => s.key === "review").length,
      gamSetup: states.filter((s) => s.key === "setup").length,
      syncProblems: states.filter((s) => s.key === "sync").length,
      pendingCount: pending.length,
      pendingTotal: pending.reduce((s, p) => s + p.amountCents, 0),
      openAlerts: alerts.filter((a) => !a.acknowledged).length,
      active: partners.filter((p) => p.status === "active"),
      invited: partners.filter((p) => p.status === "invited"),
      inactive: partners.filter((p) => p.status === "inactive"),
      founders: partners.filter(
        (p) =>
          p.founding &&
          ["active", "winding_down"].includes(p.founding.status) &&
          p.status !== "removed"
      ),
      stripeReadyPartners: partners.filter(
        (p) => p.payout?.connectStatus === "enabled"
      ).length,
      maxSeats: cfg.maxFoundingPartners ?? 5,
    };
  }, [data]);

  // What's waiting, most urgent first.
  const attention = useMemo(() => {
    if (!view) return [];
    const out = [];
    if (view.review)
      out.push({
        tone: "warning",
        text: `${view.review} partner booking${
          view.review > 1 ? "s" : ""
        } paid and waiting for your review.`,
        to: "/partner-program/sponsorship?filter=todo",
        label: "Review",
      });
    if (view.gamSetup)
      out.push({
        tone: "warning",
        text: `${view.gamSetup} approved campaign${
          view.gamSetup > 1 ? "s aren't" : " isn't"
        } serving yet: set up in Ad Manager and link the line item.`,
        to: "/partner-program/sponsorship?filter=todo",
        label: "Set up",
      });
    if (view.syncProblems)
      out.push({
        tone: "error",
        text: `${view.syncProblems} live campaign${
          view.syncProblems > 1 ? "s have" : " has"
        } an Ad Manager sync problem.`,
        to: "/partner-program/sponsorship?filter=todo",
        label: "Look",
      });
    if (view.next && view.nextReady && view.nextFinalized)
      out.push({
        tone: "warning",
        text: `${monthLabel(
          view.next
        )} is finalized: close it to create statements and payouts.`,
        to: "/partner-program/revenue",
        label: "Close month",
      });
    else if (view.next && view.nextReady)
      out.push({
        tone: "warning",
        text: `${monthLabel(
          view.next
        )} needs finalizing: enter what AdMob paid (AdMob pays around the 21st of the following month).`,
        to: "/partner-program/revenue",
        label: "Finalize",
      });
    if (view.pendingCount)
      out.push({
        tone: "warning",
        text: `${view.pendingCount} payout${
          view.pendingCount > 1 ? "s" : ""
        } waiting to be paid: ${money(view.pendingTotal)}.`,
        to: "/partner-program/payouts",
        label: "Pay",
      });
    if (view.openAlerts)
      out.push({
        tone: "info",
        text: `${view.openAlerts} open program alert${
          view.openAlerts > 1 ? "s" : ""
        }.`,
        to: "/partner-program/alerts",
        label: "Alerts",
      });
    if (view.inactive.length)
      out.push({
        tone: "info",
        text: `${view.inactive.length} partner${
          view.inactive.length > 1 ? "s are" : " is"
        } inactive (below the posting minimum); their in-house ads are paused.`,
        to: "/partner-program/partners?filter=attention",
        label: "Partners",
      });
    if (view.invited.length)
      out.push({
        tone: "info",
        text: `${view.invited.length} invited partner${
          view.invited.length > 1 ? "s haven't" : " hasn't"
        } accepted the agreement yet (they do it in the app).`,
        to: "/partner-program/partners?filter=invited",
        label: "Partners",
      });
    return out;
  }, [view]);

  // Every one-time step, in the order to do them.
  const groups = useMemo(() => {
    if (!view) return [];
    const s = setup;
    const live = (fn) =>
      s
        ? fn(s)
        : setupError
        ? { status: "problem", error: `Couldn't check: ${setupError}` }
        : { status: "checking" };
    const gamApi = s?.gam?.api;
    return [
      {
        title: "Program basics",
        items: [
          {
            title: "Publish the partner agreement",
            status: view.cfg.agreement?.version ? "done" : "todo",
            detail: view.cfg.agreement?.version
              ? `Version ${view.cfg.agreement.version} is published.`
              : "Partners can't start (or book ads) until they accept an agreement. Add its version and web address.",
            action: {
              label: "Program Settings",
              to: "/partner-program/settings",
            },
            help: `${PY}#setup`,
          },
          {
            title: "Match the program timezone to AdMob",
            status: "check",
            detail: `Currently ${
              view.cfg.timezone ?? "America/Los_Angeles"
            }. It should be AdMob's reporting timezone so months line up with what AdMob pays.`,
            action: {
              label: "Program Settings",
              to: "/partner-program/settings",
            },
          },
        ],
      },
      {
        title: "Sponsored ads (Google Ad Manager)",
        items: [
          {
            title: "Connect Google Ad Manager",
            ...live((x) =>
              !x.gam.networkCode
                ? {
                    status: "todo",
                    detail:
                      "No Ad Manager network code is set in app_config/ads.",
                  }
                : gamApi?.ok
                ? {
                    status: "done",
                    detail: `Connected to network ${x.gam.networkCode} (${
                      gamApi.value.displayName ?? "Ad Manager"
                    }). Ad units ${
                      x.gam.adUnits
                        ? "are set"
                        : "are missing in app_config/ads"
                    }.`,
                  }
                : {
                    status: "problem",
                    detail: `Network ${x.gam.networkCode} didn't answer. Campaigns can't be linked or synced.`,
                    error: gamApi?.error,
                  }
            ),
            help: `${SP}#setup`,
          },
        ],
      },
      {
        title: "Partners",
        items: [
          {
            title: "Invite Content Partners",
            status: view.active.length ? "done" : "todo",
            detail: `${view.active.length} active${
              view.invited.length
                ? `, ${view.invited.length} invited (waiting to accept in the app)`
                : ""
            }. Each needs their own Content Partner community.`,
            action: { label: "Partners", to: "/partner-program/partners" },
            help: `${SP}#partner-ready`,
          },
          {
            title: "Seat Founding Partners",
            status: view.founders.length ? "done" : "todo",
            detail: `${view.founders.length} of ${view.maxSeats} seats filled. Any open seat can be filled until program month 1; after that only as a replacement.`,
            action: { label: "Partners", to: "/partner-program/partners" },
          },
        ],
      },
      {
        title: "Getting paid and paying (Stripe, AdMob, portal)",
        items: [
          {
            title: "Stripe in live mode",
            ...live((x) =>
              x.stripe.live
                ? {
                    status: "done",
                    detail: "Payments and payouts move real money.",
                  }
                : {
                    status: "check",
                    detail: "Stripe is in test mode: no real money moves.",
                  }
            ),
          },
          {
            title: "Turn on Stripe Connect",
            status: view.stripeReadyPartners ? "done" : "check",
            detail: view.stripeReadyPartners
              ? `${view.stripeReadyPartners} partner${
                  view.stripeReadyPartners > 1 ? "s have" : " has"
                } finished payout setup, so Connect works.`
              : "Needed to pay partners through Stripe. In Stripe: Connect → set up as a platform with Express accounts, and turn on 1099 tax reporting. Partners can be paid by bank transfer until then.",
            action: {
              label: "Stripe Connect",
              href: "https://dashboard.stripe.com/connect/accounts/overview",
            },
            help: `${PY}#setup`,
          },
          {
            title: "Add the Stripe webhook for partner bookings",
            ...live((x) =>
              x.stripe.sponsorshipWebhook
                ? {
                    status: "done",
                    detail: "Partner payments are confirmed automatically.",
                  }
                : {
                    status: "todo",
                    detail:
                      "Without it, a partner's card payment never confirms and their booking stays “Awaiting payment”. Blocks partner bookings.",
                  }
            ),
            action: {
              label: "Stripe webhooks",
              href: "https://dashboard.stripe.com/webhooks",
            },
            help: `${PY}#setup`,
          },
          {
            title: "Add the Stripe webhook for partner payout setup",
            ...live((x) =>
              x.stripe.connectWebhook
                ? {
                    status: "done",
                    detail:
                      "Partners' payout setup status updates automatically.",
                  }
                : {
                    status: "todo",
                    detail:
                      "Keeps each partner's payout setup status current. Without it the status only refreshes when they open the portal's Payouts page.",
                  }
            ),
            action: {
              label: "Stripe webhooks",
              href: "https://dashboard.stripe.com/webhooks",
            },
            help: `${PY}#setup`,
          },
          {
            title: "Connect the partner portal's address",
            ...live((x) =>
              x.portal.reachable
                ? { status: "done", detail: `${x.portal.url} loads.` }
                : {
                    status: "todo",
                    detail: `${x.portal.url} doesn't load yet. Stripe sends partners there after paying and after payout setup. Until it's connected, give partners https://cruisapalooza-partners.web.app.`,
                  }
            ),
            action: {
              label: "Firebase Hosting",
              href: "https://console.firebase.google.com/project/cruisapalooza-5779c/hosting/sites",
            },
            help: `${PY}#setup`,
          },
          {
            title: "Connect AdMob reporting",
            ...live((x) =>
              x.admob.configured
                ? {
                    status: "done",
                    detail: "AdMob estimates import every morning.",
                  }
                : {
                    status: "todo",
                    detail:
                      "Imports AdMob's daily estimates automatically. Until then you can still finalize each month by hand with the amount AdMob paid.",
                  }
            ),
            help: `${PY}#setup`,
          },
        ],
      },
      {
        title: "Start the program",
        items: [
          {
            title: "Set program month 1",
            status: view.start ? "done" : "later",
            detail: view.start
              ? `The program started in ${monthLabel(view.start)}.`
              : "Only when you're ready to start the Founding Growth Program. It starts the founders' pool, bonuses and minimums (partner credits and community ad earnings can be paid before it), and after it founding seats can only be refilled as replacements. Do it after the steps above.",
            action: {
              label: "Program Settings",
              to: "/partner-program/settings",
            },
            help: `${PY}#close`,
          },
        ],
      },
    ];
  }, [view, setup, setupError]);

  // A "Check" step the user has confirmed counts as done.
  for (const g of groups)
    for (const it of g.items)
      if (it.status === "check" && confirmed.has(it.title)) {
        it.status = "done";
        it.confirmed = true;
        it.detail = `${it.detail} You confirmed this.`;
      }
  const allItems = groups.flatMap((g) => g.items);
  const required = allItems.filter((i) => i.status !== "later");
  const doneCount = required.filter((i) => i.status === "done").length;
  const stepsLeft = setup || setupError ? required.length - doneCount : 0;
  const attentionAll = stepsLeft
    ? [
        ...attention,
        {
          tone: "info",
          text: `${stepsLeft} setup step${
            stepsLeft > 1 ? "s" : ""
          } not done yet. See the Setup checklist below.`,
          scroll: true,
          label: "Show",
        },
      ]
    : attention;
  let n = 0;

  return (
    <React.Fragment>
      <Helmet title="Partner Program" />
      <PageHeader
        title="Partner Program"
        subtitle="Start here. What needs doing now, the one-time setup in order, and the routine. Each item links to the page where you do it and to the step-by-step help."
        help={{ doc: "payments", section: "calendar" }}
        actions={
          <Button startIcon={<RefreshCw size={16} />} onClick={load}>
            Refresh
          </Button>
        }
      />
      {error && (
        <Alert severity="error" sx={{ mb: 6 }}>
          {error}
        </Alert>
      )}
      {!view ? (
        <Loading />
      ) : (
        <Grid container spacing={6} alignItems="flex-start">
          <Grid size={{ xs: 12, lg: helpOpen ? 12 : 7 }}>
            <Section
              title="Needs attention"
              description={
                attentionAll.length ? "Most urgent first." : undefined
              }
            >
              {attentionAll.length === 0 ? (
                <Stack
                  direction="row"
                  spacing={2}
                  alignItems="center"
                  color="success.main"
                >
                  <CheckCircle2 size={20} />
                  <Typography>
                    Nothing is waiting. Come back after the 21st to close last
                    month.
                  </Typography>
                </Stack>
              ) : (
                <Stack spacing={2}>
                  {attentionAll.map((a) => (
                    <Alert
                      key={a.text}
                      severity={a.tone}
                      action={
                        <Button
                          color="inherit"
                          size="small"
                          {...(a.scroll
                            ? {
                                onClick: () =>
                                  document
                                    .getElementById("setup-checklist")
                                    ?.scrollIntoView({ behavior: "smooth" }),
                              }
                            : { component: RouterLink, to: a.to })}
                        >
                          {a.label}
                        </Button>
                      }
                    >
                      {a.text}
                    </Alert>
                  ))}
                </Stack>
              )}
            </Section>

            <Section
              title="Setup checklist"
              sx={{ scrollMarginTop: 16 }}
              id="setup-checklist"
              description="Do these once, top to bottom. Statuses are checked live where possible; “Check” means CPAdmin can't see it, so confirm it yourself."
              action={
                <Typography
                  variant="body2"
                  color="text.secondary"
                  whiteSpace="nowrap"
                >
                  {doneCount} of {required.length} done
                </Typography>
              }
            >
              <LinearProgress
                variant="determinate"
                value={
                  required.length ? (doneCount / required.length) * 100 : 0
                }
                sx={{ height: 8, borderRadius: 4, mb: 4 }}
              />
              {groups.map((g) => (
                <Box key={g.title} mb={4}>
                  <Typography variant="overline" color="text.secondary">
                    {g.title}
                  </Typography>
                  {g.items.map((item) => {
                    n += 1;
                    return (
                      <Step
                        key={item.title}
                        n={n}
                        item={item}
                        onConfirm={() => toggleConfirmed(item.title)}
                      />
                    );
                  })}
                </Box>
              ))}
            </Section>
          </Grid>

          <Grid size={{ xs: 12, lg: helpOpen ? 12 : 5 }}>
            <Section title="Where things stand">
              <Stack spacing={2}>
                <Typography variant="body2">
                  <b>Partners:</b> {view.active.length} active,{" "}
                  {view.founders.length} of {view.maxSeats} founding seats
                  filled
                </Typography>
                <Typography variant="body2">
                  <b>Program:</b>{" "}
                  {view.start
                    ? `started ${monthLabel(view.start)}`
                    : "not started (month 1 not set)"}
                </Typography>
                <Typography variant="body2">
                  <b>Last month closed:</b>{" "}
                  {view.lastClosed ? monthLabel(view.lastClosed) : "none yet"}
                  {view.next ? ` · next: ${monthLabel(view.next)}` : ""}
                </Typography>
                <Typography variant="body2">
                  <b>Payouts waiting:</b>{" "}
                  {view.pendingCount
                    ? `${view.pendingCount} (${money(view.pendingTotal)})`
                    : "none"}
                </Typography>
                <Typography variant="body2">
                  <b>Stripe balance:</b>{" "}
                  {setup?.stripe?.balance?.ok
                    ? `${money(
                        setup.stripe.balance.value.availableCents
                      )} available${
                        setup.stripe.balance.value.pendingCents
                          ? `, ${money(
                              setup.stripe.balance.value.pendingCents
                            )} on the way`
                          : ""
                      }`
                    : setup
                    ? "couldn't read"
                    : "checking…"}
                </Typography>
              </Stack>
            </Section>

            <Section
              title="Routine"
              description="You don't need to be here every day. This is everything that recurs."
            >
              <Typography variant="subtitle2" mb={1}>
                Every week or two (about 10 minutes)
              </Typography>
              <Box
                component="ol"
                sx={{ m: 0, pl: 5, mb: 4, "& li": { mb: 1 } }}
              >
                <li>
                  <Typography variant="body2">
                    Open this page and clear <b>Needs attention</b>, top to
                    bottom.
                  </Typography>
                </li>
                <li>
                  <Typography variant="body2">
                    Partner bookings: review within a day or two of payment; the
                    partner is waiting.
                  </Typography>
                </li>
              </Box>
              <Typography variant="subtitle2" mb={1}>
                Each month, after the 21st
              </Typography>
              <Box
                component="ol"
                sx={{ m: 0, pl: 5, mb: 4, "& li": { mb: 1 } }}
              >
                <li>
                  <Typography variant="body2">
                    AdMob → Payments: note what AdMob paid for last month.
                  </Typography>
                </li>
                <li>
                  <Typography variant="body2">
                    <Link component={RouterLink} to="/partner-program/revenue">
                      Revenue &amp; Close
                    </Link>
                    : <b>Finalize</b> with that amount, then{" "}
                    <b>Review and close</b>.
                  </Typography>
                </li>
                <li>
                  <Typography variant="body2">
                    Stripe → Balances: add funds to cover what's “Ready to send
                    by Stripe”.
                  </Typography>
                </li>
                <li>
                  <Typography variant="body2">
                    <Link component={RouterLink} to="/partner-program/payouts">
                      Payouts
                    </Link>
                    : <b>Send by Stripe</b>; pay the rest by bank and{" "}
                    <b>Mark paid</b>.
                  </Typography>
                </li>
              </Box>
              <Typography variant="subtitle2" mb={1}>
                When it happens
              </Typography>
              <Box component="ul" sx={{ m: 0, pl: 5, "& li": { mb: 1 } }}>
                <li>
                  <Typography variant="body2">
                    <b>You sell an ad:</b> invoice the sponsor (Stripe), then{" "}
                    <Link
                      component={RouterLink}
                      to="/partner-program/sponsorship/new"
                    >
                      New campaign
                    </Link>{" "}
                    → set it up in Ad Manager → link it.{" "}
                    <Link href={`${SP}#paths`} target="_blank" rel="noopener">
                      Steps ↗
                    </Link>
                  </Typography>
                </li>
                <li>
                  <Typography variant="body2">
                    <b>A partner joins:</b>{" "}
                    <Link component={RouterLink} to="/partner-program/partners">
                      Partners
                    </Link>{" "}
                    → Invite → they accept in the app → seat them if they're a
                    founder.{" "}
                    <Link
                      href={`${SP}#partner-ready`}
                      target="_blank"
                      rel="noopener"
                    >
                      Steps ↗
                    </Link>
                  </Typography>
                </li>
                <li>
                  <Typography variant="body2">
                    <b>A campaign ends or a sponsor cancels:</b> campaign page →
                    Manage.{" "}
                    <Link href={`${PY}#refunds`} target="_blank" rel="noopener">
                      Refunds ↗
                    </Link>
                  </Typography>
                </li>
              </Box>
            </Section>

            <Section title="Help">
              <Stack spacing={1}>
                <Link href={SP} target="_blank" rel="noopener">
                  Sponsorship Playbook ↗
                </Link>
                <Typography variant="body2" color="text.secondary">
                  Selling ads, Ad Manager setup step by step, running campaigns.
                </Typography>
                <Link href={PY} target="_blank" rel="noopener" sx={{ pt: 2 }}>
                  Payments Playbook ↗
                </Link>
                <Typography variant="body2" color="text.secondary">
                  Money in and out, the monthly close, paying partners, the
                  partner portal.
                </Typography>
              </Stack>
            </Section>
          </Grid>
        </Grid>
      )}
    </React.Fragment>
  );
}

export default ProgramOverview;
