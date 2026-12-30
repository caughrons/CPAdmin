// Revenue & Monthly Close: AdMob estimates come in daily; when AdMob pays for
// a month it's finalized with the amount paid, then closed in order. The top
// card says what to do next.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link as RouterLink } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  InputAdornment,
  Stack,
  Step,
  StepLabel,
  Stepper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
  CircularProgress,
} from "@mui/material";
import { CloudDownload, RefreshCw } from "lucide-react";

import {
  closeProgramMonth,
  currentConfig,
  finalizeMonth,
  listConfigVersions,
  listPartners,
  listRevenueMonths,
  money,
  runAdmobImport,
} from "@/services/partnerProgramAdmin";
import {
  ConfirmDialog,
  Facts,
  Loading,
  Notice,
  PageHeader,
  Section,
  StatCard,
  StatusChip,
  errText,
  monthLabel,
} from "./ui";

const STATUS = {
  open: { label: "Estimate", tone: "default" },
  finalized: { label: "Finalized", tone: "info" },
  closed: { label: "Closed", tone: "success" },
};

function monthAdd(month, n) {
  const [y, m] = month.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

function FinalizeDialog({ row, onClose, onDone }) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const refinal = row?.status === "finalized";
  useEffect(() => {
    if (!row) return;
    setAmount(
      row.admobFinalizedCents != null
        ? (row.admobFinalizedCents / 100).toFixed(2)
        : ""
    );
    setNote("");
  }, [row]);
  const cents = Math.round(Number(amount) * 100);
  const diff =
    row?.admobEstimatedCents != null && amount !== ""
      ? cents - row.admobEstimatedCents
      : null;
  return (
    <ConfirmDialog
      open={!!row}
      title={`${refinal ? "Change" : "Finalize"} ${monthLabel(row?.id)}`}
      body={`Enter what AdMob actually paid for ${monthLabel(
        row?.id
      )}. It's under AdMob → Payments, usually around the 21st of the following month.`}
      confirmLabel={refinal ? "Save" : "Finalize"}
      reason={refinal}
      reasonLabel="Why it's changing"
      canConfirm={amount !== "" && Number.isFinite(cents) && cents >= 0}
      onClose={onClose}
      onConfirm={async (reason) => {
        await finalizeMonth({
          month: row.id,
          admobFinalizedCents: cents,
          note,
          reason: refinal ? reason : undefined,
        });
        onDone();
      }}
    >
      <TextField
        label="Amount AdMob paid"
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
        InputProps={{
          startAdornment: <InputAdornment position="start">$</InputAdornment>,
        }}
        inputProps={{ inputMode: "decimal" }}
        helperText={`AdMob's estimate was ${money(row?.admobEstimatedCents)}${
          diff != null ? ` (${diff >= 0 ? "+" : ""}${money(diff)})` : ""
        }.`}
        autoFocus={!refinal}
      />
      <TextField
        label="Note (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        helperText="For example, an invalid-traffic deduction AdMob made."
      />
    </ConfirmDialog>
  );
}

function CloseDialog({ month, names, onClose, onDone }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [committing, setCommitting] = useState(false);
  useEffect(() => {
    if (!month) return;
    setPreview(null);
    setError(null);
    setCommitting(false);
    closeProgramMonth(month, false)
      .then(setPreview)
      .catch((e) => setError(errText(e)));
  }, [month]);
  const r = preview?.result;
  const partnerOnly = preview?.mode === "partner_only";
  const ads = preview?.contentAds ?? null;
  const credits = Object.entries(preview?.credits ?? {}).filter(
    ([, c]) => c.cents > 0
  );
  const nameOf = (pid) => preview?.names?.[pid] ?? names[pid] ?? pid;
  const commit = async () => {
    setCommitting(true);
    setError(null);
    try {
      await closeProgramMonth(month, true);
      onDone();
    } catch (e) {
      setError(errText(e));
      setCommitting(false);
    }
  };
  return (
    <Dialog
      open={!!month}
      onClose={() => {
        if (!committing) onClose();
      }}
      maxWidth="md"
      fullWidth
    >
      <DialogTitle>
        Close {monthLabel(month)}
        {r ? ` · program month ${r.index}` : ""}
        {partnerOnly ? " · partner earnings only" : ""}
      </DialogTitle>
      <DialogContent>
        {!preview && !error && <Loading />}
        {partnerOnly && (
          <Stack spacing={6} mt={1}>
            <Alert severity="info">
              The Founding Growth Program hasn't started for this month, so this
              close pays partner earnings only: sponsorship credits and
              community ad earnings. Nothing is saved until you confirm.
            </Alert>
            <PartnerEarnings ads={ads} credits={credits} nameOf={nameOf} />
          </Stack>
        )}
        {error && (
          <Alert severity="error" sx={{ mb: 4 }}>
            {error}
          </Alert>
        )}
        {r && (
          <Stack spacing={6} mt={1}>
            <Alert severity="info">
              This is a preview. Nothing is saved until you confirm, and a
              closed month can't be changed.
            </Alert>
            <Grid container spacing={3}>
              <Grid size={{ xs: 6, md: 3 }}>
                <StatCard label="AdMob revenue" value={money(r.carCents)} />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <StatCard
                  label="Sponsorship (counted)"
                  value={money(r.sponsorshipCountedCents)}
                  sub={`of ${money(r.sponsorshipNetCents)} CruisaPalooza net`}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <StatCard
                  label="Founders' pool"
                  value={money(r.poolCents)}
                  sub={`Tier ${r.tierAtStart} · ${(
                    r.ratePerFounderBps / 100
                  ).toFixed(2)}% each`}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <StatCard
                  label="CruisaPalooza keeps"
                  value={money(r.cpRetainedCents)}
                />
              </Grid>
            </Grid>
            <Box>
              <Typography variant="subtitle1" fontWeight={600} mb={2}>
                What each founder is paid
              </Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Founder</TableCell>
                    <TableCell align="right">Share</TableCell>
                    <TableCell align="right">Bonus paid</TableCell>
                    <TableCell align="right">New bonus earned</TableCell>
                    <TableCell align="right">Payable</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(preview.statements ?? []).map((s) => (
                    <TableRow key={s.partnerId}>
                      <TableCell>
                        {nameOf(s.partnerId)} · seat {s.seat}
                        {s.shareBasis === "wind_down"
                          ? ` (wind-down ${s.windDownPct}%)`
                          : ""}
                      </TableCell>
                      <TableCell align="right">{money(s.shareCents)}</TableCell>
                      <TableCell align="right">
                        {money(s.bonusPaidCents)}
                      </TableCell>
                      <TableCell align="right">
                        {money(s.newBonuses.reduce((x, b) => x + b.cents, 0))}
                      </TableCell>
                      <TableCell align="right">
                        <b>{money(s.totalPayableCents)}</b>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
            <Box>
              <Typography variant="subtitle1" fontWeight={600} mb={2}>
                Bonus reserve
              </Typography>
              <Facts
                dense
                rows={[
                  ["Before", money(r.reserveBalanceBeforeCents)],
                  ["Added this month", money(r.reserveAccrualCents)],
                  ["Bonuses paid from it", `−${money(r.reserveDrawCents)}`],
                  r.reserveReleaseCents > 0 && [
                    "Released to CruisaPalooza",
                    `−${money(r.reserveReleaseCents)}`,
                  ],
                  ["After", money(r.reserveBalanceAfterCents)],
                  ["Bonuses still owed", money(r.outstandingAfterCents)],
                ]}
              />
            </Box>
            <PartnerEarnings ads={ads} credits={credits} nameOf={nameOf} />
            {r.milestonesQualified.map((m) => (
              <Alert key={m.thresholdCents} severity="success">
                {money(m.thresholdCents)} milestone qualified:{" "}
                {money(m.bonusCents)} each for {m.recipients.length} founders,
                paid from next month.
              </Alert>
            ))}
            {r.quarterResult && (
              <Alert severity={r.quarterResult.passed ? "success" : "warning"}>
                Quarter {r.quarterResult.quarterIndex}: average{" "}
                {money(r.quarterResult.averageCents)} a month against a minimum
                of {money(r.quarterResult.minimumCents)}.{" "}
                {r.quarterResult.passed
                  ? "Passed."
                  : `Missed (${r.quarterResult.consecutiveMisses} in a row).`}
              </Alert>
            )}
            {r.alerts
              .filter((a) => a.type !== "milestone_qualified")
              .map((a, i) => (
                <Alert key={i} severity="warning">
                  {a.message}
                </Alert>
              ))}
            <Typography variant="caption" color="text.secondary">
              Program status after: {r.statusAfter} · calculation{" "}
              {r.calcVersion} · settings {r.configVersion}
            </Typography>
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 6, pb: 4 }}>
        <Button onClick={onClose} disabled={committing}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={commit}
          disabled={!preview || committing}
        >
          {committing ? (
            <CircularProgress size={18} color="inherit" />
          ) : (
            `Close ${monthLabel(month)} and create payouts`
          )}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Sponsorship credits and community ad earnings in a close preview. */
function PartnerEarnings({ ads, credits, nameOf }) {
  const rows = (ads?.partners ?? []).filter(
    (p) => p.earnedCents > 0 || p.carriedInCents > 0
  );
  if (rows.length === 0 && credits.length === 0) return null;
  const perThousand = ads ? (ads.valuePerAdMicroCents * 1000) / 1e6 : 0;
  return (
    <>
      {rows.length > 0 && (
        <Box>
          <Typography variant="subtitle1" fontWeight={600} mb={1}>
            Community ad earnings
          </Typography>
          <Typography variant="body2" color="text.secondary" mb={2}>
            {money(Math.floor(perThousand))} per 1,000 ads this month ·{" "}
            {(ads.rateBps / 100).toFixed(ads.rateBps % 100 ? 2 : 0)}% share ·
            paid from what CruisaPalooza keeps.
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Partner</TableCell>
                <TableCell align="right">Ads counted</TableCell>
                <TableCell align="right">Earned</TableCell>
                <TableCell align="right">Carried in</TableCell>
                <TableCell align="right">Paid now</TableCell>
                <TableCell align="right">Carried out</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.uid}>
                  <TableCell>{nameOf(p.uid)}</TableCell>
                  <TableCell align="right">
                    {p.ads.toLocaleString("en-US")}
                  </TableCell>
                  <TableCell align="right">{money(p.earnedCents)}</TableCell>
                  <TableCell align="right">{money(p.carriedInCents)}</TableCell>
                  <TableCell align="right">
                    <b>{money(p.payableCents)}</b>
                  </TableCell>
                  <TableCell align="right">{money(p.carryOutCents)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
      {credits.length > 0 && (
        <Box>
          <Typography variant="subtitle1" fontWeight={600} mb={2}>
            Sponsorship credits
          </Typography>
          <Facts
            dense
            rows={credits.map(([pid, c]) => [nameOf(pid), money(c.cents)])}
          />
        </Box>
      )}
    </>
  );
}

function RevenueClose() {
  const [months, setMonths] = useState(null);
  const [startMonth, setStartMonth] = useState(null);
  const [names, setNames] = useState({});
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [importing, setImporting] = useState(false);
  const [finalizing, setFinalizing] = useState(null);
  const [closing, setClosing] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [m, versions, p] = await Promise.all([
        listRevenueMonths(),
        listConfigVersions(),
        listPartners(),
      ]);
      setMonths(m);
      setStartMonth(currentConfig(versions)?.programStartMonth ?? null);
      setNames(
        Object.fromEntries(
          (p.partners ?? []).map((x) => [
            x.id,
            x.displayName ?? (x.cpid ? `~${x.cpid}` : x.id),
          ])
        )
      );
    } catch (e) {
      setError(errText(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(
    now.getMonth() + 1
  ).padStart(2, "0")}`;
  const lastClosed = useMemo(
    () =>
      (months ?? [])
        .filter((m) => m.status === "closed")
        .map((m) => m.id)
        .sort()
        .pop() ?? null,
    [months]
  );
  const oldestMonth =
    (months ?? [])
      .map((m) => m.id)
      .sort()
      .shift() ?? null;
  // Months close in order. Before month 1 is set (or before it), a close pays
  // partner earnings only (sponsorship credits, community ads).
  const nextToClose = lastClosed
    ? monthAdd(lastClosed, 1)
    : startMonth ?? oldestMonth;
  const rows = useMemo(() => {
    const byId = Object.fromEntries((months ?? []).map((m) => [m.id, m]));
    const ids = new Set((months ?? []).map((m) => m.id));
    if (startMonth)
      for (let m = startMonth; m < currentMonth; m = monthAdd(m, 1)) ids.add(m);
    return [...ids]
      .sort()
      .reverse()
      .map((id) => byId[id] ?? { id, status: "open" });
  }, [months, startMonth, currentMonth]);
  const next = rows.find((m) => m.id === nextToClose) ?? null;

  const doImport = async () => {
    setImporting(true);
    try {
      const r = await runAdmobImport(35);
      setNotice({
        text: `Imported ${r.days} days from AdMob${
          r.months?.length ? ` (${r.months.map(monthLabel).join(", ")})` : ""
        }.`,
      });
      load();
    } catch (e) {
      setNotice({ text: errText(e), tone: "error" });
    } finally {
      setImporting(false);
    }
  };

  // What to do next, in words, with the one button for it.
  let nextStep = null;
  if (!startMonth && !next) {
    nextStep = {
      step: -1,
      text: "The program hasn't started. Set program month 1 in Program Settings; months close in order from there. Until then, months with partner earnings can still be closed here.",
      action: (
        <Button
          component={RouterLink}
          to="/partner-program/settings"
          variant="outlined"
        >
          Program Settings
        </Button>
      ),
    };
  } else if (next && next.id >= currentMonth) {
    nextStep = {
      step: 0,
      text: `${monthLabel(
        next.id
      )} is still running. Finalize it once AdMob pays for it, around the 21st of the next month.`,
    };
  } else if (next && next.status !== "finalized" && next.status !== "closed") {
    nextStep = {
      step: 0,
      text: `Finalize ${monthLabel(next.id)} with the amount AdMob paid.`,
      action: (
        <Button variant="contained" onClick={() => setFinalizing(next)}>
          Finalize {monthLabel(next.id)}
        </Button>
      ),
    };
  } else if (next && next.status === "finalized") {
    nextStep = {
      step: 1,
      text: `${monthLabel(next.id)} is finalized. Close it to ${
        startMonth && next.id >= startMonth
          ? "calculate founder shares and create payouts"
          : "pay partner earnings (the founding program hasn't started for it)"
      }.`,
      action: (
        <Button variant="contained" onClick={() => setClosing(next.id)}>
          Review and close {monthLabel(next.id)}
        </Button>
      ),
    };
  }

  return (
    <React.Fragment>
      <Helmet title="Revenue & Close" />
      <PageHeader
        help={{ doc: "payments", section: "close" }}
        title="Revenue & Monthly Close"
        subtitle="AdMob estimates are imported every day. Each month, once AdMob pays, enter the amount paid (finalize), then close the month to pay founders. Months close in order."
        actions={
          <>
            <Button startIcon={<RefreshCw size={16} />} onClick={load}>
              Refresh
            </Button>
            <Button
              variant="outlined"
              startIcon={
                importing ? (
                  <CircularProgress size={16} />
                ) : (
                  <CloudDownload size={16} />
                )
              }
              onClick={doImport}
              disabled={importing}
            >
              {importing ? "Importing…" : "Import from AdMob now"}
            </Button>
          </>
        }
      />
      {error && (
        <Alert severity="error" sx={{ mb: 6 }}>
          {error}
        </Alert>
      )}
      <Notice notice={notice} onClose={() => setNotice(null)} />
      {months === null ? (
        <Loading />
      ) : (
        <>
          {nextStep && (
            <Card
              variant="outlined"
              sx={{
                mb: 6,
                borderColor:
                  nextStep.action && nextStep.step >= 0
                    ? "primary.main"
                    : undefined,
                borderWidth: nextStep.action && nextStep.step >= 0 ? 2 : 1,
              }}
            >
              <CardContent sx={{ p: 6 }}>
                <Typography variant="overline" color="text.secondary">
                  Next step
                </Typography>
                {nextStep.step >= 0 && (
                  <Stepper
                    activeStep={nextStep.step}
                    sx={{ my: 4, maxWidth: 520 }}
                  >
                    <Step>
                      <StepLabel>Finalize</StepLabel>
                    </Step>
                    <Step>
                      <StepLabel>Close</StepLabel>
                    </Step>
                    <Step>
                      <StepLabel>Pay founders</StepLabel>
                    </Step>
                  </Stepper>
                )}
                <Stack
                  direction={{ xs: "column", md: "row" }}
                  spacing={4}
                  justifyContent="space-between"
                  alignItems={{ md: "center" }}
                >
                  <Typography>{nextStep.text}</Typography>
                  {nextStep.action}
                </Stack>
              </CardContent>
            </Card>
          )}

          <Section
            title="Months"
            description={
              startMonth
                ? `Program month 1 is ${monthLabel(
                    startMonth
                  )}. Earlier months close for partner earnings only.`
                : "The founding program hasn't started. Months close for partner earnings only (sponsorship credits, community ads)."
            }
          >
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Month</TableCell>
                  <TableCell align="right">AdMob estimate</TableCell>
                  <TableCell align="right">AdMob paid</TableCell>
                  <TableCell align="right">Difference</TableCell>
                  <TableCell align="right">Sponsorship (CP net)</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <Typography variant="body2" color="text.secondary">
                        No revenue imported yet.
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
                {rows.map((m) => {
                  const st =
                    m.id >= currentMonth
                      ? { label: "In progress", tone: "default" }
                      : STATUS[m.status] ?? {
                          label: m.status,
                          tone: "default",
                        };
                  const d = m.differenceFromEstimateCents;
                  return (
                    <TableRow key={m.id}>
                      <TableCell>{monthLabel(m.id)}</TableCell>
                      <TableCell align="right">
                        {money(m.admobEstimatedCents)}
                      </TableCell>
                      <TableCell align="right">
                        {money(m.admobFinalizedCents)}
                      </TableCell>
                      <TableCell align="right">
                        {d == null ? (
                          "—"
                        ) : (
                          <Typography
                            variant="body2"
                            component="span"
                            color={d < 0 ? "error.main" : "success.main"}
                          >
                            {d >= 0 ? "+" : ""}
                            {money(d)}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        {money(m.sponsorshipNetCents ?? 0)}
                      </TableCell>
                      <TableCell>
                        <StatusChip label={st.label} tone={st.tone} />
                      </TableCell>
                      <TableCell align="right">
                        <Stack
                          direction="row"
                          spacing={1}
                          justifyContent="flex-end"
                        >
                          {m.status !== "closed" && m.id < currentMonth && (
                            <Button
                              size="small"
                              onClick={() => setFinalizing(m)}
                            >
                              {m.status === "finalized"
                                ? "Change amount"
                                : "Finalize"}
                            </Button>
                          )}
                          {m.id === nextToClose && m.status === "finalized" && (
                            <Button
                              size="small"
                              variant="contained"
                              onClick={() => setClosing(m.id)}
                            >
                              Close
                            </Button>
                          )}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Section>
        </>
      )}
      <FinalizeDialog
        row={finalizing}
        onClose={() => setFinalizing(null)}
        onDone={() => {
          setFinalizing(null);
          setNotice({ text: "Finalized." });
          load();
        }}
      />
      <CloseDialog
        month={closing}
        names={names}
        onClose={() => setClosing(null)}
        onDone={() => {
          setNotice({
            text: `${monthLabel(
              closing
            )} closed. Statements and payouts were created; send them from Payouts.`,
          });
          setClosing(null);
          load();
        }}
      />
    </React.Fragment>
  );
}

export default RevenueClose;
