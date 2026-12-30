// Program Alerts: what needs attention, each with a link to where to act.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link as RouterLink } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { RefreshCw } from "lucide-react";

import { acknowledgeAlert, listAlerts } from "@/services/partnerProgramAdmin";
import {
  ConfirmDialog,
  EmptyState,
  FilterChips,
  Loading,
  Notice,
  PageHeader,
  StatusChip,
  dateTimeLabel,
  errText,
} from "./ui";

const PARTNERS = "/partner-program/partners";
const SPONSORSHIP = "/partner-program/sponsorship";
const REVENUE = "/partner-program/revenue";
const MONITOR = "/partner-program/monitor";

// label, tone, area, where to act
const TYPES = {
  partner_no_post: ["No post to everyone", "warning", "partners", PARTNERS],
  partner_inactive: ["Partner set inactive", "error", "partners", PARTNERS],
  partner_reactivated: [
    "Partner active again",
    "success",
    "partners",
    PARTNERS,
  ],
  youtube_no_video: ["No new YouTube video", "warning", "partners", PARTNERS],
  youtube_views_drop: ["YouTube views down", "warning", "partners", PARTNERS],
  milestone_qualified: ["Milestone qualified", "success", "program", MONITOR],
  quarter_missed: ["Quarter missed", "warning", "program", MONITOR],
  quarter_missed_twice: ["2 quarters missed", "warning", "program", MONITOR],
  early_graduation_threshold: [
    "3 quarters missed",
    "error",
    "program",
    MONITOR,
  ],
  reserve_short: ["Bonus reserve short", "warning", "program", MONITOR],
  final_window_opened: ["$50K window open", "info", "program", MONITOR],
  final_window_expired: ["$50K window closed", "error", "program", MONITOR],
  growth_period_ended: ["Growth period ended", "error", "program", MONITOR],
  program_graduated: ["Program graduated", "success", "program", MONITOR],
  admob_ctr_spike: ["AdMob click spike", "error", "revenue", REVENUE],
  content_ads_spike: ["Community ad spike", "error", "partners", PARTNERS],
  admob_import_failed: ["AdMob import failed", "error", "revenue", REVENUE],
  campaign_review: [
    "Campaign to review",
    "warning",
    "sponsorship",
    `${SPONSORSHIP}?filter=todo`,
  ],
  sponsorship_rollup_failed: [
    "Sponsorship rollup failed",
    "error",
    "sponsorship",
    SPONSORSHIP,
  ],
  gam_sync_failed: [
    "Ad Manager sync failed",
    "error",
    "sponsorship",
    SPONSORSHIP,
  ],
};
const AREAS = {
  partners: "Partners",
  program: "Founding program",
  revenue: "Revenue",
  sponsorship: "Sponsorship",
  other: "Other",
};
const info = (t) => {
  const [label, tone, area, to] = TYPES[t] ?? [
    t?.replace(/_/g, " ") ?? "Alert",
    "default",
    "other",
    null,
  ];
  return { label, tone, area, to };
};

function Alerts() {
  const [alerts, setAlerts] = useState(null);
  const [view, setView] = useState("open");
  const [area, setArea] = useState("all");
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [ackAll, setAckAll] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setAlerts(await listAlerts({ includeAcknowledged: true }));
    } catch (e) {
      setError(errText(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const open = useMemo(
    () => (alerts ?? []).filter((a) => !a.acknowledged),
    [alerts]
  );
  const base = useMemo(
    () => (view === "open" ? open : alerts ?? []),
    [view, open, alerts]
  );
  const areaCounts = useMemo(() => {
    const c = {};
    for (const a of base)
      c[info(a.type).area] = (c[info(a.type).area] ?? 0) + 1;
    return c;
  }, [base]);
  const shown = base.filter(
    (a) => area === "all" || info(a.type).area === area
  );

  const ack = async (ids) => {
    try {
      await Promise.all(ids.map((id) => acknowledgeAlert(id)));
      setNotice({
        text:
          ids.length > 1
            ? `${ids.length} alerts acknowledged.`
            : "Acknowledged.",
      });
      load();
    } catch (e) {
      setNotice({ text: errText(e), tone: "error" });
    }
  };

  return (
    <React.Fragment>
      <Helmet title="Program Alerts" />
      <PageHeader
        help={"trouble"}
        title="Program Alerts"
        subtitle="Raised by the daily partner activity check, the monthly close, the AdMob import and sponsorship. Acknowledge an alert once it's handled."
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
      <Notice notice={notice} onClose={() => setNotice(null)} />
      {alerts === null ? (
        <Loading />
      ) : (
        <>
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={3}
            justifyContent="space-between"
            alignItems={{ md: "center" }}
            mb={4}
          >
            <Stack
              direction="row"
              spacing={4}
              alignItems="center"
              flexWrap="wrap"
              useFlexGap
            >
              <FilterChips
                value={view}
                onChange={(v) => {
                  setView(v);
                  setArea("all");
                }}
                options={[
                  {
                    value: "open",
                    label: "Needs attention",
                    count: open.length,
                  },
                  { value: "all", label: "All", count: alerts.length },
                ]}
              />
              <Box
                sx={{
                  width: "1px",
                  height: 24,
                  bgcolor: "divider",
                  display: { xs: "none", md: "block" },
                }}
              />
              <FilterChips
                value={area}
                onChange={setArea}
                options={[
                  { value: "all", label: "Every area" },
                  ...Object.keys(AREAS)
                    .filter((k) => areaCounts[k])
                    .map((k) => ({
                      value: k,
                      label: AREAS[k],
                      count: areaCounts[k],
                    })),
                ]}
              />
            </Stack>
            {view === "open" && shown.length > 1 && (
              <Button onClick={() => setAckAll(true)}>
                Acknowledge all shown
              </Button>
            )}
          </Stack>
          <Card variant="outlined" sx={{ overflowX: "auto" }}>
            {shown.length === 0 ? (
              <EmptyState
                title={
                  view === "open" ? "Nothing needs attention" : "No alerts"
                }
                body="New alerts appear here as the daily and monthly jobs run."
              />
            ) : (
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Alert</TableCell>
                    <TableCell>Details</TableCell>
                    <TableCell>When</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {shown.map((a) => {
                    const t = info(a.type);
                    return (
                      <TableRow
                        key={a.id}
                        sx={{ opacity: a.acknowledged ? 0.6 : 1 }}
                      >
                        <TableCell sx={{ whiteSpace: "nowrap" }}>
                          <StatusChip label={t.label} tone={t.tone} />
                        </TableCell>
                        <TableCell>{a.message}</TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>
                          {dateTimeLabel(a.createdAt)}
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                          {t.to && (
                            <Button
                              size="small"
                              component={RouterLink}
                              to={
                                a.partnerId && t.area === "partners"
                                  ? `${PARTNERS}/${a.partnerId}`
                                  : t.to
                              }
                            >
                              Open
                            </Button>
                          )}
                          {a.acknowledged ? (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              ml={2}
                            >
                              Acknowledged
                            </Typography>
                          ) : (
                            <Button size="small" onClick={() => ack([a.id])}>
                              Acknowledge
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Card>
        </>
      )}
      <ConfirmDialog
        open={ackAll}
        title={`Acknowledge ${shown.length} alerts?`}
        body="They move out of Needs attention. You can still see them under All."
        confirmLabel="Acknowledge all"
        reason={false}
        onClose={() => setAckAll(false)}
        onConfirm={async () => {
          setAckAll(false);
          await ack(shown.map((a) => a.id));
        }}
      />
    </React.Fragment>
  );
}

export default Alerts;
