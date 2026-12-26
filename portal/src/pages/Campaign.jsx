// One sponsorship: where it is (timeline), how it's delivering, the ad, and
// a report to send the sponsor.
import React, { useEffect, useState } from "react";
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  FormControlLabel,
  LinearProgress,
  Link,
  Stack,
  Step,
  StepLabel,
  Stepper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { call, money } from "../firebase";
import { AdFields, adOk, creativeFrom, emptyAd } from "../AdForm";
import { rebookAction } from "./Sponsorships";
import { AdPreview, CampaignChip, dayLabel, errText, ErrorNote, fmt, Loading, monthLabel, productLabel, Stat } from "../ui";

const TIMELINE = ["Payment", "Ad", "In review", "Live", "Completed"];
function timelineStep(c) {
  switch (c.status) {
    case "pending_payment": return 0;
    case "pending_review": return c.creative ? 2 : 1;
    case "approved": return 3;
    case "paused": return 3;
    case "completed": return 5;
    default: return -1;
  }
}

/** What's going on and what (if anything) the partner should do. */
function nextStepText(c) {
  switch (c.status) {
    case "pending_payment": return c.creative
      ? "Not paid yet. Pay to send it for review, or cancel it."
      : "Not paid yet. Pay to hold it, or cancel it. You can add the ad before or after paying.";
    case "pending_review": return !c.creative
      ? `Paid. Add your sponsor's ad below so we can review it.${c.type === "community_sponsor" ? ` Add it at least 3 business days before ${monthLabel(c.sponsorMonth)} starts so it shows for the whole month.` : ""}`
      : "Paid. We're reviewing the sponsor and ad, usually within one business day. You'll get a notification when it's approved.";
    case "approved": return c.adManagerReady
      ? "Live in your community. Delivery numbers below update every hour."
      : "Approved. It starts showing once we've set it up, usually within one business day.";
    case "paused": return "Paused by CruisaPalooza. See the note above, or contact us.";
    case "completed": return "Finished: everything you paid for has been delivered. Download the report for your sponsor below.";
    case "rejected": return "Not approved, and refunded in full. The refund takes 5 to 10 business days to reach the card.";
    case "cancelled": return "Cancelled. Nothing was charged.";
    default: return null;
  }
}

export default function Campaign() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const wide = useMediaQuery("(min-width:900px)");
  const [report, setReport] = useState(null);
  const [whiteLabel, setWhiteLabel] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [editingAd, setEditingAd] = useState(false);
  const [ad, setAd] = useState(emptyAd);
  const [uploading, setUploading] = useState(false);
  const [adSaved, setAdSaved] = useState(false);

  const load = () => {
    setError(null);
    call("getCampaignReport", { campaignId: id }).then(setReport).catch((e) => setError(errText(e)));
  };
  useEffect(load, [id]);

  // Still "not paid" here? Ask Stripe directly instead of waiting on its
  // notification to us. Back from the payment page (?paid=1), keep checking for
  // about half a minute while showing "Confirming your payment".
  const [confirming, setConfirming] = useState(false);
  const status = report?.campaign?.status;
  useEffect(() => {
    // A booking cancelled because a payment page expired may have been paid on another one.
    if (status !== "pending_payment" && status !== "cancelled") return undefined;
    let stop = false;
    const back = status === "pending_payment" && !!params.get("paid");
    if (back) setConfirming(true);
    (async () => {
      for (let i = 0; i < (back ? 10 : 1) && !stop; i++) {
        try {
          const r = await call("confirmCampaignPayment", { campaignId: id });
          if (r.status !== "pending_payment") {
            if (!stop) load();
            break;
          }
        } catch {
          // Leave it as it is; the page still offers Pay.
        }
        if (back && i < 9) await new Promise((res) => setTimeout(res, 3000));
      }
      if (!stop) setConfirming(false);
    })();
    return () => {
      stop = true;
    };
  }, [id, status]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errText(e));
      setBusy(false);
    }
  };

  const saveAd = () => act(async () => {
    await call("setCampaignCreative", { campaignId: id, creative: creativeFrom(ad) });
    setEditingAd(false);
    setAd(emptyAd());
    setAdSaved(true);
    setBusy(false);
    load();
  });

  const csv = () => act(async () => {
    const r = await call("getCampaignReport", { campaignId: id, whiteLabel });
    const rows = [["day", "impressions", "clicks", "ctr"], ...r.days.map((d) => [d.day, d.impressions, d.clicks, (d.ctr * 100).toFixed(2) + "%"])];
    rows.push(["total", r.totals.impressions, r.totals.clicks, (r.totals.ctr * 100).toFixed(2) + "%"]);
    rows.push(["source", "Google Ad Manager"]);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([rows.map((x) => x.join(",")).join("\n")], { type: "text/csv" }));
    a.download = `${r.campaign.sponsorName.replace(/\W+/g, "_")}_report.csv`;
    a.click();
    setBusy(false);
  });

  if (error && !report) return <ErrorNote error={error} onRetry={load} />;
  if (!report) return <Loading />;
  const c = report.campaign;
  const isSponsor = c.type === "community_sponsor";
  const step = timelineStep(c);
  const booked = Number(c.bookedImpressions) || 0;
  const pct = booked ? Math.min(100, (c.deliveredImpressions / booked) * 100) : 0;
  const [w, h] = isSponsor ? [320, 100] : [300, 250];
  const canEditAd = c.status === "pending_payment" || c.status === "pending_review";
  const showEditor = canEditAd && (!c.creative || editingAd);

  return (
    <>
      <Link component={RouterLink} to="/sponsorships" underline="hover" variant="body2">← Sponsorships</Link>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }} mt={1} mb={0.5}>
        <Typography variant="h4" component="h1">{c.sponsorName}</Typography>
        <CampaignChip c={c} size="medium" />
      </Stack>
      <Typography color="text.secondary" mb={2}>
        {productLabel(c)}{c.priceCents != null ? ` · ${money(c.priceCents)}` : ""}
      </Typography>
      {rebookAction(c) && (
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} mb={3}>
          <Button variant="contained" component={RouterLink} to={rebookAction(c).to}>{rebookAction(c).label}</Button>
          <Button variant="outlined" component={RouterLink} to={isSponsor ? `/book/community_ads?from=${c.id}` : `/book/community_sponsor?from=${c.id}`}>
            {isSponsor ? "Buy in-feed ads for this sponsor" : "Book a Community Sponsor month for them"}
          </Button>
        </Stack>
      )}

      {params.get("paid") && c.status === "pending_review" && (
        <Alert severity="success" sx={{ mb: 2 }}>
          {c.creative ? "Payment received, thank you. We'll review it and let you know." : "Payment received, thank you. Add the sponsor's ad below when you have it, and we'll review it."}
        </Alert>
      )}
      {adSaved && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setAdSaved(false)}>Ad saved.{c.status === "pending_review" ? " We'll review it, usually within one business day." : ""}</Alert>}
      {confirming && c.status === "pending_payment" && (
        <Alert severity="info" sx={{ mb: 2 }}>Confirming your payment with Stripe. This usually takes a few seconds…</Alert>
      )}
      {!confirming && params.get("paid") && c.status === "pending_payment" && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          We couldn't confirm your payment yet. If Stripe charged your card, don't pay again: refresh this page in a minute, or email partners@cruisapalooza.com.
        </Alert>
      )}
      {params.get("cancelled") && c.status === "pending_payment" && <Alert severity="info" sx={{ mb: 2 }}>You left the payment page, so nothing was charged. Pay now, or cancel this booking.</Alert>}
      {c.reviewNotes && <Alert severity={c.status === "rejected" ? "error" : "info"} sx={{ mb: 2 }}><b>Note from CruisaPalooza:</b> {c.reviewNotes}</Alert>}
      <ErrorNote error={error} />

      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ p: 3 }}>
          {step >= 0 && (
            <Stepper activeStep={step} alternativeLabel sx={{ mb: 3 }}>
              {TIMELINE.map((s) => <Step key={s}><StepLabel>{s}</StepLabel></Step>)}
            </Stepper>
          )}
          <Typography>{nextStepText(c)}</Typography>
          {c.status === "pending_payment" && !confirming && (
            <Stack direction="row" spacing={1.5} mt={2}>
              <Button variant="contained" disabled={busy} onClick={() => act(async () => {
                const { url } = await call("createSponsorshipCheckout", { campaignId: id });
                window.location.href = url;
              })}>Pay {money(c.priceCents)}</Button>
              <Button disabled={busy} onClick={() => act(async () => {
                await call("cancelCampaignDraft", { campaignId: id });
                navigate("/sponsorships");
              })}>Cancel booking</Button>
            </Stack>
          )}
        </CardContent>
      </Card>

      <Box display="grid" gridTemplateColumns={{ xs: "1fr", md: "1fr 360px" }} gap={3} alignItems="start">
        <Box>
          <Typography variant="h6" component="h2" mb={2}>Delivery</Typography>
          {!isSponsor && (
            <Card sx={{ mb: 2 }}>
              <CardContent>
                <Stack direction="row" justifyContent="space-between" mb={1}>
                  <Typography fontWeight={600}>{fmt(c.deliveredImpressions)} of {fmt(booked)} impressions shown</Typography>
                  <Typography color="text.secondary">{Math.floor(pct)}%</Typography>
                </Stack>
                <LinearProgress variant="determinate" value={pct} sx={{ height: 10, borderRadius: 5 }} />
              </CardContent>
            </Card>
          )}
          {isSponsor && <Typography color="text.secondary" mb={2}>Pinned at the top of your community for {monthLabel(c.sponsorMonth)}.</Typography>}
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} mb={1}>
            <Stat label="Impressions" value={fmt(report.totals.impressions)} />
            <Stat label="Clicks" value={fmt(report.totals.clicks)} />
            <Stat label="Click rate" value={`${(report.totals.ctr * 100).toFixed(2)}%`} hint="Clicks ÷ impressions" />
          </Stack>
          <Typography variant="caption" color="text.secondary">Counted by Google Ad Manager, updated hourly.</Typography>

          {report.days.length > 0 && (
            <Card sx={{ mt: 3 }}>
              <Table size="small">
                <TableHead><TableRow><TableCell>Day</TableCell><TableCell align="right">Impressions</TableCell><TableCell align="right">Clicks</TableCell></TableRow></TableHead>
                <TableBody>
                  {report.days.slice(-31).reverse().map((d) => (
                    <TableRow key={d.day}><TableCell>{dayLabel(d.day)}</TableCell><TableCell align="right">{fmt(d.impressions)}</TableCell><TableCell align="right">{fmt(d.clicks)}</TableCell></TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}

          <Card sx={{ mt: 3 }}>
            <CardContent>
              <Typography fontWeight={600}>Report for your sponsor</Typography>
              <Typography variant="body2" color="text.secondary" mt={0.5}>A spreadsheet (CSV) of impressions and clicks by day.</Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems={{ sm: "center" }} mt={2}>
                <Button variant="outlined" onClick={csv} disabled={busy}>Download report</Button>
                <FormControlLabel control={<Switch checked={whiteLabel} onChange={(e) => setWhiteLabel(e.target.checked)} />}
                  label="Leave out CruisaPalooza's prices (to send to the sponsor)" />
              </Stack>
            </CardContent>
          </Card>
        </Box>

        <Box order={wide ? 0 : -1}>
          <Typography variant="h6" component="h2" mb={2}>The ad</Typography>
          {showEditor ? (
            <Card sx={{ border: 2, borderColor: c.creative ? "divider" : "warning.main" }}>
              <CardContent sx={{ p: 3 }}>
                <Typography fontWeight={600}>{c.creative ? "Replace the ad" : "Add the sponsor's ad"}</Typography>
                <Typography variant="body2" color="text.secondary" mt={0.5} mb={2.5}>
                  A standard {w}×{h} display ad: an image, or an ad tag if your sponsor uses their own ad server.
                </Typography>
                <AdFields type={c.type} ad={ad} setAd={setAd} onError={setError} onUploading={setUploading} />
                <Box mt={2.5}><AdPreview imageUrl={ad.format === "image" ? ad.imageUrl : null} altText={ad.altText} w={w} h={h} label={isSponsor ? "Community Sponsor" : "Sponsored"} /></Box>
                <Stack direction="row" spacing={1.5} mt={2.5}>
                  <Button variant="contained" disabled={busy || uploading || !adOk(ad)} onClick={saveAd}>
                    {c.status === "pending_review" ? "Save and send for review" : "Save the ad"}
                  </Button>
                  {c.creative && <Button disabled={busy} onClick={() => setEditingAd(false)}>Keep the current ad</Button>}
                </Stack>
              </CardContent>
            </Card>
          ) : (
            <>
              {c.creative?.format === "image" && c.creative.imageUrl ? (
                <AdPreview imageUrl={c.creative.imageUrl} altText={c.creative.altText} w={w} h={h} label={isSponsor ? "Community Sponsor" : "Sponsored"} />
              ) : c.creative ? (
                <Card><CardContent><Typography variant="body2">An ad tag from the sponsor's ad server.</Typography></CardContent></Card>
              ) : (
                <Card><CardContent><Typography variant="body2" color="text.secondary">No ad was added.</Typography></CardContent></Card>
              )}
              {c.creative?.clickUrl && (
                <Typography variant="body2" color="text.secondary" mt={1.5} sx={{ wordBreak: "break-all" }}>
                  Goes to <Link href={c.creative.clickUrl} target="_blank" rel="noopener">{c.creative.clickUrl}</Link>
                </Typography>
              )}
              {canEditAd && c.creative && (
                <Button sx={{ mt: 1.5 }} size="small" onClick={() => setEditingAd(true)}>Replace the ad</Button>
              )}
              {!canEditAd && c.creative && c.status === "approved" && (
                <Typography variant="caption" color="text.secondary" display="block" mt={1.5}>
                  To change the ad now that it's approved, email partners@cruisapalooza.com.
                </Typography>
              )}
            </>
          )}
        </Box>
      </Box>
    </>
  );
}
