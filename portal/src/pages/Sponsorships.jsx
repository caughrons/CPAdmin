import React, { useEffect, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { call, money } from "../firebase";
import { BRAND } from "../theme";
import { CampaignChip, errText, fmt, Loading, PageTitle, productLabel } from "../ui";

export function useSponsorshipData() {
  const [options, setOptions] = useState(null);
  const [optionsError, setOptionsError] = useState(null);
  const [campaigns, setCampaigns] = useState(null);
  useEffect(() => {
    call("getSponsorshipOptions").then(setOptions).catch((e) => setOptionsError(errText(e)));
    call("listMyCampaigns").then((r) => setCampaigns(r.campaigns ?? [])).catch(() => setCampaigns([]));
  }, []);
  return { options, optionsError, campaigns };
}

/** The two things a partner can sell, explained, with a Book button each. */
/**
 * How the Community Sponsor price was worked out, in words: the community's
 * monthly visits × the per-1,000 rate, plus the premium, with a minimum.
 */
export function sponsorPriceExplained(options) {
  const p = options.communitySponsor.pricing;
  if (!p) return "Priced from your community's traffic, with a minimum.";
  const premium = Math.round(p.premiumBps / 100);
  const base = `${fmt(p.visitsPerMonth)} visits a month × ${money(p.cpmCents)} per 1,000 visits, plus ${premium}% = ${money(p.formulaFeeCents)}`;
  return p.formulaFeeCents < p.minFeeCents
    ? `${base}, so the ${money(p.minFeeCents)} minimum applies.`
    : `${base}.`;
}

export function ProductCards({ options }) {
  const products = [
    {
      type: "community_sponsor",
      name: "Community Sponsor",
      price: money(options.communitySponsor.feeCents),
      unit: "for a calendar month",
      what: "One sponsor's 320×100 banner is pinned at the top of your community for a whole month. Only one sponsor per month.",
      priceNote: `Based on your community's traffic: ${sponsorPriceExplained(options)} The price rises as your community grows, and is fixed when you book.`,
      best: "Best for: a headline sponsor who wants to own your community for a month.",
      cta: "Book a month",
    },
    {
      type: "community_ads",
      name: "In-feed ads",
      price: `${money(options.inHouse.cpmCents)}`,
      unit: "per 1,000 impressions",
      priceNote: "A flat rate, whatever your traffic.",
      what: `A sponsor's 300×250 ad shows in your community's feed until every impression you bought has been shown. Minimum ${fmt(options.inHouse.minImpressions)} impressions (${money((options.inHouse.minImpressions * options.inHouse.cpmCents) / 1000)}).`,
      best: "Best for: sponsors who want a set number of views, at their own pace. You can run ads for several sponsors at once.",
      cta: "Buy impressions",
      full: options.inHouse.available != null && options.inHouse.available < options.inHouse.minImpressions,
      room: options.inHouse.available != null
        ? options.inHouse.available < options.inHouse.minImpressions
          ? "Fully booked for now. More opens up as running ads are shown."
          : `Up to ${fmt(options.inHouse.available)} more impressions available.`
        : null,
    },
  ];
  return (
    <Box display="grid" gridTemplateColumns={{ xs: "1fr", md: "1fr 1fr" }} gap={2}>
      {products.map((p) => (
        <Card key={p.type} sx={{ display: "flex", flexDirection: "column" }}>
          <CardContent sx={{ flex: 1, p: 3 }}>
            <Typography variant="h6" component="h3">{p.name}</Typography>
            <Stack direction="row" alignItems="baseline" spacing={1} mt={1}>
              <Typography sx={{ fontSize: 28, fontWeight: 700, color: BRAND.navy }}>{p.price}</Typography>
              <Typography color="text.secondary">{p.unit}</Typography>
            </Stack>
            <Typography variant="body2" color="text.secondary" mt={0.5}>{p.priceNote}</Typography>
            <Typography mt={1.5}>{p.what}</Typography>
            <Typography variant="body2" color="text.secondary" mt={1}>{p.best}</Typography>
            {p.room && <Typography variant="body2" fontWeight={600} color={p.full ? "warning.main" : BRAND.ocean} mt={1}>{p.room}</Typography>}
          </CardContent>
          <Box px={3} pb={3}>
            <Button variant="contained" size="large" fullWidth component={RouterLink} to={`/book/${p.type}`} disabled={!options.canBook || p.full}>
              {p.cta}
            </Button>
          </Box>
        </Card>
      ))}
    </Box>
  );
}

export function PricingNote() {
  return (
    <Box mt={2} sx={{ bgcolor: "#fff", border: 1, borderColor: "divider", borderRadius: 3, p: 2.5 }}>
      <Typography fontWeight={600} mb={0.5}>How pricing works</Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5, color: "text.secondary", "& li": { mb: 0.5 } }}>
        <li>The prices above are what <b>you pay CruisaPalooza</b> to run the sponsorship in your community.</li>
        <li>You decide what to <b>charge your sponsor</b>, bill them yourself, and keep everything they pay you.</li>
        <li>The Community Sponsor price is worked out from your community's traffic over the last 28 days (minimum shown above). In-feed ads are a flat rate.</li>
        <li>Every sponsorship is reviewed before it runs and is labelled “Sponsored” in the app. If we don't approve it, you get a full refund.</li>
      </Box>
    </Box>
  );
}

/** Sponsorships still in progress (the rest are past). */
export const isActive = (c) => ["pending_payment", "pending_review", "approved", "paused"].includes(c.status);

/**
 * The quick "same sponsor again" action for one of the partner's own
 * sponsorships: the booking page opens with the sponsor and ad filled in.
 */
export function rebookAction(c) {
  if (!c.mine || c.status === "pending_payment") return null;
  if (c.type === "community_sponsor") return { to: `/book/community_sponsor?from=${c.id}`, label: "Book another month" };
  return {
    to: `/book/community_ads?from=${c.id}`,
    label: ["pending_review", "approved", "paused"].includes(c.status) ? "Add more impressions" : "Book again",
  };
}

function RebookButton({ c, fullWidth }) {
  const a = rebookAction(c);
  if (!a) return null;
  return (
    <Button size="small" variant="outlined" component={RouterLink} to={a.to} fullWidth={fullWidth} onClick={(e) => e.stopPropagation()}>
      {a.label}
    </Button>
  );
}

export function CampaignList({ campaigns, limit }) {
  const navigate = useNavigate();
  const phone = useMediaQuery("(max-width:720px)");
  const rows = limit ? campaigns.slice(0, limit) : campaigns;
  if (phone) {
    return (
      <Stack spacing={1.5}>
        {rows.map((c) => (
          <Card key={c.id}>
            <CardActionArea component={RouterLink} to={`/campaigns/${c.id}`}>
              <CardContent>
                <Stack direction="row" justifyContent="space-between" spacing={1}>
                  <Typography fontWeight={600}>{c.sponsorName}</Typography>
                  <CampaignChip c={c} />
                </Stack>
                <Typography variant="body2" color="text.secondary" mt={0.5}>{productLabel(c)}</Typography>
                {c.type !== "community_sponsor" && (
                  <Typography variant="body2" color="text.secondary">{fmt(c.deliveredImpressions)} delivered</Typography>
                )}
              </CardContent>
            </CardActionArea>
            {rebookAction(c) && <Box px={2} pb={2}><RebookButton c={c} fullWidth /></Box>}
          </Card>
        ))}
      </Stack>
    );
  }
  return (
    <Card>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell>Sponsor</TableCell>
            <TableCell>What</TableCell>
            <TableCell align="right">Delivered</TableCell>
            <TableCell>Status</TableCell>
            <TableCell />
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((c) => (
            <TableRow key={c.id} hover sx={{ cursor: "pointer" }} onClick={() => navigate(`/campaigns/${c.id}`)}>
              <TableCell sx={{ fontWeight: 600 }}>{c.sponsorName}</TableCell>
              <TableCell>{productLabel(c)}</TableCell>
              <TableCell align="right">{c.type === "community_sponsor" ? "—" : fmt(c.deliveredImpressions)}</TableCell>
              <TableCell><CampaignChip c={c} /></TableCell>
              <TableCell align="right"><RebookButton c={c} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

export default function Sponsorships() {
  const { options, optionsError, campaigns } = useSponsorshipData();
  const [showPast, setShowPast] = useState(false);
  const active = campaigns?.filter(isActive) ?? [];
  const past = campaigns?.filter((c) => !isActive(c)) ?? [];
  return (
    <>
      <PageTitle
        title="Sponsorships"
        subtitle="Follow the sponsorships you've booked, book again for a sponsor in a couple of clicks, or sell a new one."
        action={
          <Button variant="contained" onClick={() => document.getElementById("sell")?.scrollIntoView({ behavior: "smooth" })}>
            Sell a sponsorship
          </Button>
        }
      />

      <Stack direction="row" alignItems="center" spacing={1} mb={2}>
        <Typography variant="h6" component="h2">Active sponsorships</Typography>
        {active.length > 0 && <Chip size="small" label={active.length} />}
      </Stack>
      {!campaigns ? (
        <Loading />
      ) : active.length === 0 ? (
        <Card>
          <CardContent>
            <Typography color="text.secondary">
              {past.length ? "Nothing running right now. Book again for a past sponsor below, or sell a new sponsorship." : "Nothing booked yet. Choose one of the options below to book your first sponsorship."}
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <CampaignList campaigns={active} />
      )}

      {past.length > 0 && (
        <Box mt={4}>
          <Button onClick={() => setShowPast((v) => !v)} sx={{ px: 0 }}>
            {showPast ? "Hide past sponsorships" : `Past sponsorships (${past.length})`}
          </Button>
          {showPast && <Box mt={1.5}><CampaignList campaigns={past} /></Box>}
          {!showPast && (
            <Typography variant="body2" color="text.secondary">
              Finished, cancelled and not-approved sponsorships. Use <b>Book again</b> on one to repeat it with the same sponsor and ad.
            </Typography>
          )}
        </Box>
      )}

      <Typography id="sell" variant="h6" component="h2" mt={6} mb={2} sx={{ scrollMarginTop: 96 }}>Sell a sponsorship</Typography>
      {optionsError ? (
        <Alert severity="info">{optionsError}</Alert>
      ) : !options ? (
        <Loading />
      ) : (
        <>
          {options.inactiveReason && <Alert severity="warning" sx={{ mb: 2 }}>{options.inactiveReason}</Alert>}
          <ProductCards options={options} />
          <PricingNote />
        </>
      )}
    </>
  );
}
