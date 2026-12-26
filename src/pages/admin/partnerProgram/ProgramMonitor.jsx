import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import {
  Alert,
  Box,
  Button,
  Grid,
  LinearProgress,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { RefreshCw } from "lucide-react";
import {
  ConfirmDialog,
  Loading,
  PageHeader,
  Section,
  StatCard,
  StatusChip,
  errText,
  monthLabel,
} from "./ui";

import {
  currentConfig,
  getProgramState,
  listConfigVersions,
  listPartners,
  listProgramMonths,
  money,
  startEarlyGraduation,
} from "@/services/partnerProgramAdmin";

// Same defaults as functions/src/partnerProgram/engine/engine.ts.
const MILESTONES = [
  { tier: 1, thresholdCents: 500_000, bonusCents: 100_000 },
  { tier: 2, thresholdCents: 1_000_000, bonusCents: 500_000 },
  { tier: 3, thresholdCents: 2_500_000, bonusCents: 1_000_000 },
  { tier: 4, thresholdCents: 5_000_000, bonusCents: 2_000_000 },
];
const QUARTER_MINIMUMS = [
  200_000, 500_000, 950_000, 1_400_000, 1_850_000, 2_300_000, 2_750_000,
  3_200_000, 3_650_000, 4_100_000, 4_550_000, 5_000_000,
];
const RATES = { 0: 600, 1: 600, 2: 500, 3: 400, 4: 400 };

function ProgramMonitor() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [gradOpen, setGradOpen] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [state, versions, months, partners] = await Promise.all([
        getProgramState(),
        listConfigVersions(),
        listProgramMonths(),
        listPartners(),
      ]);
      const cfg = currentConfig(versions);
      setData({
        state,
        cfg,
        latest: months[0] ?? null,
        names: Object.fromEntries(
          (partners.partners ?? []).map((p) => [
            p.id,
            p.displayName ?? (p.cpid ? `~${p.cpid}` : p.id),
          ])
        ),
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
    const { state, cfg, latest } = data;
    const milestones = cfg?.milestones ?? MILESTONES;
    const minimums = cfg?.quarterlyMinimumsCents ?? QUARTER_MINIMUMS;
    const growth = cfg?.growthPeriodMonths ?? 36;
    const windowMonths = cfg?.finalMilestoneWindowMonths ?? 6;
    const st = latest?.stateAfter ?? null;
    const history = st?.milestoneRevenueHistory ?? [];
    const lastIndex = st?.lastClosedIndex ?? 0;
    const qualified = st?.qualifiedTiers ?? {};
    const tier = Math.max(0, ...Object.keys(qualified).map(Number));
    const rate =
      (cfg?.allocation?.poolPctPerFounderByTierBps ?? RATES)[tier] ?? 0;
    const next =
      milestones.find((m) => qualified[m.tier] === undefined) ?? null;
    let streak = 0;
    if (next)
      for (
        let i = history.length - 1;
        i >= 0 && history[i] >= next.thresholdCents;
        i--
      )
        streak++;
    const qIndex = Math.ceil((lastIndex + 1) / 3);
    const qStart = (qIndex - 1) * 3;
    const qMonths = history.slice(qStart, lastIndex);
    const qAvg = qMonths.length
      ? Math.floor(qMonths.reduce((a, b) => a + b, 0) / qMonths.length)
      : null;
    const first = st?.firstFinalThresholdIndex ?? null;
    const owed = {};
    for (const l of st?.liabilities ?? []) {
      const o = owed[l.partnerId] ?? { earned: 0, paid: 0 };
      o.earned += l.amountCents;
      o.paid += l.paidCents;
      owed[l.partnerId] = o;
    }
    return {
      lastIndex,
      tier,
      rate,
      next,
      streak,
      qIndex,
      qAvg,
      qMin: minimums[qIndex - 1] ?? null,
      qMonthsDone: qMonths.length,
      misses: st?.consecutiveQuarterMisses ?? 0,
      first,
      windowEnd: first !== null ? first + windowMonths : null,
      monthsLeft: Math.max(0, growth - lastIndex),
      growth,
      reserve: st?.reserveBalanceCents ?? 0,
      owed,
      status: st?.status ?? (cfg?.programStartMonth ? "growth" : "not started"),
      lastMonth: latest?.id ?? null,
      lastMilestoneRevenue: history.length ? history[history.length - 1] : null,
      finalExpired: st?.finalWindowExpired ?? false,
    };
  }, [data]);

  const STATUS = {
    growth: ["Growth period", "info"],
    "not started": ["Not started", "default"],
    settling: ["Settling (paying out the reserve)", "warning"],
    graduated: ["Graduated", "success"],
  };
  const [statusLabel, statusTone] = view
    ? STATUS[view.status] ?? [view.status, "default"]
    : ["", "default"];
  const owedTotal = view
    ? Object.values(view.owed).reduce((s, o) => s + o.earned - o.paid, 0)
    : 0;

  return (
    <React.Fragment>
      <Helmet title="Program Monitor" />
      <PageHeader
        help={{ doc: "payments", section: "founders" }}
        title="Program Monitor"
        chips={
          view && (
            <StatusChip label={statusLabel} tone={statusTone} size="medium" />
          )
        }
        subtitle={
          view
            ? `Founding Growth Program · month 1 ${
                data.cfg?.programStartMonth
                  ? monthLabel(data.cfg.programStartMonth)
                  : "not set"
              } · last closed ${
                view.lastMonth ? monthLabel(view.lastMonth) : "none"
              }${
                data.state?.earlyGraduationStartMonth
                  ? ` · early graduation from ${monthLabel(
                      data.state.earlyGraduationStartMonth
                    )}`
                  : ""
              }. Figures update when a month is closed.`
            : undefined
        }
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
        <>
          <Grid container spacing={4} mb={6}>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <StatCard
                label="Months closed"
                value={view.lastIndex}
                sub={`Quarter ${Math.ceil(Math.max(view.lastIndex, 1) / 3)} · ${
                  view.monthsLeft
                } of ${view.growth} growth months left`}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <StatCard
                label="Tier · share per founder"
                value={`${view.tier} · ${(view.rate / 100).toFixed(0)}%`}
                sub={`Founders' pool: ${((view.rate * 5) / 100).toFixed(
                  0
                )}% of AdMob revenue`}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <StatCard
                label="Bonus reserve"
                value={money(view.reserve)}
                sub={`Bonuses still owed: ${money(owedTotal)}`}
                tone={owedTotal > view.reserve ? "warning" : undefined}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <StatCard
                label="Quarters missed in a row"
                value={view.misses}
                tone={view.misses >= 2 ? "warning" : undefined}
                sub={
                  view.misses >= 3
                    ? "Early graduation can be started"
                    : "3 in a row allows early graduation"
                }
              />
            </Grid>
          </Grid>

          <Section
            title="Next milestone"
            description="A milestone pays each founder a bonus once monthly revenue stays at or above its threshold for 3 months in a row."
          >
            {view.next ? (
              <>
                <Typography mb={2}>
                  <b>{money(view.next.thresholdCents)}</b> a month for 3 months
                  in a row → <b>{money(view.next.bonusCents)}</b> per founder.
                </Typography>
                <LinearProgress
                  variant="determinate"
                  sx={{ height: 10, borderRadius: 5 }}
                  value={Math.min(
                    100,
                    ((view.lastMilestoneRevenue ?? 0) /
                      view.next.thresholdCents) *
                      100
                  )}
                />
                <Box display="flex" justifyContent="space-between" mt={2}>
                  <Typography variant="body2" color="text.secondary">
                    Last month: {money(view.lastMilestoneRevenue)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Months in a row at or above: {view.streak} of 3
                  </Typography>
                </Box>
              </>
            ) : (
              <Typography>All milestones qualified.</Typography>
            )}
            <Typography variant="body2" color="text.secondary" mt={4}>
              $50K window:{" "}
              {view.first === null
                ? "not open yet (no $50K month)"
                : view.finalExpired
                ? `closed without qualifying (opened month ${view.first})`
                : `opened month ${view.first}, must qualify by month ${view.windowEnd}`}
            </Typography>
          </Section>

          <Section
            title={`This quarter (quarter ${view.qIndex})`}
            description="Each quarter's average monthly revenue must meet a rising minimum. Missing three quarters in a row allows early graduation."
          >
            <Typography>
              {view.qMonthsDone === 0
                ? "No months of this quarter are closed yet."
                : `Average so far: ${money(view.qAvg)} a month over ${
                    view.qMonthsDone
                  } month${
                    view.qMonthsDone > 1 ? "s" : ""
                  }, against a minimum of ${money(view.qMin)}.`}
            </Typography>
          </Section>

          <Section title="Bonuses by founder">
            {Object.keys(view.owed).length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No bonuses earned yet.
              </Typography>
            ) : (
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Founder</TableCell>
                    <TableCell align="right">Earned</TableCell>
                    <TableCell align="right">Paid</TableCell>
                    <TableCell align="right">Still owed</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {Object.entries(view.owed).map(([pid, o]) => (
                    <TableRow key={pid}>
                      <TableCell>{data.names[pid] ?? pid}</TableCell>
                      <TableCell align="right">{money(o.earned)}</TableCell>
                      <TableCell align="right">{money(o.paid)}</TableCell>
                      <TableCell align="right">
                        {money(o.earned - o.paid)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>

          {view.status === "growth" &&
            !data.state?.earlyGraduationStartMonth &&
            data.cfg?.programStartMonth && (
              <Section
                title="Early graduation"
                tone="error"
                description="Ends the Founding Growth Program early: every founder's recurring share winds down over 3 closed months, then stops. Normally used after 3 missed quarters in a row."
              >
                <Button
                  color="error"
                  variant="outlined"
                  onClick={() => setGradOpen(true)}
                >
                  Start early graduation…
                </Button>
              </Section>
            )}
        </>
      )}

      <ConfirmDialog
        open={gradOpen}
        title="Start early graduation?"
        body="Every founder's recurring share winds down over the next 3 closed months (100%, 75%, 50%), then stops. Bonuses already earned are still paid from the reserve; milestones not yet reached pay nothing. This can't be undone."
        confirmLabel="Start early graduation"
        danger
        onClose={() => setGradOpen(false)}
        onConfirm={async (reason) => {
          await startEarlyGraduation(reason);
          setGradOpen(false);
          load();
        }}
      />
    </React.Fragment>
  );
}

export default ProgramMonitor;
