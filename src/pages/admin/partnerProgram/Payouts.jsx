// Payouts & Statements: what's owed, how to send it, and the paper trail.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useSearchParams } from "react-router-dom";
import {
  Alert,
  Button,
  Card,
  Grid,
  InputAdornment,
  MenuItem,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { FileText, Plus, RefreshCw, Send } from "lucide-react";

import {
  addAdjustment,
  getProgramSetup,
  getStatementUrl,
  listAdjustments,
  listPartners,
  listPayouts,
  listStatements,
  markPayoutPaid,
  money,
  sendPayout,
  sendPendingPayouts,
} from "@/services/partnerProgramAdmin";
import {
  ConfirmDialog,
  EmptyState,
  FilterChips,
  Loading,
  MonthField,
  Notice,
  PageHeader,
  StatCard,
  StatusChip,
  dateTimeLabel,
  errText,
  monthLabel,
} from "./ui";

const TABS = ["payouts", "statements", "adjustments"];

function Payouts() {
  const [params, setParams] = useSearchParams();
  const tab = Math.max(0, TABS.indexOf(params.get("tab") ?? "payouts"));
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [filter, setFilter] = useState("pending");
  const [paying, setPaying] = useState(null);
  const [sending, setSending] = useState(null); // a payout, or "all"
  const [externalRef, setExternalRef] = useState("");
  const [adj, setAdj] = useState(null);
  const [balance, setBalance] = useState(null); // Stripe balance, for the Send by Stripe hint

  const load = useCallback(async () => {
    setError(null);
    try {
      const [payouts, statements, adjustments, ps] = await Promise.all([
        listPayouts(),
        listStatements(),
        listAdjustments(),
        listPartners(),
      ]);
      const partners = ps.partners ?? [];
      setData({
        payouts,
        statements,
        adjustments: adjustments.sort(
          (x, y) =>
            (y.createdAt?.getTime() ?? 0) - (x.createdAt?.getTime() ?? 0)
        ),
        partners,
        names: Object.fromEntries(
          partners.map((x) => [
            x.id,
            x.displayName ?? (x.cpid ? `~${x.cpid}` : x.id),
          ])
        ),
        stripe: Object.fromEntries(
          partners.map((p) => [p.id, p.payout?.connectStatus === "enabled"])
        ),
      });
    } catch (e) {
      setError(errText(e));
    }
  }, []);
  useEffect(() => {
    load();
    getProgramSetup()
      .then((r) =>
        setBalance(r.stripe?.balance?.ok ? r.stripe.balance.value : null)
      )
      .catch(() => setBalance(null));
  }, [load]);

  const stats = useMemo(() => {
    if (!data) return null;
    const pending = data.payouts.filter((p) => p.status === "pending");
    return {
      pendingTotal: pending.reduce((s, p) => s + p.amountCents, 0),
      pendingCount: pending.length,
      stripeReady: pending.filter((p) => data.stripe[p.partnerId]),
      paidTotal: data.payouts
        .filter((p) => p.status === "paid")
        .reduce((s, p) => s + p.amountCents, 0),
    };
  }, [data]);

  const shownPayouts = useMemo(
    () =>
      (data?.payouts ?? []).filter(
        (p) => filter === "all" || p.status === filter
      ),
    [data, filter]
  );
  const name = (id) => (id ? data?.names[id] ?? id : "Program");

  const openStatement = async (id) => {
    try {
      const { url } = await getStatementUrl(id);
      window.open(url, "_blank", "noopener");
    } catch (e) {
      setNotice({ text: errText(e), tone: "error" });
    }
  };

  return (
    <React.Fragment>
      <Helmet title="Payouts & Statements" />
      <PageHeader
        help={{ doc: "payments", section: "payouts" }}
        title="Payouts & Statements"
        subtitle="Closing a month creates each founder's statement and payout: their share plus any bonus paid from the reserve, and sponsorship credits. Send payouts through Stripe, or by bank transfer and mark them paid."
        actions={
          <>
            <Button startIcon={<RefreshCw size={16} />} onClick={load}>
              Refresh
            </Button>
            <Button
              variant="outlined"
              startIcon={<Plus size={16} />}
              onClick={() =>
                setAdj({ partnerId: "", month: "", amount: "", reason: "" })
              }
            >
              Add adjustment
            </Button>
            <Button
              variant="contained"
              startIcon={<Send size={16} />}
              disabled={!stats?.stripeReady.length}
              onClick={() => setSending("all")}
            >
              Send {stats?.stripeReady.length ? stats.stripeReady.length : ""}{" "}
              by Stripe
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
      {!data ? (
        <Loading />
      ) : (
        <>
          <Grid container spacing={4} mb={6}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <StatCard
                label="Waiting to be paid"
                value={money(stats.pendingTotal)}
                sub={`${stats.pendingCount} payout${
                  stats.pendingCount === 1 ? "" : "s"
                }`}
                tone={stats.pendingCount ? "warning" : undefined}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <StatCard
                label="Ready to send by Stripe"
                value={stats.stripeReady.length}
                sub="The founder finished Stripe setup"
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <StatCard label="Paid so far" value={money(stats.paidTotal)} />
            </Grid>
          </Grid>

          {stats.stripeReady.length > 0 &&
            (() => {
              const need = stats.stripeReady.reduce(
                (sum, p) => sum + p.amountCents,
                0
              );
              const short = balance && balance.availableCents < need;
              return (
                <Alert severity={short ? "warning" : "info"} sx={{ mb: 6 }}>
                  <b>Send by Stripe</b> pays from your Stripe balance, not your
                  bank. The {stats.stripeReady.length} ready payout
                  {stats.stripeReady.length > 1 ? "s need" : " needs"}{" "}
                  {money(need)}
                  {balance
                    ? `; ${money(balance.availableCents)} is available now`
                    : ""}
                  .{" "}
                  {short
                    ? "Add funds first (Stripe → Balances → Add funds; it can take a few business days), or pay by bank and Mark paid."
                    : "If it's short, add funds in Stripe → Balances first, or pay by bank and Mark paid."}
                </Alert>
              );
            })()}
          <Tabs
            value={tab}
            onChange={(_, v) => setParams(v ? { tab: TABS[v] } : {})}
            sx={{ mb: 6, borderBottom: 1, borderColor: "divider" }}
          >
            <Tab label="Payouts" />
            <Tab label={`Statements (${data.statements.length})`} />
            <Tab label={`Adjustments (${data.adjustments.length})`} />
          </Tabs>

          {tab === 0 && (
            <>
              <FilterChips
                value={filter}
                onChange={setFilter}
                options={[
                  {
                    value: "pending",
                    label: "Waiting",
                    count: stats.pendingCount,
                  },
                  {
                    value: "paid",
                    label: "Paid",
                    count: data.payouts.length - stats.pendingCount,
                  },
                  { value: "all", label: "All", count: data.payouts.length },
                ]}
              />
              <Card variant="outlined" sx={{ mt: 4, overflowX: "auto" }}>
                {shownPayouts.length === 0 ? (
                  <EmptyState
                    title={
                      filter === "pending"
                        ? "Nothing waiting to be paid"
                        : "No payouts"
                    }
                    body="Payouts are created when you close a month on Revenue & Close."
                  />
                ) : (
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell>Month</TableCell>
                        <TableCell>Partner</TableCell>
                        <TableCell align="right">Share</TableCell>
                        <TableCell align="right">Bonus</TableCell>
                        <TableCell align="right">Total</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {shownPayouts.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell>
                            {monthLabel(p.month)}
                            {p.kind === "sponsorship_credit"
                              ? " · sponsorship"
                              : p.kind === "content_ads"
                              ? " · community ads"
                              : ""}
                          </TableCell>
                          <TableCell>{name(p.partnerId)}</TableCell>
                          <TableCell align="right">
                            {money(
                              p.sponsorshipCreditCents ??
                                p.contentAdCents ??
                                p.shareCents
                            )}
                          </TableCell>
                          <TableCell align="right">
                            {money(p.bonusCents)}
                          </TableCell>
                          <TableCell align="right">
                            <b>{money(p.amountCents)}</b>
                          </TableCell>
                          <TableCell>
                            {p.status === "paid" ? (
                              <StatusChip label="Paid" tone="success" />
                            ) : (
                              <StatusChip
                                label={
                                  data.stripe[p.partnerId]
                                    ? "Waiting · Stripe ready"
                                    : "Waiting · pay by bank"
                                }
                                tone="warning"
                              />
                            )}
                            {p.status === "paid" && p.externalRef && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                display="block"
                              >
                                {p.externalRef}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell align="right">
                            {p.status === "pending" && (
                              <Stack
                                direction="row"
                                spacing={1}
                                justifyContent="flex-end"
                                sx={{ whiteSpace: "nowrap" }}
                              >
                                {data.stripe[p.partnerId] && (
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    onClick={() => setSending(p)}
                                  >
                                    Send by Stripe
                                  </Button>
                                )}
                                <Button
                                  size="small"
                                  onClick={() => {
                                    setExternalRef("");
                                    setPaying(p);
                                  }}
                                >
                                  Mark paid
                                </Button>
                              </Stack>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </>
          )}

          {tab === 1 && (
            <Card variant="outlined" sx={{ overflowX: "auto" }}>
              {data.statements.length === 0 ? (
                <EmptyState
                  title="No statements yet"
                  body="Each founder gets a statement for every closed month."
                />
              ) : (
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Month</TableCell>
                      <TableCell>Founder</TableCell>
                      <TableCell align="right">Payable</TableCell>
                      <TableCell align="right">Bonus still owed</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {data.statements.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell>{monthLabel(s.month)}</TableCell>
                        <TableCell>{name(s.partnerId)}</TableCell>
                        <TableCell align="right">
                          {money(s.totalPayableCents)}
                        </TableCell>
                        <TableCell align="right">
                          {money(s.bonusOutstandingCents)}
                        </TableCell>
                        <TableCell align="right">
                          <Button
                            size="small"
                            startIcon={<FileText size={14} />}
                            onClick={() => openStatement(s.id)}
                          >
                            Open PDF
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          )}

          {tab === 2 && (
            <Card variant="outlined" sx={{ overflowX: "auto" }}>
              {data.adjustments.length === 0 ? (
                <EmptyState
                  title="No adjustments"
                  body="Closed months never change. An adjustment records a later correction, such as an AdMob deduction."
                />
              ) : (
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Added</TableCell>
                      <TableCell>For</TableCell>
                      <TableCell>Month</TableCell>
                      <TableCell align="right">Amount</TableCell>
                      <TableCell>Reason</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {data.adjustments.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell>{dateTimeLabel(a.createdAt)}</TableCell>
                        <TableCell>{name(a.partnerId)}</TableCell>
                        <TableCell>
                          {a.month ? monthLabel(a.month) : "—"}
                        </TableCell>
                        <TableCell align="right">
                          <Typography
                            variant="body2"
                            color={
                              a.amountCents < 0 ? "error.main" : "text.primary"
                            }
                          >
                            {money(a.amountCents)}
                          </Typography>
                        </TableCell>
                        <TableCell>{a.reason}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          )}
        </>
      )}

      <ConfirmDialog
        open={!!sending}
        title={
          sending === "all"
            ? `Send ${stats?.stripeReady.length} payouts by Stripe?`
            : `Send ${money(sending?.amountCents)} to ${name(
                sending?.partnerId
              )} by Stripe?`
        }
        body={
          sending === "all"
            ? `Sends ${money(
                stats?.stripeReady.reduce((s, p) => s + p.amountCents, 0)
              )} to founders who finished Stripe setup. The others stay waiting; pay them by bank and mark them paid.`
            : `For ${monthLabel(
                sending?.month
              )}. Stripe transfers it to their connected account; it's marked paid automatically.`
        }
        confirmLabel="Send"
        reason={false}
        onClose={() => setSending(null)}
        onConfirm={async () => {
          if (sending === "all") {
            const r = await sendPendingPayouts();
            setNotice({
              text: `Sent ${r.sent.length} by Stripe.${
                r.skipped.length
                  ? ` ${r.skipped.length} not sent: pay those by bank and mark them paid.`
                  : ""
              }`,
            });
          } else {
            const r = await sendPayout(sending.id);
            setNotice({ text: `Sent by Stripe (${r.transferId}).` });
          }
          setSending(null);
          load();
        }}
      />

      <ConfirmDialog
        open={!!paying}
        title={`Mark ${money(paying?.amountCents)} to ${name(
          paying?.partnerId
        )} as paid?`}
        body={`For ${monthLabel(
          paying?.month
        )}. Use this after sending it by bank transfer.`}
        confirmLabel="Mark paid"
        reason={false}
        canConfirm={externalRef.trim().length > 0}
        onClose={() => setPaying(null)}
        onConfirm={async () => {
          await markPayoutPaid({
            payoutId: paying.id,
            externalRef: externalRef.trim(),
          });
          setPaying(null);
          setNotice({ text: "Marked paid." });
          load();
        }}
      >
        <TextField
          label="Transfer reference"
          value={externalRef}
          onChange={(e) => setExternalRef(e.target.value)}
          autoFocus
          helperText="The confirmation number from your bank, so it can be matched later."
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={!!adj}
        title="Add an adjustment"
        body="Closed months never change. Record a later correction here, such as an AdMob invalid-traffic deduction that arrived after the close. A negative amount reduces what's owed."
        confirmLabel="Add adjustment"
        reasonLabel="What it's for"
        canConfirm={
          !!adj &&
          Number(adj.amount) !== 0 &&
          Number.isFinite(Number(adj.amount))
        }
        onClose={() => setAdj(null)}
        onConfirm={async (reason) => {
          await addAdjustment({
            partnerId: adj.partnerId || null,
            month: adj.month || null,
            amountCents: Math.round(Number(adj.amount) * 100),
            reason,
          });
          setAdj(null);
          setNotice({ text: "Adjustment added." });
          load();
        }}
      >
        <TextField
          select
          label="For"
          value={adj?.partnerId ?? ""}
          onChange={(e) => setAdj((a) => ({ ...a, partnerId: e.target.value }))}
          helperText="A founder, or the program as a whole."
        >
          <MenuItem value="">The program (no founder)</MenuItem>
          {(data?.partners ?? [])
            .filter((p) => p.founding)
            .map((p) => (
              <MenuItem key={p.id} value={p.id}>
                {name(p.id)}
              </MenuItem>
            ))}
        </TextField>
        <MonthField
          label="Month it relates to (optional)"
          value={adj?.month ?? ""}
          onChange={(v) => setAdj((a) => ({ ...a, month: v }))}
        />
        <TextField
          label="Amount"
          value={adj?.amount ?? ""}
          onChange={(e) =>
            setAdj((a) => ({
              ...a,
              amount: e.target.value.replace(/[^\d.-]/g, ""),
            }))
          }
          InputProps={{
            startAdornment: <InputAdornment position="start">$</InputAdornment>,
          }}
          helperText="Use a minus sign to reduce what's owed, for example -12.50."
        />
      </ConfirmDialog>
    </React.Fragment>
  );
}

export default Payouts;
