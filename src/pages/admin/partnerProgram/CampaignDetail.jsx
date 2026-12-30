// One campaign: what to do next (review, or Ad Manager setup as numbered
// steps with copyable values), delivery, the ad, and actions that confirm
// first and say what they'll do.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useParams, useSearchParams } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Collapse,
  FormControlLabel,
  Grid,
  LinearProgress,
  Link,
  MenuItem,
  Stack,
  Step,
  StepContent,
  StepLabel,
  Stepper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { Download, RefreshCw } from "lucide-react";

import {
  getCampaignReport,
  getLineItemPlan,
  linkLineItem,
  listCampaigns,
  listPartnerCommunities,
  listPartners,
  money,
  moveCampaign,
  refundCampaignRemainder,
  reportCsv,
  reviewCampaign,
  runGamSync,
  setCampaignStatus,
} from "@/services/partnerProgramAdmin";
import {
  ConfirmDialog,
  CopyButton,
  EmptyState,
  Facts,
  Loading,
  Notice,
  PageHeader,
  Section,
  StatusChip,
  dateLabel,
  dateTimeLabel,
  errText,
  monthLabel,
} from "./ui";
import { useHelpPanelOpen } from "./help";
import {
  AD_UNIT,
  PRODUCTS,
  campaignState,
  soldByLabel,
} from "./sponsorshipShared";

function download(name, text) {
  const blob = new Blob([text], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

// Ad Manager's computed line item status, in words.
const GAM_STATUS = {
  DELIVERING: "Delivering",
  DELIVERY_EXTENDED: "Delivering (extended)",
  READY: "Ready: starts on its start date",
  NEEDS_CREATIVES: "Needs a creative",
  PAUSED: "Paused",
  PAUSED_INVENTORY_RELEASED: "Paused",
  COMPLETED: "Completed",
  INACTIVE: "Inactive",
  DRAFT: "Draft: approve the order",
  PENDING_APPROVAL: "Waiting for approval",
  DISAPPROVED: "Disapproved",
  ARCHIVED: "Archived",
  CANCELED: "Canceled",
};
const gamStatus = (s) =>
  GAM_STATUS[s] ?? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

const fmtDay = (iso) =>
  iso
    ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "—";

function Creative({ c, compact }) {
  if (!c.creative)
    return (
      <Typography variant="body2" color="text.secondary">
        No ad yet. The partner chose to add it after paying; they add it from
        this sponsorship&apos;s page in the Partner Portal and are reminded
        every few days.
      </Typography>
    );
  const cr = c.creative;
  const [w, h] = (cr.size ?? "300x250").split("x").map(Number);
  return (
    <Stack spacing={3}>
      <Box
        sx={{
          bgcolor: "grey.100",
          borderRadius: 2,
          p: 4,
          display: "inline-block",
          maxWidth: "100%",
          alignSelf: "flex-start",
        }}
      >
        <Typography
          variant="caption"
          color="text.secondary"
          display="block"
          textAlign="center"
          fontWeight={600}
          mb={1}
        >
          {c.type === "community_sponsor" ? "Community Sponsor" : "Sponsored"}
        </Typography>
        {cr.format === "tag" ? (
          <Box
            component="pre"
            sx={{
              width: w,
              maxHeight: compact ? 120 : 220,
              overflow: "auto",
              whiteSpace: "pre-wrap",
              wordBreak: "break-all",
              fontSize: 11,
              bgcolor: "common.white",
              p: 2,
              m: 0,
              border: "1px solid",
              borderColor: "grey.300",
            }}
          >
            {cr.tag}
          </Box>
        ) : cr.imageUrl ? (
          <img
            src={cr.imageUrl}
            alt={cr.altText}
            width={w}
            height={h}
            style={{
              display: "block",
              background: "#fff",
              maxWidth: "100%",
              height: "auto",
            }}
          />
        ) : null}
      </Box>
      {!compact && (
        <Facts
          stacked
          rows={[
            ["Size", `${w}×${h} ${cr.format === "tag" ? "ad tag" : "image"}`],
            [
              "Landing page",
              cr.clickUrl ? (
                <Link href={cr.clickUrl} target="_blank" rel="noopener">
                  {cr.clickUrl}
                </Link>
              ) : (
                "—"
              ),
            ],
            cr.altText && ["Alt text", cr.altText],
          ]}
        />
      )}
    </Stack>
  );
}

/** Numbered steps to set the campaign up in Ad Manager, every value copyable. */
function AdManagerSteps({ c, onLinked }) {
  const [info, setInfo] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [lineItemId, setLineItemId] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    getLineItemPlan(c.id)
      .then(setInfo)
      .catch((e) => setLoadError(errText(e)));
  }, [c.id]);
  if (loadError) return <Alert severity="error">{loadError}</Alert>;
  if (!info) return <Loading />;
  const p = info.plan;
  const cr = info.creative ?? c.creative ?? {};
  const targeting = Object.entries(p.targeting ?? {});
  const sponsorship = p.lineItemType === "SPONSORSHIP";
  const goal =
    p.goal.impressions != null
      ? `${p.goal.impressions.toLocaleString()} impressions`
      : `${p.goal.sharePct}% of impressions`;
  const link = async () => {
    setWorking(true);
    setError(null);
    try {
      await linkLineItem({ campaignId: c.id, lineItemId: lineItemId.trim() });
      onLinked();
    } catch (e) {
      setError(errText(e));
      setWorking(false);
    }
  };
  const step = (title, body) => (
    <Step active expanded key={title}>
      <StepLabel>
        <Typography fontWeight={600}>{title}</Typography>
      </StepLabel>
      <StepContent>{body}</StepContent>
    </Step>
  );
  return (
    <Stepper
      orientation="vertical"
      nonLinear
      sx={{ "& .MuiStepContent-root": { pb: 4 } }}
    >
      {step(
        "Create an order",
        <Stack spacing={1}>
          <Typography variant="body2">
            In Ad Manager go to <b>Delivery → Orders → New order</b>. Use a new
            order for every campaign, never an existing one: ending another
            campaign archives its order, which would stop this line item too.
          </Typography>
          <Typography variant="body2">
            <b>Advertiser:</b> {c.sponsorName}
            <CopyButton value={c.sponsorName} label="Advertiser" /> (create it
            if it's new). <b>Name:</b> the line item name below works.
          </Typography>
          <Typography variant="body2">
            Then click <b>New line item</b> and choose <b>Display (Standard)</b>
            .
          </Typography>
        </Stack>
      )}
      {step(
        "Fill in the line item, top to bottom",
        <Stack spacing={3}>
          <Typography variant="body2" color="text.secondary">
            These follow the Ad Manager line item form in order. Leave anything
            not listed at its default.
          </Typography>
          {[
            [
              "Top of the form",
              [
                ["Ad type", "Display (Standard)"],
                ["Name", p.name, p.name],
                [
                  "Line item type",
                  sponsorship ? "Sponsorship (4)" : "Standard (6, 8, 10)",
                ],
                [
                  "Priority",
                  sponsorship
                    ? `Priority value ${p.priority ?? 4}`
                    : `Normal (priority value ${
                        p.priority ?? 8
                      }). Keep every in-feed line item at ${
                        p.priority ?? 8
                      } so sponsors share the slot.`,
                ],
                ["Expected creatives", `Add sizes → ${p.size}`, p.size],
              ],
            ],
            [
              "Delivery settings",
              [
                [
                  "Start time",
                  `${fmtDay(
                    p.startDate
                  )}, 12:00 AM. If Ad Manager says “Start date is in the past”, choose Immediately.`,
                ],
                ["End time", `${fmtDay(p.endDate)}, 11:59 PM`],
                sponsorship
                  ? [
                      "Quantity",
                      `${p.goal.sharePct} (% of impressions)`,
                      p.goal.sharePct,
                    ]
                  : ["Quantity", goal, p.goal.impressions ?? undefined],
                ["Event", "Impressions"],
                ["Rate", "$0 USD CPM (the sponsor paid outside Ad Manager)"],
              ],
            ],
            [
              "Adjust delivery",
              [
                [
                  "Deliver impressions",
                  `${
                    p.delivery === "evenly" ? "Evenly" : "As fast as possible"
                  } (Ad Manager defaults to Frontloaded, so change it)`,
                ],
                [
                  "Frequency cap",
                  sponsorship
                    ? "Leave empty: no cap. The sponsor bought the whole month's banner."
                    : p.frequencyCapPerHour
                    ? `Click Set per user frequency cap → ${p.frequencyCapPerDay} impressions per 1 days. Add a second cap → ${p.frequencyCapPerHour} impressions per 1 hours.`
                    : `Click Set per user frequency cap → ${p.frequencyCapPerDay} impressions per 1 days`,
                ],
              ],
            ],
            [
              "Add targeting",
              [
                [
                  "Inventory → Ad units",
                  `Click Inventory → Ad units, remove Run of network, search for ${
                    AD_UNIT[p.adUnit]?.text ?? p.adUnit
                  } and click Include. Until it's included the panel says “No inventory”.`,
                  AD_UNIT[p.adUnit]?.code,
                ],
                [
                  "Custom targeting",
                  targeting.length
                    ? `${targeting
                        .map(
                          ([k, v]) =>
                            `${
                              k === "cp_community"
                                ? "CP community (cp_community)"
                                : k
                            } is any of ${v}`
                        )
                        .join(
                          "; "
                        )}. Ad Manager asks to create the value the first time a community is used: accept it.`
                    : "None (whole app)",
                  targeting.length ? targeting[0][1] : undefined,
                ],
              ],
            ],
          ].map(([title, rows]) => (
            <Card key={title} variant="outlined" sx={{ bgcolor: "grey.50" }}>
              <CardContent sx={{ p: 4, "&:last-child": { pb: 4 } }}>
                <Typography variant="overline" color="text.secondary">
                  {title}
                </Typography>
                <Facts dense rows={rows} />
              </CardContent>
            </Card>
          ))}
          <Typography variant="body2">
            Before saving, check the targeting summary reads{" "}
            <b>
              Inventory (1)
              {targeting.length ? " and Custom targeting (1)" : ""}
            </b>
            . Then click <b>Save</b>.
          </Typography>
        </Stack>
      )}
      {step(
        "Add the creative",
        <Stack spacing={3}>
          <Typography variant="body2">
            {cr.format === "tag"
              ? "On the saved line item, add a new creative → Third party, then paste the ad tag."
              : `On the saved line item, add a new creative → Image. Upload the ${p.size.replace(
                  "x",
                  "×"
                )} file below: Ad Manager only accepts exactly that size, and rejects the partner's double-size original (“The size of the uploaded asset doesn't match”). Paste the click-through URL and save.`}
          </Typography>
          <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
            {cr.format === "image" && info.adManagerImage && (
              <Button
                size="small"
                variant="contained"
                startIcon={<Download size={14} />}
                href={info.adManagerImage.dataUrl}
                download={info.adManagerImage.fileName}
              >
                Download {info.adManagerImage.width}×
                {info.adManagerImage.height} image
              </Button>
            )}
            {cr.format === "image" && cr.imageUrl && (
              <Button
                size="small"
                variant={info.adManagerImage ? "text" : "outlined"}
                startIcon={<Download size={14} />}
                href={cr.imageUrl}
                target="_blank"
                rel="noopener"
              >
                {info.adManagerImage ? "Partner's original" : "Download image"}
              </Button>
            )}
            {cr.format === "tag" && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => navigator.clipboard.writeText(cr.tag)}
              >
                Copy ad tag
              </Button>
            )}
          </Stack>
          <Facts
            dense
            rows={[["Click-through URL", cr.clickUrl, cr.clickUrl]]}
          />
        </Stack>
      )}
      {step(
        "Approve the order in Ad Manager",
        <Stack spacing={1}>
          <Typography variant="body2">
            New orders start as Draft and never serve. Open the order and click{" "}
            <b>Approve</b>.
          </Typography>
          <Typography variant="body2" color="text.secondary">
            “Overbooked: there's not enough inventory…” is a forecast warning
            (new targeting has no traffic history). Click Continue.
          </Typography>
        </Stack>
      )}
      {step(
        "Link the line item here",
        <Stack spacing={2}>
          <Typography variant="body2">
            Open the <b>line item</b> (not the order) and copy the number after{" "}
            <b>line_item_id=</b> in its address, or paste the whole address. The
            number after order_id= is the order and won't work. The campaign
            goes live, and delivery syncs every hour.
          </Typography>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            alignItems="flex-start"
          >
            <TextField
              size="small"
              label="Line item ID"
              value={lineItemId}
              onChange={(e) => setLineItemId(e.target.value)}
              sx={{ minWidth: 260 }}
              placeholder="e.g. 7012345678"
            />
            <Button
              variant="contained"
              onClick={link}
              disabled={working || !lineItemId.trim()}
            >
              Link and go live
            </Button>
          </Stack>
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      )}
    </Stepper>
  );
}

function AdManagerStatus({ c, onChanged, setNotice }) {
  const [replacing, setReplacing] = useState(false);
  const [lineItemId, setLineItemId] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState(null);
  const g = c.gam ?? {};
  const sync = async () => {
    setWorking(true);
    try {
      const r = await runGamSync();
      setNotice({
        text: `Ad Manager sync: ${r.synced} synced${
          r.errors.length ? `, ${r.errors.length} failed` : ""
        }.`,
        tone: r.errors.length ? "warning" : "success",
      });
      onChanged();
    } catch (e) {
      setNotice({ text: errText(e), tone: "error" });
    } finally {
      setWorking(false);
    }
  };
  const replace = async () => {
    setWorking(true);
    setError(null);
    try {
      await linkLineItem({ campaignId: c.id, lineItemId: lineItemId.trim() });
      setReplacing(false);
      onChanged();
    } catch (e) {
      setError(errText(e));
    } finally {
      setWorking(false);
    }
  };
  return (
    <Section
      title="Google Ad Manager"
      action={
        <Button
          size="small"
          startIcon={<RefreshCw size={14} />}
          onClick={sync}
          disabled={working}
        >
          Sync now
        </Button>
      }
    >
      {g.error && (
        <Alert severity="error" sx={{ mb: 4 }}>
          The last sync failed: {g.error}
        </Alert>
      )}
      <Facts
        rows={[
          ["Line item", g.lineItemId, g.lineItemId],
          g.displayName && ["Name in Ad Manager", g.displayName],
          [
            "Status in Ad Manager",
            g.status ? gamStatus(g.status) : "Not synced yet",
          ],
          [
            "Last synced",
            g.syncedAt
              ? dateTimeLabel(g.syncedAt.toDate?.() ?? g.syncedAt)
              : "Not yet",
          ],
        ]}
      />
      <Box mt={4}>
        <Link
          component="button"
          variant="body2"
          onClick={() => setReplacing((v) => !v)}
        >
          {replacing ? "Keep this line item" : "Link a different line item"}
        </Link>
        <Collapse in={replacing}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            mt={3}
            alignItems="flex-start"
          >
            <TextField
              size="small"
              label="New line item ID"
              value={lineItemId}
              onChange={(e) => setLineItemId(e.target.value)}
              sx={{ minWidth: 240 }}
            />
            <Button
              variant="outlined"
              onClick={replace}
              disabled={working || !lineItemId.trim()}
            >
              Replace
            </Button>
          </Stack>
          <Typography variant="caption" color="text.secondary">
            Delivery counted so far is kept.
          </Typography>
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
        </Collapse>
      </Box>
    </Section>
  );
}

function DeliverySection({ c }) {
  const [report, setReport] = useState(null);
  const [whiteLabel, setWhiteLabel] = useState(true);
  useEffect(() => {
    getCampaignReport({ campaignId: c.id })
      .then(setReport)
      .catch(() =>
        setReport({ days: [], totals: { impressions: 0, clicks: 0, ctr: 0 } })
      );
  }, [c.id]);
  const booked =
    c.type === "community_sponsor" ? null : Number(c.bookedImpressions ?? 0);
  const delivered =
    report?.totals.impressions ?? Number(c.deliveredImpressions ?? 0);
  const exportCsv = async () => {
    const r = await getCampaignReport({ campaignId: c.id, whiteLabel });
    download(`${c.sponsorName.replace(/\W+/g, "_")}_${c.id}.csv`, reportCsv(r));
  };
  return (
    <Section
      title="Delivery"
      description="Counted by Google Ad Manager and synced every hour."
      action={
        <Stack direction="row" spacing={2} alignItems="center">
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={whiteLabel}
                onChange={(e) => setWhiteLabel(e.target.checked)}
              />
            }
            label={
              <Typography variant="body2">Hide CruisaPalooza prices</Typography>
            }
          />
          <Button
            size="small"
            variant="outlined"
            startIcon={<Download size={14} />}
            onClick={exportCsv}
          >
            Export CSV
          </Button>
        </Stack>
      }
    >
      {!report ? (
        <Loading />
      ) : (
        <>
          <Grid container spacing={4} mb={4}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <Typography variant="body2" color="text.secondary">
                Impressions
              </Typography>
              <Typography variant="h4">
                {delivered.toLocaleString()}
                {booked ? (
                  <Typography
                    component="span"
                    variant="body1"
                    color="text.secondary"
                  >
                    {" "}
                    of {booked.toLocaleString()}
                  </Typography>
                ) : null}
              </Typography>
              {booked ? (
                <LinearProgress
                  variant="determinate"
                  value={Math.min(100, (delivered / booked) * 100)}
                  sx={{ mt: 2, height: 8, borderRadius: 4 }}
                />
              ) : null}
            </Grid>
            <Grid size={{ xs: 6, sm: 4 }}>
              <Typography variant="body2" color="text.secondary">
                Clicks
              </Typography>
              <Typography variant="h4">
                {report.totals.clicks.toLocaleString()}
              </Typography>
            </Grid>
            <Grid size={{ xs: 6, sm: 4 }}>
              <Typography variant="body2" color="text.secondary">
                Click-through rate
              </Typography>
              <Typography variant="h4">
                {(report.totals.ctr * 100).toFixed(2)}%
              </Typography>
            </Grid>
          </Grid>
          {report.days.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No delivery yet.
            </Typography>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Day</TableCell>
                  <TableCell align="right">Impressions</TableCell>
                  <TableCell align="right">Clicks</TableCell>
                  <TableCell align="right">CTR</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {report.days
                  .slice(-31)
                  .reverse()
                  .map((d) => (
                    <TableRow key={d.day}>
                      <TableCell>{fmtDay(d.day)}</TableCell>
                      <TableCell align="right">
                        {d.impressions.toLocaleString()}
                      </TableCell>
                      <TableCell align="right">
                        {d.clicks.toLocaleString()}
                      </TableCell>
                      <TableCell align="right">
                        {(d.ctr * 100).toFixed(2)}%
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </Section>
  );
}

function ReviewSection({ c, onDone }) {
  const [deciding, setDeciding] = useState(null);
  const [notes, setNotes] = useState("");
  return (
    <Section
      title={
        c.creative ? "Review this campaign" : "Waiting for the partner's ad"
      }
      tone="warning"
      description={
        c.creative
          ? "The partner paid for it. Check the ad, the landing page and the category, then approve or reject. Rejecting refunds the partner in full."
          : "The partner paid for it and will add the sponsor's ad in the Partner Portal. You can approve once it's in (you'll get a Program Alert). If it never arrives, reject it to refund them in full."
      }
    >
      <Stack direction="row" spacing={2}>
        <Button
          variant="contained"
          disabled={!c.creative}
          onClick={() => setDeciding("approve")}
        >
          Approve
        </Button>
        <Button
          color="error"
          variant="outlined"
          onClick={() => setDeciding("reject")}
        >
          Reject and refund
        </Button>
      </Stack>
      <ConfirmDialog
        open={!!deciding}
        title={
          deciding === "approve"
            ? "Approve this campaign?"
            : "Reject and refund?"
        }
        body={
          deciding === "approve"
            ? "Next you'll set it up in Ad Manager. It goes live when the line item is linked."
            : `The partner is refunded ${money(
                c.amountPaidCents ?? c.priceCents
              )} and sees your note.`
        }
        confirmLabel={deciding === "approve" ? "Approve" : "Reject and refund"}
        danger={deciding === "reject"}
        reason={false}
        canConfirm={deciding === "approve" || notes.trim().length >= 3}
        onClose={() => {
          setDeciding(null);
          setNotes("");
        }}
        onConfirm={async () => {
          await reviewCampaign({
            campaignId: c.id,
            decision: deciding,
            notes: notes.trim(),
          });
          setDeciding(null);
          onDone();
        }}
      >
        <TextField
          label={
            deciding === "approve"
              ? "Note to the partner (optional)"
              : "Why it was rejected"
          }
          helperText={
            deciding === "approve"
              ? undefined
              : "Sent to the partner. Be specific so they can fix it and book again."
          }
          multiline
          minRows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          autoFocus
        />
      </ConfirmDialog>
    </Section>
  );
}

function ManageSection({ c, communities, onDone }) {
  const [action, setAction] = useState(null);
  const [moveTo, setMoveTo] = useState("");
  const canRefund = c.type === "community_ads" && c.soldBy?.kind === "founder";
  const remaining = c.bookedImpressions
    ? Math.max(0, c.bookedImpressions - Number(c.deliveredImpressions ?? 0))
    : null;
  const refundEstimate =
    remaining != null && c.bookedImpressions
      ? Math.floor(((c.priceCents ?? 0) * remaining) / c.bookedImpressions)
      : null;
  const ACTIONS = {
    pause: {
      title: "Pause this campaign?",
      body: "The Ad Manager line item is paused first. Slots show AdMob ads until you resume.",
      label: "Pause",
      run: (reason) =>
        setCampaignStatus({ campaignId: c.id, action: "pause", reason }),
    },
    resume: {
      title: "Resume this campaign?",
      body: "The Ad Manager line item is resumed and the ad starts serving again.",
      label: "Resume",
      run: (reason) =>
        setCampaignStatus({ campaignId: c.id, action: "resume", reason }),
    },
    cancel: {
      title: "Cancel this campaign?",
      body: `The Ad Manager line item is paused and the campaign ends. Nothing is refunded${
        canRefund
          ? " (to refund the partner for what wasn't delivered, use Refund undelivered part instead)"
          : ""
      }. This can't be undone.`,
      label: "Cancel campaign",
      danger: true,
      run: (reason) =>
        setCampaignStatus({ campaignId: c.id, action: "cancel", reason }),
    },
    refund: {
      title: "Refund the undelivered part?",
      body: `Ends the campaign and refunds the partner about ${money(
        refundEstimate
      )} through Stripe for the ${
        remaining?.toLocaleString() ?? ""
      } impressions not delivered. The exact amount uses delivery at the moment you confirm. This can't be undone.`,
      label: "Refund",
      danger: true,
      run: (reason) => refundCampaignRemainder({ campaignId: c.id, reason }),
    },
    move: {
      title: "Move the rest to another community?",
      body: `The current line item is paused. The ${
        remaining?.toLocaleString() ?? ""
      } impressions left move to the community you choose, and you'll link a new line item for them.`,
      label: "Move",
      run: (reason) =>
        moveCampaign({ campaignId: c.id, toCommunityId: moveTo, reason }),
    },
  };
  const a = action ? ACTIONS[action] : null;
  return (
    <Section title="Manage">
      <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
        {c.status === "approved" && c.gam?.lineItemId && (
          <Button variant="outlined" onClick={() => setAction("pause")}>
            Pause
          </Button>
        )}
        {c.status === "paused" && (
          <Button variant="contained" onClick={() => setAction("resume")}>
            Resume
          </Button>
        )}
        {c.type === "community_ads" && (
          <Button
            variant="outlined"
            onClick={() => {
              setMoveTo("");
              setAction("move");
            }}
          >
            Move to another community
          </Button>
        )}
        {canRefund && (
          <Button
            color="error"
            variant="outlined"
            onClick={() => setAction("refund")}
          >
            Refund undelivered part
          </Button>
        )}
        <Button color="error" onClick={() => setAction("cancel")}>
          Cancel campaign
        </Button>
      </Stack>
      <ConfirmDialog
        open={!!a}
        title={a?.title}
        body={a?.body}
        confirmLabel={a?.label}
        danger={a?.danger}
        canConfirm={action !== "move" || !!moveTo}
        onClose={() => setAction(null)}
        onConfirm={async (reason) => {
          await a.run(reason);
          setAction(null);
          onDone();
        }}
      >
        {action === "move" && (
          <TextField
            select
            label="Move to"
            value={moveTo}
            onChange={(e) => setMoveTo(e.target.value)}
          >
            {communities
              .filter((x) => x.id !== c.communityId)
              .map((x) => (
                <MenuItem key={x.id} value={x.id}>
                  {x.name}
                </MenuItem>
              ))}
          </TextField>
        )}
      </ConfirmDialog>
    </Section>
  );
}

function CampaignDetail() {
  const helpOpen = useHelpPanelOpen();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(
    params.get("created")
      ? {
          text: "Campaign created. Set it up in Ad Manager below; it goes live when the line item is linked.",
        }
      : null
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      const [campaigns, communities, p] = await Promise.all([
        listCampaigns(),
        listPartnerCommunities(),
        listPartners(),
      ]);
      setData({
        c: campaigns.find((x) => x.id === id) ?? null,
        communities,
        partners: p.partners ?? [],
      });
    } catch (e) {
      setError(errText(e));
    }
  }, [id]);
  useEffect(() => {
    load();
    if (params.get("created")) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const names = useMemo(
    () =>
      Object.fromEntries(
        (data?.partners ?? []).map((p) => [
          p.id,
          p.displayName ?? (p.cpid ? `~${p.cpid}` : p.id),
        ])
      ),
    [data]
  );
  const back = { to: "/partner-program/sponsorship", label: "Sponsorship" };

  if (error)
    return (
      <>
        <PageHeader title="Campaign" back={back} help="gam" />
        <Alert severity="error">{error}</Alert>
      </>
    );
  if (!data)
    return (
      <>
        <PageHeader title="Campaign" back={back} help="gam" />
        <Loading />
      </>
    );
  const c = data.c;
  if (!c)
    return (
      <>
        <PageHeader title="Campaign" back={back} help="gam" />
        <Card variant="outlined">
          <EmptyState
            title="Campaign not found"
            body="It may have been deleted."
          />
        </Card>
      </>
    );

  const s = campaignState(c);
  const communityName =
    data.communities.find((x) => x.id === c.communityId)?.name ?? c.communityId;
  const paid =
    c.soldBy?.kind === "founder" && c.type !== "platform"
      ? c.amountPaidCents ?? c.priceCents
      : c.grossCents;
  const active = ["approved", "paused"].includes(c.status);

  return (
    <React.Fragment>
      <Helmet title={c.sponsorName} />
      <PageHeader
        help={
          {
            review: "review",
            waiting_ad: "ad-later",
            setup: "gam",
            live: "golive",
            sync: "trouble",
            paused: "run",
            ended: "run",
            payment: "partner-books",
          }[s.key] ?? "run"
        }
        title={c.sponsorName}
        chips={<StatusChip label={s.label} tone={s.tone} size="medium" />}
        subtitle={`${PRODUCTS[c.type]?.long ?? c.type} · ${
          c.communityId ? communityName : "whole app"
        } · sold by ${soldByLabel(c, names)}`}
        back={back}
      />
      <Notice notice={notice} onClose={() => setNotice(null)} />

      <Grid container spacing={6} alignItems="flex-start">
        <Grid size={{ xs: 12, lg: helpOpen ? 12 : 8 }}>
          {c.status === "pending_review" && (
            <ReviewSection c={c} onDone={load} />
          )}
          {c.status === "approved" && !c.gam?.lineItemId && (
            <Section
              title="Set it up in Google Ad Manager"
              tone="warning"
              description="The campaign is approved but not serving yet. Follow these steps in Ad Manager, then link the line item."
            >
              <AdManagerSteps
                c={c}
                onLinked={() => {
                  setNotice({
                    text: "Linked. The campaign is live; Ad Manager may take up to an hour to start serving.",
                  });
                  load();
                }}
              />
            </Section>
          )}
          {c.gam?.lineItemId && (
            <AdManagerStatus c={c} onChanged={load} setNotice={setNotice} />
          )}
          {c.gam?.relinkPending &&
            !c.gam?.lineItemId &&
            c.status !== "approved" && (
              <Alert severity="info" sx={{ mb: 6 }}>
                This campaign was moved. Link a new line item for the remaining
                impressions.
              </Alert>
            )}
          {(c.gam?.lineItemId ||
            Number(c.deliveredImpressions ?? 0) > 0 ||
            ["completed", "cancelled"].includes(c.status)) && (
            <DeliverySection c={c} />
          )}
          {active && (
            <ManageSection c={c} communities={data.communities} onDone={load} />
          )}
        </Grid>

        <Grid size={{ xs: 12, lg: helpOpen ? 12 : 4 }}>
          <Section title="The ad">
            <Creative c={c} />
          </Section>
          <Section title="Details">
            <Facts
              stacked
              rows={[
                ["Category", c.category],
                c.type === "community_sponsor" && [
                  "Month",
                  monthLabel(c.sponsorMonth),
                ],
                c.type === "platform" && [
                  "Dates",
                  c.startAt || c.endAt
                    ? `${dateLabel(c.startAt)} – ${dateLabel(c.endAt)}`
                    : "No end date",
                ],
                c.type !== "community_sponsor" && [
                  "Impressions sold",
                  Number(c.bookedImpressions ?? 0).toLocaleString(),
                ],
                c.dailyMax && [
                  "Daily maximum",
                  Number(c.dailyMax).toLocaleString(),
                ],
                ["Sponsor paid", money(paid)],
                c.refundedCents ? ["Refunded", money(c.refundedCents)] : null,
                ["Created", dateTimeLabel(c.createdAt)],
                c.review?.notes && ["Review note", c.review.notes],
                ["Campaign ID", c.id, c.id],
              ]}
            />
          </Section>
        </Grid>
      </Grid>
    </React.Fragment>
  );
}

export default CampaignDetail;
