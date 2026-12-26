// Booking, in three steps: what you're selling → the sponsor and their ad →
// review and pay (Stripe Checkout). The price and the ad preview stay in view.
import React, { useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  ButtonBase,
  Card,
  CardContent,
  Collapse,
  Divider,
  Link,
  Stack,
  Step,
  StepLabel,
  Stepper,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { call, money } from "../firebase";
import { BRAND } from "../theme";
import { AdPreview, errText, fmt, Loading, monthLabel, productLabel } from "../ui";
import { sponsorPriceExplained } from "./Sponsorships";
import { AD_SIZES, AdFields, adOk, creativeFrom, emptyAd } from "../AdForm";

const QUICK_IMPRESSIONS = [10000, 25000, 50000, 100000];

const STEPS = ["What you're selling", "Sponsor and ad", "Review and pay"];

export default function Book() {
  const { type } = useParams();
  const navigate = useNavigate();
  const wide = useMediaQuery("(min-width:960px)");
  const isSponsor = type === "community_sponsor";
  const [w, h] = AD_SIZES[isSponsor ? "community_sponsor" : "community_ads"];

  const [options, setOptions] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [step, setStep] = useState(0);
  const [f, setF] = useState({ month: "", impressions: "10000", dailyMax: "", sponsorName: "", category: "" });
  const [ad, setAd] = useState(emptyAd);
  // Sponsors often need a few days to send their ad: it can be added after paying.
  const [adLater, setAdLater] = useState(false);
  const [showDaily, setShowDaily] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [touched, setTouched] = useState({});

  // Booking again: ?from=<id> fills in the sponsor and ad from one of the
  // partner's own earlier bookings; typing a sponsor name offers past sponsors.
  const [params] = useSearchParams();
  const fromId = params.get("from");
  const [past, setPast] = useState([]);
  const [source, setSource] = useState(null);
  const fillFrom = (s, { amount }) => {
    const sameType = s.type === type;
    setF((x) => ({
      ...x,
      sponsorName: s.sponsorName ?? "",
      category: s.category ?? "",
      ...(amount && sameType && !isSponsor && s.bookedImpressions
        ? { impressions: String(s.bookedImpressions), dailyMax: s.dailyMax ? String(s.dailyMax) : "" }
        : {}),
    }));
    if (amount && sameType && !isSponsor && s.dailyMax) setShowDaily(true);
    const cr = s.creative;
    if (cr && sameType) {
      setAd({ format: cr.format === "tag" ? "tag" : "image", imageUrl: cr.imageUrl ?? null, altText: cr.altText ?? "", tag: cr.tag ?? "", clickUrl: cr.clickUrl ?? "" });
      setAdLater(false);
    } else if (cr?.clickUrl) {
      // A different ad size, but usually the same landing page.
      setAd((a) => ({ ...a, clickUrl: cr.clickUrl }));
    }
  };
  useEffect(() => {
    call("listMyCampaigns")
      .then((r) => {
        const mine = (r.campaigns ?? []).filter((c) => c.mine).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
        setPast(mine);
        const s = fromId && mine.find((c) => c.id === fromId);
        if (s) {
          setSource(s);
          fillFrom(s, { amount: true });
        }
      })
      .catch(() => {});
  }, [fromId, type]); // eslint-disable-line react-hooks/exhaustive-deps
  // Booking again for more than the community has room for right now: offer what's left instead.
  const [lowered, setLowered] = useState(null);
  useEffect(() => {
    if (!options || !source || !fromId || isSponsor) return;
    const want = Number(source.bookedImpressions) || 0;
    const room = options.inHouse.available ?? Infinity;
    if (source.type === type && want > room && room >= options.inHouse.minImpressions) {
      const n = Math.floor(room / 1000) * 1000;
      setF((x) => ({ ...x, impressions: String(Math.max(n, options.inHouse.minImpressions)) }));
      setLowered(want);
    }
  }, [options, source]); // eslint-disable-line react-hooks/exhaustive-deps
  // One entry per sponsor: their latest booking, preferring one of this product (so the ad fits).
  const sponsors = useMemo(() => {
    const m = new Map();
    for (const c of past) {
      const k = String(c.sponsorName ?? "").trim().toLowerCase();
      const cur = m.get(k);
      if (!cur || (cur.type !== type && c.type === type)) m.set(k, c);
    }
    return [...m.values()];
  }, [past, type]);

  useEffect(() => {
    call("getSponsorshipOptions")
      .then((o) => {
        setOptions(o);
        setF((x) => ({ ...x, month: o.communitySponsor.months.find((m) => m.available)?.month ?? "" }));
      })
      .catch((e) => setLoadError(errText(e)));
  }, []);

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const touch = (k) => () => setTouched((t) => ({ ...t, [k]: true }));

  const impressions = Math.floor(Number(String(f.impressions).replace(/,/g, "")));
  const minImp = options?.inHouse.minImpressions ?? 0;
  // In-feed ads can't be booked past what the community's traffic can deliver.
  const maxImp = options?.inHouse.available ?? Infinity;
  const impressionsOk = Number.isFinite(impressions) && impressions >= minImp && impressions <= maxImp;
  const price = useMemo(() => {
    if (!options) return null;
    if (isSponsor) return options.communitySponsor.feeCents;
    return impressionsOk ? Math.floor((impressions * options.inHouse.cpmCents + 500) / 1000) : null;
  }, [options, isSponsor, impressions, impressionsOk]);
  const days = useMemo(() => {
    if (!options || isSponsor || !impressionsOk) return null;
    const perDay = Math.min(options.inHouse.estimatedDailyImpressions || 0, f.dailyMax ? Number(f.dailyMax) : Infinity);
    return perDay > 0 ? Math.ceil(impressions / perDay) : null;
  }, [options, isSponsor, impressions, impressionsOk, f.dailyMax]);

  const step1Ok = isSponsor ? !!f.month : impressionsOk;
  const step2Ok = f.sponsorName.trim() && f.category.trim() && (adLater || adOk(ad));

  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      const { campaignId } = await call("createCampaignDraft", {
        type,
        sponsorMonth: isSponsor ? f.month : undefined,
        impressions: isSponsor ? undefined : impressions,
        dailyMax: !isSponsor && f.dailyMax ? Number(f.dailyMax) : null,
        sponsorName: f.sponsorName.trim(),
        category: f.category.trim(),
        ...(adLater ? { creativeLater: true } : { creative: creativeFrom(ad) }),
      });
      const { url } = await call("createSponsorshipCheckout", { campaignId });
      window.location.href = url;
    } catch (e) {
      setError(errText(e));
      setBusy(false);
    }
  };

  if (loadError) return <Alert severity="info" action={<Button component={RouterLink} to="/" color="inherit">Home</Button>}>{loadError}</Alert>;
  if (!options) return <Loading />;
  if (!options.canBook) {
    return <Alert severity="warning" action={<Button component={RouterLink} to="/" color="inherit">Home</Button>}>{options.inactiveReason ?? "Booking isn't available right now."}</Alert>;
  }

  const title = isSponsor ? "Book a Community Sponsor month" : "Buy in-feed ads";
  const summary = (
    <Card sx={{ position: wide ? "sticky" : "static", top: 88 }}>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="overline" color="text.secondary">Your order</Typography>
        <Typography fontWeight={600}>{isSponsor ? "Community Sponsor" : "In-feed ads"}</Typography>
        <Typography variant="body2" color="text.secondary">{options.communityName}</Typography>
        <Divider sx={{ my: 2 }} />
        <Stack spacing={0.75}>
          {isSponsor ? (
            <Row k="Month" v={f.month ? monthLabel(f.month) : "—"} />
          ) : (
            <>
              <Row k="Impressions" v={impressionsOk ? fmt(impressions) : "—"} />
              <Row k="Price" v={`${money(options.inHouse.cpmCents)} / 1,000`} />
              {days && <Row k="Estimated run" v={`about ${days} day${days === 1 ? "" : "s"}`} />}
            </>
          )}
          {f.sponsorName && <Row k="Sponsor" v={f.sponsorName} />}
        </Stack>
        <Divider sx={{ my: 2 }} />
        <Stack direction="row" justifyContent="space-between" alignItems="baseline">
          <Typography fontWeight={600}>Total</Typography>
          <Typography sx={{ fontSize: 26, fontWeight: 700, color: BRAND.navy }}>{money(price)}</Typography>
        </Stack>
        <Typography variant="caption" color="text.secondary">Paid by card through Stripe. Full refund if we don't approve it.</Typography>
        <Box mt={2.5}><AdPreview imageUrl={!adLater && ad.format === "image" ? ad.imageUrl : null} altText={ad.altText} w={w} h={h} label={isSponsor ? "Community Sponsor" : "Sponsored"} /></Box>
      </CardContent>
    </Card>
  );

  return (
    <>
      <Link component={RouterLink} to="/sponsorships" underline="hover" variant="body2">← Sponsorships</Link>
      <Typography variant="h4" component="h1" mt={1} mb={3}>{title}</Typography>
      {source && fromId && (
        <Alert severity="info" sx={{ mb: 3 }}>
          Booking again for <b>{source.sponsorName}</b>. The sponsor{source.creative && source.type === type ? " and ad are" : " is"} filled in
          from your earlier booking ({productLabel(source)}). {isSponsor ? "Pick the month" : "Check the number of impressions"}, then continue.
          You can change anything before you pay.
          {lowered && ` Last time was ${fmt(lowered)} impressions, but your community has room for ${fmt(Number(f.impressions))} right now, so we've set that.`}
        </Alert>
      )}
      <Stepper activeStep={step} alternativeLabel={!wide} sx={{ mb: 4 }}>
        {STEPS.map((s) => <Step key={s}><StepLabel>{s}</StepLabel></Step>)}
      </Stepper>

      <Box display="grid" gridTemplateColumns={{ xs: "1fr", md: "1fr 340px" }} gap={3} alignItems="start">
        <Card>
          <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
            {step === 0 && (
              <Stack spacing={3}>
                {isSponsor ? (
                  <>
                    <Box>
                      <Typography variant="h6" component="h2">Which month?</Typography>
                      <Typography color="text.secondary" variant="body2" mt={0.5}>
                        The sponsor's {w}×{h} banner is pinned at the top of your community for the whole calendar month. One sponsor per month.
                      </Typography>
                      <Typography variant="body2" mt={1}>
                        <b>Price: {money(options.communitySponsor.feeCents)}</b> for the month. {sponsorPriceExplained(options)}
                      </Typography>
                    </Box>
                    <Box display="grid" gridTemplateColumns={{ xs: "1fr 1fr", sm: "repeat(4, 1fr)" }} gap={1.5}>
                      {options.communitySponsor.months.map((m) => {
                        const sel = f.month === m.month;
                        return (
                          <ButtonBase key={m.month} disabled={!m.available} onClick={() => setF((x) => ({ ...x, month: m.month }))}
                            aria-pressed={sel}
                            sx={{
                              display: "block", textAlign: "left", p: 1.5, borderRadius: 2, border: 2,
                              borderColor: sel ? "primary.main" : "divider", bgcolor: sel ? BRAND.oceanLight : m.available ? "#fff" : "#f3f4f6",
                              opacity: m.available ? 1 : 0.6,
                            }}>
                            <Typography fontWeight={600}>{monthLabel(m.month)}</Typography>
                            <Typography variant="caption" color={m.available ? "text.secondary" : "error"}>{m.available ? "Available" : "Already booked"}</Typography>
                          </ButtonBase>
                        );
                      })}
                    </Box>
                  </>
                ) : (
                  <>
                    <Box>
                      <Typography variant="h6" component="h2">How many impressions?</Typography>
                      <Typography color="text.secondary" variant="body2" mt={0.5}>
                        An impression is one time the ad is shown. The ad runs in your community's feed until all of them have been shown. There's no end date.
                      </Typography>
                    </Box>
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      {QUICK_IMPRESSIONS.filter((n) => n >= minImp && n <= maxImp).map((n) => (
                        <Button key={n} variant={impressions === n ? "contained" : "outlined"} onClick={() => setF((x) => ({ ...x, impressions: String(n) }))}>
                          {fmt(n)} · {money((n * options.inHouse.cpmCents) / 1000)}
                        </Button>
                      ))}
                    </Stack>
                    <TextField label="Or enter a number" value={f.impressions} onChange={set("impressions")} onBlur={touch("impressions")} inputMode="numeric"
                      error={touched.impressions && !impressionsOk}
                      helperText={
                        !impressionsOk && touched.impressions
                          ? impressions > maxImp
                            ? `Your community can take up to ${fmt(maxImp)} more right now.`
                            : `At least ${fmt(minImp)} impressions.`
                          : `Minimum ${fmt(minImp)}${Number.isFinite(maxImp) ? `, up to ${fmt(maxImp)} available` : ""}. ${money(options.inHouse.cpmCents)} per 1,000.`
                      } />
                    {Number.isFinite(maxImp) && (
                      <Typography variant="body2" color="text.secondary">
                        To keep every sponsor's ads showing on time, all in-feed bookings in your community together can add up to about {options.inHouse.windowDays} days of its ad views. Ads already booked still have {fmt(options.inHouse.outstanding)} impressions to show.
                      </Typography>
                    )}
                    {days && (
                      <Alert severity="info" icon={false}>
                        At your community's current traffic (about {fmt(options.inHouse.estimatedDailyImpressions)} ad views a day), this would take about <b>{days} day{days === 1 ? "" : "s"}</b>. It's an estimate, not a deadline.
                      </Alert>
                    )}
                    <Box>
                      <Link component="button" type="button" variant="body2" onClick={() => setShowDaily((v) => !v)}>
                        {showDaily ? "Hide" : "Spread it out with a daily limit (optional)"}
                      </Link>
                      <Collapse in={showDaily}>
                        <TextField sx={{ mt: 2 }} label="Most impressions a day" value={f.dailyMax} onChange={set("dailyMax")} inputMode="numeric"
                          helperText="Leave empty to show the ad as often as possible. A limit makes the block last longer." />
                      </Collapse>
                    </Box>
                  </>
                )}
              </Stack>
            )}

            {step === 1 && (
              <Stack spacing={3}>
                <Box>
                  <Typography variant="h6" component="h2">The sponsor</Typography>
                  <Typography color="text.secondary" variant="body2" mt={0.5}>Who's paying you for this. Members see the ad, not these details.</Typography>
                </Box>
                <Autocomplete
                  freeSolo
                  options={sponsors}
                  getOptionLabel={(o) => (typeof o === "string" ? o : o.sponsorName)}
                  inputValue={f.sponsorName}
                  onInputChange={(_, v, reason) => {
                    if (reason !== "reset") setF((x) => ({ ...x, sponsorName: v }));
                  }}
                  onChange={(_, v) => {
                    if (v && typeof v === "object") {
                      setSource(v);
                      fillFrom(v, { amount: false });
                    }
                  }}
                  renderOption={(props, o) => {
                    const { key, ...rest } = props;
                    return (
                      <li key={key} {...rest}>
                        <Box>
                          <Typography>{o.sponsorName}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            Last booked: {productLabel(o)}{o.creative && o.type === type ? " · their ad fills in too" : ""}
                          </Typography>
                        </Box>
                      </li>
                    );
                  }}
                  renderInput={(p) => (
                    <TextField {...p} label="Sponsor name" placeholder="e.g. Harbor Marine Supply" onBlur={touch("sponsorName")}
                      error={touched.sponsorName && !f.sponsorName.trim()}
                      helperText={
                        touched.sponsorName && !f.sponsorName.trim()
                          ? "Enter the sponsor's name."
                          : sponsors.length
                            ? "Sold to them before? Pick them from the list and their details and ad fill in."
                            : " "
                      } />
                  )}
                />
                <TextField label="What they do" placeholder="e.g. marine supplies, marina, boat insurance" value={f.category} onChange={set("category")} onBlur={touch("category")}
                  error={touched.category && !f.category.trim()} helperText={touched.category && !f.category.trim() ? "Enter their type of business." : "Helps us review it quickly."} />

                <Divider />
                <Box>
                  <Typography variant="h6" component="h2">The ad</Typography>
                  <Typography color="text.secondary" variant="body2" mt={0.5}>
                    A standard {w}×{h} display ad, the same kind your sponsor would give any website or app.
                  </Typography>
                </Box>
                <ToggleButtonGroup exclusive fullWidth value={adLater ? "later" : "now"} onChange={(_, v) => v && setAdLater(v === "later")} color="primary">
                  <ToggleButton value="now">I have the ad now</ToggleButton>
                  <ToggleButton value="later">I'll add it after paying</ToggleButton>
                </ToggleButtonGroup>
                {adLater ? (
                  <Alert severity="info" icon={false}>
                    <Typography fontWeight={600} mb={0.5}>That's fine: book and pay now, add the ad when your sponsor sends it.</Typography>
                    <Typography variant="body2">
                      {isSponsor ? "Your month is held for this sponsor as soon as you pay. " : ""}
                      You'll add it from this sponsorship's page in the portal (we'll send you a link and a reminder). We review it once it's in, and it starts showing after that.
                      {isSponsor ? " Add it at least 3 business days before the month starts so it shows for the whole month; a late ad doesn't extend the month." : ""}
                    </Typography>
                  </Alert>
                ) : (
                  <>
                    <AdFields type={type} ad={ad} setAd={setAd} onError={setError} onUploading={setUploading} />
                    {!wide && <AdPreview imageUrl={ad.format === "image" ? ad.imageUrl : null} altText={ad.altText} w={w} h={h} label={isSponsor ? "Community Sponsor" : "Sponsored"} />}
                  </>
                )}
              </Stack>
            )}

            {step === 2 && (
              <Stack spacing={3}>
                <Typography variant="h6" component="h2">Check and pay</Typography>
                <Stack spacing={1}>
                  <Row k="What" v={isSponsor ? `Community Sponsor, ${monthLabel(f.month)}` : `${fmt(impressions)} in-feed ad impressions`} />
                  {!isSponsor && f.dailyMax && <Row k="Daily limit" v={`${fmt(f.dailyMax)} a day`} />}
                  <Row k="Community" v={options.communityName} />
                  <Row k="Sponsor" v={`${f.sponsorName} (${f.category})`} />
                  <Row k="Ad" v={adLater ? "You'll add it after paying" : ad.format === "tag" ? "Ad tag from the sponsor's ad server" : ad.altText} />
                  {!adLater && <Row k="Goes to" v={ad.clickUrl} />}
                  <Row k="Total" v={<b>{money(price)}</b>} />
                </Stack>
                <Box sx={{ bgcolor: BRAND.oceanLight, borderRadius: 2, p: 2.5 }}>
                  <Typography fontWeight={600} mb={1}>What happens next</Typography>
                  <Box component="ol" sx={{ m: 0, pl: 2.5, "& li": { mb: 0.75 } }}>
                    <li>You pay on Stripe's secure page, then come back here.</li>
                    {adLater && <li>Add the sponsor's ad from this sponsorship's page. We'll send you the link{isSponsor ? ", and it needs to be in at least 3 business days before the month starts" : ""}.</li>}
                    <li>We review the sponsor and ad, usually within one business day{adLater ? " of you adding it" : ""}.</li>
                    <li>Once approved, it goes live in your community. You'll get a notification and can follow its progress here.</li>
                    <li>If we don't approve it, you get a full refund.</li>
                  </Box>
                </Box>
              </Stack>
            )}

            {error && <Alert severity="error" sx={{ mt: 3 }}>{error}</Alert>}

            <Stack direction="row" spacing={1.5} mt={4} justifyContent="space-between">
              <Button onClick={() => (step === 0 ? navigate("/sponsorships") : setStep(step - 1))} disabled={busy}>
                {step === 0 ? "Cancel" : "Back"}
              </Button>
              {step < 2 ? (
                <Button variant="contained" size="large" disabled={step === 0 ? !step1Ok : !step2Ok || uploading}
                  onClick={() => { setError(null); setStep(step + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                  Continue
                </Button>
              ) : (
                <Button variant="contained" size="large" onClick={pay} disabled={busy}>
                  {busy ? "Opening Stripe…" : `Pay ${money(price)}`}
                </Button>
              )}
            </Stack>
            {step === 1 && !step2Ok && (
              <Typography variant="caption" color="text.secondary" display="block" textAlign="right" mt={1}>
                {adLater
                  ? "Fill in the sponsor's name and what they do to continue."
                  : `Fill in the sponsor, the ad${ad.format === "image" ? " (image and description)" : ""} and where it goes, or choose "I'll add it after paying".`}
              </Typography>
            )}
          </CardContent>
        </Card>
        {summary}
      </Box>
    </>
  );
}

function Row({ k, v }) {
  return (
    <Stack direction="row" spacing={2} justifyContent="space-between">
      <Typography variant="body2" color="text.secondary" flexShrink={0}>{k}</Typography>
      <Typography variant="body2" textAlign="right" sx={{ wordBreak: "break-word" }}>{v}</Typography>
    </Stack>
  );
}
