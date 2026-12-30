import React, { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, Box, Button, Card, CardContent, Chip, Divider, Stack, Typography } from "@mui/material";
import { auth, call, money } from "../firebase";
import { usePortal } from "../App";
import { fmt, Loading, PageTitle, Stat, Step } from "../ui";
import { CampaignList, PricingNote, ProductCards, useSponsorshipData } from "./Sponsorships";

export default function Home() {
  const { me } = usePortal();
  const { options, optionsError, campaigns } = useSponsorshipData();
  const [payout, setPayout] = useState(null);
  const [ads, setAds] = useState(null);
  useEffect(() => {
    call("getConnectStatus").then(setPayout).catch(() => setPayout({ status: "unknown" }));
    call("getContentPartnerAdDashboard").then(setAds).catch(() => setAds(null));
  }, []);

  // Partners are known by their CP ID, always shown with its tilde.
  const name = me.cpid ? "~" + me.cpid : auth.currentUser?.displayName?.split(" ")[0];
  const badge = me.badge === "founding" ? "Founding Partner" : "Content Partner";
  const live = campaigns?.filter((c) => c.status === "approved" || c.status === "pending_review").length ?? 0;

  const steps = [
    { done: true, title: "Accept the partner agreement", body: "Done." },
    {
      done: !!me.communityId,
      title: "Set up your partner community",
      body: me.communityId
        ? `Linked: ${options?.communityName ?? "your community"}.`
        : "In the CruisaPalooza app, create a community and turn on “Designate as provider community” (or turn it on for one you already own). It links here automatically.",
    },
    {
      done: payout?.status === "enabled",
      title: "Set up payouts",
      body: payout?.status === "enabled"
        ? "Ready. Earnings are paid to your bank through Stripe."
        : "Add your bank and tax details with Stripe so we can pay you. Takes about 5 minutes.",
      action: payout && payout.status !== "enabled" && (
        <Button component={RouterLink} to="/payouts" variant="outlined" size="small">
          {payout.status === "not_started" ? "Set up" : "Finish"}
        </Button>
      ),
    },
    {
      done: (campaigns?.length ?? 0) > 0,
      title: "Book your first sponsorship",
      body: "Sell a Community Sponsor month or in-feed ads to a local business, then book it here.",
      action: me.communityId && !(campaigns?.length) && (
        <Button component={RouterLink} to="/sponsorships" variant="outlined" size="small">Start</Button>
      ),
    },
  ];
  const remaining = steps.filter((s) => !s.done).length;

  return (
    <>
      <PageTitle
        title={name ? `Welcome, ${name}` : "Welcome"}
        subtitle={
          <Stack direction="row" spacing={1} alignItems="center" component="span" flexWrap="wrap" useFlexGap>
            <Chip size="small" color="secondary" label={badge} />
            {options?.communityName && <span>{options.communityName}</span>}
            {me.status === "inactive" && <Chip size="small" color="warning" label="Inactive" />}
          </Stack>
        }
      />

      {me.status === "inactive" && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          Your partner status is inactive because you've posted to all of CruisaPalooza less than the minimum. In-feed ads in your
          community are paused and new bookings are off until you're active again. Keep posting with “Show to all of CruisaPalooza” on.
        </Alert>
      )}

      {campaigns?.filter((c) => c.status === "pending_review" && !c.creative).map((c) => (
        <Alert key={c.id} severity="warning" sx={{ mb: 2, alignItems: "center", "& .MuiAlert-message": { flex: 1 } }}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ xs: "flex-start", sm: "center" }} justifyContent="space-between">
            <span><b>{c.sponsorName}</b> is paid but has no ad yet. Add it so we can review it.</span>
            <Button component={RouterLink} to={`/campaigns/${c.id}`} variant="contained" color="warning" size="small" sx={{ whiteSpace: "nowrap", flexShrink: 0 }}>
              Add the ad
            </Button>
          </Stack>
        </Alert>
      ))}

      {(remaining > 0 || !payout || !campaigns) && (
        <Card sx={{ mb: 4 }}>
          <CardContent sx={{ p: 3 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="baseline">
              <Typography variant="h6" component="h2">Getting started</Typography>
              {payout && campaigns && <Typography variant="body2" color="text.secondary">{steps.length - remaining} of {steps.length} done</Typography>}
            </Stack>
            {steps.map((s, i) => (
              <React.Fragment key={s.title}>
                {i > 0 && <Divider />}
                <Step n={i + 1} done={s.done} title={s.title} action={s.action}>{s.body}</Step>
              </React.Fragment>
            ))}
          </CardContent>
        </Card>
      )}

      {options && (
        <>
          <Typography variant="h6" component="h2" mb={2}>Your community</Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} mb={1}>
            <Stat label="Visits a month" value={fmt(options.forecast.visitsPerMonth)} hint="Average over the last 28 days" />
            <Stat label="Ad views a day" value={fmt(options.inHouse.estimatedDailyImpressions)} hint="In-feed ad slots seen per day" />
            <Stat label="Active sponsorships" value={fmt(live)} hint="Live or in review" />
          </Stack>
          <Typography variant="body2" color="text.secondary" mb={5}>Use these numbers when you pitch a sponsor: they show how many people see your community.</Typography>

          {ads?.eligible && (
            <>
              <Typography variant="h6" component="h2" mb={2}>Community ad earnings</Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2} mb={1}>
                <Stat
                  label="Status"
                  value={ads.earning ? "Earning" : "Not yet"}
                  hint={`${Number(ads.averagePerWeek ?? 0).toFixed(1)} posts to everyone a week (minimum ${ads.minPostsPerWeek})`}
                />
                <Stat label={`Ads counted, ${ads.month}`} value={fmt(ads.countedAds)} hint={`${(ads.rateBps / 100).toFixed(0)}% share of their value`} />
                <Stat label="Estimate so far" value={money(ads.estimateCents)} hint={`Carried balance ${money(ads.carriedCents)}`} />
              </Stack>
              <Typography variant="body2" color="text.secondary" mb={5}>
                You earn a share of the AdMob ads shown in your community feed to its members, paid once your balance reaches {money(ads.minPayoutCents)}.
                {ads.hold ? " Payouts are on hold while we review your community's ad activity." : ""}
              </Typography>
            </>
          )}

          <Typography variant="h6" component="h2" mb={2}>Sell a sponsorship</Typography>
          {options.inactiveReason && <Alert severity="warning" sx={{ mb: 2 }}>{options.inactiveReason}</Alert>}
          <ProductCards options={options} />
          <PricingNote />
        </>
      )}
      {!options && !optionsError && <Loading />}

      {campaigns?.length > 0 && (
        <Box mt={6}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6" component="h2">Recent sponsorships</Typography>
            <Button component={RouterLink} to="/sponsorships">See all</Button>
          </Stack>
          <CampaignList campaigns={campaigns} limit={3} />
        </Box>
      )}
    </>
  );
}
