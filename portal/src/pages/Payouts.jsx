// Payouts: set up Stripe (bank and tax details), then see what's been paid.
import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { call, money } from "../firebase";
import { BRAND } from "../theme";
import { usePortal } from "../App";
import {
  errText,
  ErrorNote,
  Icon,
  Loading,
  monthLabel,
  PageTitle,
} from "../ui";

const SETUP = {
  not_started: {
    label: "Not set up",
    color: "default",
    text: "Add your bank and tax details with Stripe so we can pay you. It takes about 5 minutes.",
  },
  pending: {
    label: "Not finished",
    color: "warning",
    text: "You started setting up payouts but didn't finish. Pick up where you left off.",
  },
  restricted: {
    label: "Stripe needs more information",
    color: "warning",
    text: "Stripe needs a few more details before it can send you money.",
  },
  enabled: {
    label: "Ready",
    color: "success",
    text: "You're set up. Payouts go to the bank account you gave Stripe.",
  },
};

export default function Payouts() {
  // Founding Program details are shown only to Founding Partners.
  const founder = usePortal().me.badge === "founding";
  const [params] = useSearchParams();
  const [status, setStatus] = useState(null);
  const [payouts, setPayouts] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const load = () => {
    setError(null);
    call("getConnectStatus")
      .then(setStatus)
      .catch((e) => setError(errText(e)));
    call("listMyPayouts")
      .then((r) => setPayouts(r.payouts ?? []))
      .catch(() => setPayouts([]));
  };
  useEffect(load, []);

  const go = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      const { url } = await call(fn);
      window.location.href = url;
    } catch (e) {
      setError(errText(e));
      setBusy(false);
    }
  };

  const s = SETUP[status?.status] ?? null;
  return (
    <>
      <PageTitle
        title="Payouts"
        subtitle="How you get paid, and everything you've been paid so far."
      />

      {params.get("done") && (
        <Alert severity="info" sx={{ mb: 3 }}>
          Thanks. Stripe can take a few minutes to confirm your details; refresh
          this page shortly.
        </Alert>
      )}
      <ErrorNote error={error} onRetry={load} />

      <Card sx={{ mb: 4 }}>
        <CardContent sx={{ p: 3 }}>
          {!status ? (
            <Loading label="Checking your payout setup…" />
          ) : (
            <Stack spacing={2}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Typography variant="h6" component="h2">
                  Payout setup
                </Typography>
                {s && (
                  <Chip
                    size="small"
                    label={s.label}
                    color={s.color}
                    variant={s.color === "default" ? "outlined" : "filled"}
                  />
                )}
              </Stack>
              <Typography>{s?.text}</Typography>
              {status.currentlyDue?.length > 0 && (
                <Alert severity="warning">
                  Stripe still needs:{" "}
                  {status.currentlyDue.join(", ").replace(/_/g, " ")}
                </Alert>
              )}
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                {status.status !== "enabled" && (
                  <Button
                    variant="contained"
                    size="large"
                    disabled={busy}
                    onClick={() => go("createConnectOnboardingLink")}
                  >
                    {status.status === "not_started"
                      ? "Set up payouts with Stripe"
                      : "Continue with Stripe"}
                  </Button>
                )}
                {status.status !== "not_started" && (
                  <Button
                    variant="outlined"
                    size="large"
                    disabled={busy}
                    onClick={() => go("createConnectDashboardLink")}
                    endIcon={<Icon name="open" size={16} />}
                  >
                    Open my Stripe account
                  </Button>
                )}
              </Stack>
              <Typography variant="body2" color="text.secondary">
                Stripe is the payment company we use. It collects your tax form
                (W-9 in the US, W-8BEN elsewhere) and bank details securely;
                CruisaPalooza never sees them.
              </Typography>
            </Stack>
          )}
        </CardContent>
      </Card>

      <Typography variant="h6" component="h2" mb={2}>
        How payouts work
      </Typography>
      <Box
        display="grid"
        gridTemplateColumns={{ xs: "1fr", md: "repeat(3, 1fr)" }}
        gap={2}
        mb={5}
      >
        {[
          [
            "You earn",
            founder
              ? "A share of sponsorships CruisaPalooza sells in your community, plus your Founding Program revenue share and any milestone bonuses."
              : "A share of sponsorships CruisaPalooza sells in your community.",
          ],
          [
            "We add it up monthly",
            "After each month ends and we've been paid for it, we close the month and work out what you earned. Ad networks pay about 3 weeks after the month ends.",
          ],
          [
            "You get paid",
            "We send it to your bank through Stripe. It shows up below, and Stripe emails you a receipt.",
          ],
        ].map(([t, b], i) => (
          <Card key={t} sx={{ bgcolor: i === 1 ? BRAND.oceanLight : "#fff" }}>
            <CardContent>
              <Typography variant="overline" color="text.secondary">
                Step {i + 1}
              </Typography>
              <Typography fontWeight={600}>{t}</Typography>
              <Typography variant="body2" color="text.secondary" mt={0.5}>
                {b}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Box>
      <Typography variant="body2" color="text.secondary" mt={-3} mb={5}>
        Selling in-feed ads or a Community Sponsor month to your own sponsors is
        different: you bill your sponsor directly, so that money never goes
        through us.
      </Typography>

      <Typography variant="h6" component="h2" mb={2}>
        Payment history
      </Typography>
      {!payouts ? (
        <Loading />
      ) : payouts.length === 0 ? (
        <Card>
          <CardContent>
            <Typography color="text.secondary">
              No payouts yet. They appear here after each month is closed.
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Month</TableCell>
                <TableCell>For</TableCell>
                <TableCell align="right">Amount</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {payouts.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{monthLabel(p.month)}</TableCell>
                  <TableCell>
                    {p.kind === "sponsorship_credit"
                      ? "Sponsorship earnings"
                      : p.kind === "content_ads"
                      ? "Community ad earnings"
                      : "Founding Program"}
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600 }}>
                    {money(p.amountCents)}
                  </TableCell>
                  <TableCell>
                    {p.status === "paid" ? (
                      <Chip
                        size="small"
                        color="success"
                        label={
                          p.method === "stripe_connect"
                            ? "Paid via Stripe"
                            : "Paid"
                        }
                      />
                    ) : (
                      <Chip
                        size="small"
                        variant="outlined"
                        label="On its way"
                      />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  );
}
