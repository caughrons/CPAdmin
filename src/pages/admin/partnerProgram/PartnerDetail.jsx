// One partner: status and seat with the actions that apply, activity against
// the program's minimums, profile, payouts, referral links and audit trail.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useNavigate, useParams } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  Grid,
  Link,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { Pencil } from "lucide-react";

import {
  createReferralLink,
  listPartnerCommunities,
  listPartners,
  listReferralLinks,
  partnerAudit,
} from "@/services/partnerProgramAdmin";
import {
  CopyButton,
  EmptyState,
  Facts,
  Loading,
  MoreMenu,
  Notice,
  PageHeader,
  Section,
  StatusChip,
  dateLabel,
  dateTimeLabel,
  errText,
} from "./ui";
import { useHelpPanelOpen } from "./help";
import {
  ACTIONS,
  EraseDialog,
  PartnerFormDialog,
  STATUS,
  SeatDialog,
  StatusActionDialog,
  partnerName,
  statusActions,
  typeLabel,
  inviteSentText,
} from "./partnerShared";

const AUDIT_LABELS = {
  partner_invite: "Invited",
  partner_update: "Details changed",
  founder_seat: "Seated as founder",
  founder_replace_seat: "Seated as replacement founder",
  partner_set_inactive: "Set inactive",
  partner_reactivate: "Reactivated",
  partner_remove_partner: "Removed from the program",
  partner_remove_founder: "Removed from founding seat",
  partner_start_founder_wind_down: "Founder wind-down started",
  partner_graduate_founder: "Founder graduated",
  partner_erase: "Erased",
};

function ReferralLinks({ partner, links, onCreated }) {
  const [code, setCode] = useState(partner.cpid ?? "");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      await createReferralLink({ partnerUid: partner.id, code: code.trim() });
      onCreated();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section
      title="Referral links"
      description="Sign-ups through these links are credited to the partner."
    >
      {links.length > 0 && (
        <Table size="small" sx={{ mb: 4 }}>
          <TableHead>
            <TableRow>
              <TableCell>Link</TableCell>
              <TableCell align="right">Visits</TableCell>
              <TableCell align="right">Sign-ups</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {links.map((l) => (
              <TableRow key={l.code}>
                <TableCell>
                  <Box display="flex" alignItems="center" gap={1}>
                    {l.url}
                    <CopyButton value={l.url} label="link" />
                  </Box>
                </TableCell>
                <TableCell align="right">
                  {Number(l.visits ?? 0).toLocaleString()}
                </TableCell>
                <TableCell align="right">
                  {Number(l.signups ?? 0).toLocaleString()}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
        alignItems="flex-start"
      >
        <TextField
          size="small"
          label="New link code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          helperText="Letters, numbers and dashes. Usually their CP ID."
          sx={{ minWidth: 260 }}
        />
        <Button
          variant="outlined"
          onClick={create}
          disabled={busy || code.trim().length < 3}
        >
          Create link
        </Button>
      </Stack>
      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error}
        </Alert>
      )}
    </Section>
  );
}

function PartnerDetail() {
  const helpOpen = useHelpPanelOpen();
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [audit, setAudit] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [editing, setEditing] = useState(false);
  const [action, setAction] = useState(null);
  const [seating, setSeating] = useState(false);
  const [erasing, setErasing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [res, l, g] = await Promise.all([
        listPartners(),
        listReferralLinks(),
        listPartnerCommunities(),
      ]);
      setData({ ...res, links: l.links ?? [], communities: g });
      partnerAudit(id)
        .then(setAudit)
        .catch(() => setAudit([]));
    } catch (e) {
      setError(errText(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const partners = useMemo(() => data?.partners ?? [], [data]);
  const p = partners.find((x) => x.id === id);
  const cfg = data?.config ?? {};
  const started = !!cfg.programStartMonth;
  const seats = useMemo(() => {
    const out = [];
    for (let i = 1; i <= (cfg.maxFoundingPartners ?? 5); i++) {
      out.push({
        seat: i,
        holder:
          partners.find(
            (x) =>
              x.founding?.seat === i &&
              x.founding.status !== "removed" &&
              x.status !== "removed"
          ) ?? null,
        replaceable: partners.some(
          (x) =>
            x.founding?.seat === i &&
            (x.founding.status === "removed" || x.status === "removed")
        ),
      });
    }
    return out;
  }, [partners, cfg.maxFoundingPartners]);

  const back = { to: "/partner-program/partners", label: "Partners" };
  if (error)
    return (
      <>
        <PageHeader title="Partner" back={back} help="partner-ready" />
        <Alert severity="error">{error}</Alert>
      </>
    );
  if (!data)
    return (
      <>
        <PageHeader title="Partner" back={back} help="partner-ready" />
        <Loading />
      </>
    );
  if (!p)
    return (
      <>
        <PageHeader title="Partner" back={back} help="partner-ready" />
        <Card variant="outlined">
          <EmptyState
            title="Not in the program"
            body="They may have been erased."
          />
        </Card>
      </>
    );

  const st = STATUS[p.status] ?? { label: p.status, tone: "default" };
  const a = p.activity ?? {};
  const yt = a.youtube && !a.youtube.error ? a.youtube : null;
  const min = cfg.activePartner?.minBroadcastPostsPerWeek ?? 3;
  const community = data.communities.find((g) => g.id === p.communityId)?.name;
  const myLinks = data.links.filter((l) => l.partnerId === p.id);
  const done = (text) => {
    setNotice({ text });
    load();
  };

  return (
    <React.Fragment>
      <Helmet title={partnerName(p)} />
      <PageHeader
        help={"partner-ready"}
        title={partnerName(p)}
        chips={
          <>
            <StatusChip label={st.label} tone={st.tone} size="medium" />
            {p.founding && (
              <StatusChip
                label={`Founding · seat ${p.founding.seat}`}
                tone="primary"
                size="medium"
              />
            )}
          </>
        }
        subtitle={[
          p.cpid ? `~${p.cpid}` : null,
          typeLabel(p),
          community ? `community: ${community}` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        back={back}
        actions={
          <>
            <Button
              variant="outlined"
              startIcon={<Pencil size={16} />}
              onClick={() => setEditing(true)}
            >
              Edit details
            </Button>
            <MoreMenu
              label="Partner actions"
              items={[
                !p.founding &&
                  p.status !== "removed" && {
                    label: "Seat as Founding Partner",
                    onClick: () => setSeating(true),
                  },
                ...statusActions(p).map((x) => ({
                  label: ACTIONS[x].label,
                  danger: ACTIONS[x].danger,
                  onClick: () => setAction(x),
                })),
                {
                  label: "Erase (test accounts)",
                  danger: true,
                  separated: true,
                  onClick: () => setErasing(true),
                },
              ]}
            />
          </>
        }
      />
      <Notice notice={notice} onClose={() => setNotice(null)} />
      {p.status === "invited" && (
        <Alert severity="info" sx={{ mb: 6 }}>
          {inviteSentText(p)}. Waiting for them to accept the partner agreement
          in the app
          {cfg.agreement?.version
            ? ""
            : ", and no agreement is published yet (Program Settings)"}
          .
        </Alert>
      )}
      {p.founding?.windDown && (
        <Alert severity="warning" sx={{ mb: 6 }}>
          Founder wind-down started{" "}
          {dateLabel(
            p.founding.windDown.startedAt?.toDate?.() ??
              p.founding.windDown.startedAt
          )}
          : {p.founding.windDown.reason}
        </Alert>
      )}

      <Grid container spacing={6} alignItems="flex-start">
        <Grid size={{ xs: 12, lg: helpOpen ? 12 : 8 }}>
          <Section
            title="Activity"
            description={`Active partners average at least ${min} posts a week sent to everyone, over 4 weeks.`}
          >
            <Grid container spacing={4} mb={yt ? 6 : 0}>
              <Grid size={{ xs: 6, md: 3 }}>
                <Typography variant="body2" color="text.secondary">
                  Posts a week
                </Typography>
                <Typography
                  variant="h4"
                  color={
                    a.averagePerWeek != null && a.averagePerWeek < min
                      ? "warning.main"
                      : "text.primary"
                  }
                >
                  {a.averagePerWeek ?? "—"}
                </Typography>
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <Typography variant="body2" color="text.secondary">
                  Last post to everyone
                </Typography>
                <Typography variant="h4">
                  {a.daysSinceLastBroadcast != null
                    ? `${a.daysSinceLastBroadcast}d ago`
                    : "Never"}
                </Typography>
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <Typography variant="body2" color="text.secondary">
                  Days below minimum
                </Typography>
                <Typography
                  variant="h4"
                  color={a.daysBelowMin ? "warning.main" : "text.primary"}
                >
                  {a.daysBelowMin ?? 0}
                </Typography>
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <Typography variant="body2" color="text.secondary">
                  Set inactive in
                </Typography>
                <Typography
                  variant="h4"
                  color={a.daysBelowMin ? "warning.main" : "text.primary"}
                >
                  {p.status !== "active"
                    ? "—"
                    : a.daysBelowMin
                    ? `${Math.max(
                        0,
                        (cfg.activePartner?.inactiveAfterDaysBelowMin ?? 30) -
                          a.daysBelowMin
                      )} days`
                    : "Not at risk"}
                </Typography>
              </Grid>
            </Grid>
            {yt && (
              <>
                <Typography variant="subtitle2" mb={2}>
                  YouTube
                </Typography>
                <Facts
                  dense
                  rows={[
                    ["Channel", yt.title],
                    [
                      "Last video",
                      `${dateLabel(yt.lastVideoAt)}${
                        yt.lastVideoTitle ? ` · "${yt.lastVideoTitle}"` : ""
                      }`,
                    ],
                    [
                      "Views this week",
                      `${yt.last7d?.toLocaleString() ?? "—"}${
                        yt.changePct != null
                          ? ` (${yt.changePct > 0 ? "+" : ""}${
                              yt.changePct
                            }% vs last week)`
                          : ""
                      }`,
                    ],
                    [
                      "Subscribers",
                      yt.subscriberCount?.toLocaleString() ?? "Hidden",
                    ],
                  ]}
                />
              </>
            )}
            {a.youtube?.error && (
              <Alert severity="warning" sx={{ mt: 4 }}>
                YouTube check failed: {a.youtube.error}
              </Alert>
            )}
          </Section>

          <ReferralLinks
            partner={p}
            links={myLinks}
            onCreated={() => done("Referral link created.")}
          />

          <Section title="Audit trail">
            {audit === null ? (
              <Loading />
            ) : audit.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No entries.
              </Typography>
            ) : (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>When</TableCell>
                    <TableCell>What</TableCell>
                    <TableCell>Reason</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {audit.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>
                        {dateTimeLabel(e.timestamp)}
                      </TableCell>
                      <TableCell>
                        {AUDIT_LABELS[e.action] ?? e.action}
                      </TableCell>
                      <TableCell>{e.reason ?? ""}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>
        </Grid>

        <Grid size={{ xs: 12, lg: helpOpen ? 12 : 4 }}>
          <Section title="Program">
            <Facts
              stacked
              rows={[
                ["Status", `${st.label}${st.hint ? ` · ${st.hint}` : ""}`],
                ["Type", typeLabel(p)],
                [
                  "Agreement",
                  p.agreement
                    ? `Version ${
                        p.agreement.termsVersion
                      }, accepted ${dateLabel(p.agreement.acceptedAt)}`
                    : p.status === "invited"
                    ? `Not accepted yet · ${inviteSentText(p)}`
                    : "Not accepted yet",
                ],
              ]}
            />
          </Section>
          <Section
            title="Profile"
            action={
              <Button size="small" onClick={() => setEditing(true)}>
                Edit
              </Button>
            }
          >
            <Facts
              stacked
              rows={[
                ["CP ID", p.cpid ? `~${p.cpid}` : "—"],
                [
                  "Partner community",
                  community ??
                    p.communityId ??
                    'Not created yet. It links automatically when they create a community in the app with "Designate as provider community" checked.',
                ],
                [
                  "YouTube",
                  p.youtubeChannelUrl ? (
                    <Link
                      href={p.youtubeChannelUrl}
                      target="_blank"
                      rel="noopener"
                    >
                      {p.youtubeChannelUrl}
                    </Link>
                  ) : (
                    "Not set"
                  ),
                ],
                [
                  "Facebook",
                  p.facebookPageUrl ? (
                    <Link
                      href={p.facebookPageUrl}
                      target="_blank"
                      rel="noopener"
                    >
                      {p.facebookPageUrl}
                    </Link>
                  ) : (
                    "Not set"
                  ),
                ],
                p.notes && ["Notes", p.notes],
                ["Account ID", p.id, p.id],
              ]}
            />
          </Section>
          <Section title="Payouts">
            <Facts
              stacked
              rows={[
                [
                  "Method",
                  p.payout?.connectStatus === "enabled"
                    ? "Stripe"
                    : p.payout?.connectStatus
                    ? "Stripe (setup not finished)"
                    : "Manual bank transfer",
                ],
                [
                  "Tax form",
                  {
                    verified: "Verified",
                    submitted: "Submitted, waiting for Stripe",
                    not_started: "Not started",
                  }[p.payout?.taxFormStatus] ??
                    p.payout?.taxFormStatus ??
                    "Not started",
                ],
              ]}
            />
          </Section>
        </Grid>
      </Grid>

      <PartnerFormDialog
        open={editing}
        partner={p}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          done("Details saved.");
        }}
      />
      <StatusActionDialog
        partner={p}
        action={action}
        onClose={() => setAction(null)}
        onDone={() => {
          setAction(null);
          done("Done. It's in the audit trail below.");
        }}
      />
      <SeatDialog
        open={seating}
        partner={p}
        seats={seats}
        candidates={[]}
        started={started}
        onClose={() => setSeating(false)}
        onDone={() => {
          setSeating(false);
          done("Founder seated.");
        }}
      />
      <EraseDialog
        partner={erasing ? p : null}
        onClose={() => setErasing(false)}
        onErased={() =>
          navigate("/partner-program/partners", { replace: true })
        }
      />
    </React.Fragment>
  );
}

export default PartnerDetail;
