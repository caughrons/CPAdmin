// Partners: founding seats at a glance, every partner with filters, and
// referral links. A partner opens on their own page (PartnerDetail).

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import {
  Link as RouterLink,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  InputAdornment,
  Link,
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
import { Plus, RefreshCw, Search } from "lucide-react";

import {
  listPartners,
  listReferralLinks,
  runYoutubeActivity,
} from "@/services/partnerProgramAdmin";
import {
  CopyButton,
  EmptyState,
  FilterChips,
  Loading,
  MoreMenu,
  Notice,
  PageHeader,
  Section,
  StatusChip,
  dateLabel,
  errText,
  monthLabel,
} from "./ui";
import {
  ACTIONS,
  EraseDialog,
  FOUNDING,
  PartnerFormDialog,
  STATUS,
  SeatDialog,
  StatusActionDialog,
  partnerName,
  statusActions,
  inviteSentText,
} from "./partnerShared";

const FILTERS = [
  { value: "all", label: "All", test: (p) => p.status !== "removed" },
  {
    value: "founding",
    label: "Founding",
    test: (p) =>
      p.founding && p.founding.status !== "removed" && p.status !== "removed",
  },
  {
    value: "content",
    label: "Content",
    test: (p) =>
      (!p.founding || p.founding.status === "removed") &&
      p.status !== "removed",
  },
  {
    value: "attention",
    label: "Needs attention",
    test: (p, min) =>
      p.status === "inactive" ||
      (p.status === "active" && (p.activity?.averagePerWeek ?? 0) < min),
  },
  {
    value: "invited",
    label: "Invite pending",
    test: (p) => p.status === "invited",
  },
  { value: "removed", label: "Removed", test: (p) => p.status === "removed" },
];

function SeatTile({ s, started, onFill }) {
  const open = !s.holder;
  const canFill = open && (!started || s.replaceable);
  return (
    <Card
      variant="outlined"
      sx={{
        height: "100%",
        borderStyle: open ? "dashed" : "solid",
        bgcolor: open ? "transparent" : "background.paper",
      }}
    >
      <CardContent sx={{ p: 4, "&:last-child": { pb: 4 } }}>
        <Typography variant="caption" color="text.secondary">
          Seat {s.seat}
        </Typography>
        {open ? (
          <>
            <Typography
              variant="subtitle1"
              color="text.secondary"
              fontWeight={600}
            >
              Open
            </Typography>
            {canFill ? (
              <Button size="small" sx={{ mt: 1, ml: -2 }} onClick={onFill}>
                Fill seat
              </Button>
            ) : (
              <Typography
                variant="caption"
                color="text.secondary"
                display="block"
                mt={1}
              >
                Only a removed founder's seat can be refilled
              </Typography>
            )}
          </>
        ) : (
          <>
            <Link
              component={RouterLink}
              to={`/partner-program/partners/${s.holder.id}`}
              underline="hover"
              color="text.primary"
            >
              <Typography variant="subtitle1" fontWeight={600} noWrap>
                {partnerName(s.holder)}
              </Typography>
            </Link>
            <Typography variant="caption" color="text.secondary">
              {FOUNDING[s.holder.founding.status]
                ?.replace("Founding Partner", "")
                .replace(/[()]/g, "")
                .trim() || "Active"}
            </Typography>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Partners() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "links" ? 1 : 0;
  const [data, setData] = useState(null);
  const [links, setLinks] = useState([]);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [query, setQuery] = useState("");
  const [inviting, setInviting] = useState(null); // {} new, or { uid, cpid } for a legacy account
  const [seatFor, setSeatFor] = useState(null); // { partner } or { seat }
  const [action, setAction] = useState(null); // { partner, action }
  const [eraseFor, setEraseFor] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [res, l] = await Promise.all([listPartners(), listReferralLinks()]);
      setData(res);
      setLinks(l.links ?? []);
    } catch (e) {
      setError(errText(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const partners = useMemo(
    () =>
      [...(data?.partners ?? [])].sort((a, b) =>
        partnerName(a).localeCompare(partnerName(b))
      ),
    [data]
  );
  const cfg = data?.config ?? {};
  const minPerWeek = cfg.activePartner?.minBroadcastPostsPerWeek ?? 3;
  const started = !!cfg.programStartMonth;
  const seats = useMemo(() => {
    const out = [];
    for (let i = 1; i <= (cfg.maxFoundingPartners ?? 5); i++) {
      out.push({
        seat: i,
        holder:
          partners.find(
            (p) =>
              p.founding?.seat === i &&
              p.founding.status !== "removed" &&
              p.status !== "removed"
          ) ?? null,
        replaceable: partners.some(
          (p) =>
            p.founding?.seat === i &&
            (p.founding.status === "removed" || p.status === "removed")
        ),
      });
    }
    return out;
  }, [partners, cfg.maxFoundingPartners]);
  const seatCandidates = partners.filter(
    (p) => !p.founding && p.status !== "removed"
  );

  const counts = useMemo(
    () =>
      Object.fromEntries(
        FILTERS.map((f) => [
          f.value,
          partners.filter((p) => f.test(p, minPerWeek)).length,
        ])
      ),
    [partners, minPerWeek]
  );
  const filter = params.get("filter") ?? "all";
  const shown = useMemo(() => {
    const f = FILTERS.find((x) => x.value === filter) ?? FILTERS[0];
    const q = query.trim().toLowerCase().replace(/^~/, "");
    return partners.filter(
      (p) =>
        f.test(p, minPerWeek) &&
        (!q ||
          `${p.displayName ?? ""} ${p.cpid ?? ""}`.toLowerCase().includes(q))
    );
  }, [partners, filter, query, minPerWeek]);

  const refreshYoutube = async () => {
    try {
      const r = await runYoutubeActivity();
      setNotice(
        r.skipped
          ? { text: `YouTube: ${r.skipped}`, tone: "warning" }
          : { text: "YouTube activity refreshed." }
      );
      load();
    } catch (e) {
      setNotice({ text: errText(e), tone: "error" });
    }
  };
  const done = (text) => {
    setNotice({ text });
    load();
  };

  return (
    <React.Fragment>
      <Helmet title="Partners" />
      <PageHeader
        help={"partner-ready"}
        title="Partners"
        subtitle="Content Partners post to their own community and earn from sponsorship there. Up to five of them also hold a Founding Partner seat, which shares in app ad revenue."
        actions={
          <>
            <Button startIcon={<RefreshCw size={16} />} onClick={load}>
              Refresh
            </Button>
            <Button
              variant="contained"
              startIcon={<Plus size={16} />}
              onClick={() => setInviting({})}
            >
              Invite partner
            </Button>
            <MoreMenu
              items={[
                {
                  label: "Refresh YouTube activity now",
                  onClick: refreshYoutube,
                },
              ]}
            />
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
          {!cfg.agreement?.version && (
            <Alert
              severity="warning"
              sx={{ mb: 6 }}
              action={
                <Button
                  color="inherit"
                  size="small"
                  component={RouterLink}
                  to="/partner-program/settings"
                >
                  Program Settings
                </Button>
              }
            >
              No partner agreement is published, so invited partners can't
              accept and start. Publish one in Program Settings.
            </Alert>
          )}

          <Section
            title="Founding seats"
            description={
              started
                ? `The program started in ${monthLabel(
                    cfg.programStartMonth
                  )}. A seat can now only be filled to replace a removed founder.`
                : "The program hasn't started, so any open seat can be filled. Set program month 1 in Program Settings when it starts."
            }
          >
            <Grid container spacing={3}>
              {seats.map((s) => (
                <Grid key={s.seat} size={{ xs: 6, sm: 4, md: 12 / 5 }}>
                  <SeatTile
                    s={s}
                    started={started}
                    onFill={() => setSeatFor({ seat: s.seat })}
                  />
                </Grid>
              ))}
            </Grid>
          </Section>

          <Tabs
            value={tab}
            onChange={(_, v) => setParams(v ? { tab: "links" } : {})}
            sx={{ mb: 6, borderBottom: 1, borderColor: "divider" }}
          >
            <Tab label={`Partners (${counts.all})`} />
            <Tab label={`Referral links (${links.length})`} />
          </Tabs>

          {tab === 0 && (
            <>
              <Stack
                direction={{ xs: "column", md: "row" }}
                spacing={3}
                justifyContent="space-between"
                alignItems={{ md: "center" }}
                mb={4}
              >
                <FilterChips
                  options={FILTERS.filter(
                    (f) =>
                      counts[f.value] > 0 ||
                      f.value === "all" ||
                      f.value === filter
                  ).map((f) => ({
                    value: f.value,
                    label: f.label,
                    count: counts[f.value],
                  }))}
                  value={filter}
                  onChange={(v) =>
                    setParams(v === "all" ? {} : { filter: v }, {
                      replace: true,
                    })
                  }
                />
                <TextField
                  size="small"
                  placeholder="Search name or CP ID"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  sx={{ minWidth: 260 }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Search size={16} />
                      </InputAdornment>
                    ),
                  }}
                />
              </Stack>
              <Card variant="outlined" sx={{ overflowX: "auto", mb: 6 }}>
                {shown.length === 0 ? (
                  <EmptyState
                    title={
                      partners.length === 0
                        ? "No partners yet"
                        : "No partners match"
                    }
                    body={
                      partners.length === 0
                        ? "Invite a Content Partner with their CP ID."
                        : "Try another filter or search."
                    }
                    action={
                      partners.length === 0 ? (
                        <Button
                          variant="contained"
                          onClick={() => setInviting({})}
                        >
                          Invite partner
                        </Button>
                      ) : null
                    }
                  />
                ) : (
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell>Partner</TableCell>
                        <TableCell>Type</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell>Agreement</TableCell>
                        <TableCell align="right">Posts a week</TableCell>
                        <TableCell>Last post to everyone</TableCell>
                        <TableCell>Payouts</TableCell>
                        <TableCell />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {shown.map((p) => {
                        const st = STATUS[p.status] ?? {
                          label: p.status,
                          tone: "default",
                        };
                        const avg = p.activity?.averagePerWeek;
                        const low =
                          p.status === "active" &&
                          avg != null &&
                          avg < minPerWeek;
                        const open = () =>
                          navigate(`/partner-program/partners/${p.id}`);
                        return (
                          <TableRow
                            key={p.id}
                            hover
                            tabIndex={0}
                            sx={{ cursor: "pointer" }}
                            onClick={open}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") open();
                            }}
                          >
                            <TableCell>
                              <Typography variant="body2" fontWeight={600}>
                                {partnerName(p)}
                              </Typography>
                              {p.cpid && (
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                >
                                  ~{p.cpid}
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell>
                              {p.founding
                                ? `Founding · seat ${p.founding.seat}${
                                    p.founding.status !== "active"
                                      ? ` (${p.founding.status.replace(
                                          "_",
                                          " "
                                        )})`
                                      : ""
                                  }`
                                : "Content"}
                            </TableCell>
                            <TableCell>
                              <StatusChip label={st.label} tone={st.tone} />
                            </TableCell>
                            <TableCell>
                              {p.agreement ? (
                                `Accepted ${dateLabel(p.agreement.acceptedAt)}`
                              ) : p.status === "invited" ? (
                                <Typography variant="body2" color="info.main">
                                  {inviteSentText(p)}
                                </Typography>
                              ) : (
                                <Typography
                                  variant="body2"
                                  color="text.secondary"
                                >
                                  Not yet
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell align="right">
                              <Typography
                                variant="body2"
                                color={low ? "warning.main" : "text.primary"}
                                fontWeight={low ? 600 : 400}
                              >
                                {avg ?? "—"}
                              </Typography>
                            </TableCell>
                            <TableCell>
                              {p.activity?.lastBroadcastDay
                                ? `${dateLabel(
                                    `${p.activity.lastBroadcastDay}T12:00:00`
                                  )}`
                                : "—"}
                            </TableCell>
                            <TableCell>
                              {p.payout?.connectStatus === "enabled"
                                ? "Stripe"
                                : p.payout?.connectStatus
                                ? "Stripe (unfinished)"
                                : "Manual"}
                            </TableCell>
                            <TableCell
                              align="right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <MoreMenu
                                size="small"
                                items={[
                                  !p.founding &&
                                    p.status !== "removed" && {
                                      label: "Seat as Founding Partner",
                                      onClick: () => setSeatFor({ partner: p }),
                                    },
                                  ...statusActions(p).map((a) => ({
                                    label: ACTIONS[a].label,
                                    danger: ACTIONS[a].danger,
                                    onClick: () =>
                                      setAction({ partner: p, action: a }),
                                  })),
                                  {
                                    label: "Erase (test accounts)",
                                    danger: true,
                                    separated: true,
                                    onClick: () => setEraseFor(p),
                                  },
                                ]}
                              />
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </Card>
              <Typography
                variant="caption"
                color="text.secondary"
                display="block"
                mt={-4}
                mb={6}
              >
                Posts a week: 4-week average of posts sent to everyone. The
                minimum is {minPerWeek}; below it is shown in orange.
              </Typography>

              {data.legacy?.length > 0 && (
                <Section
                  title="Partner accounts not in the program yet"
                  description="These accounts had the partner role before the program existed. Adding them keeps their role and asks them to accept the agreement."
                >
                  <Table size="small">
                    <TableBody>
                      {data.legacy.map((u) => (
                        <TableRow key={u.uid}>
                          <TableCell>
                            {u.displayName ?? u.email ?? u.uid}
                            {u.cpid ? ` · ~${u.cpid}` : ""}
                          </TableCell>
                          <TableCell align="right">
                            <Button
                              size="small"
                              onClick={() =>
                                setInviting({ uid: u.uid, cpid: u.cpid })
                              }
                            >
                              Add to program
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Section>
              )}
            </>
          )}

          {tab === 1 && (
            <Section
              title="Referral links"
              description="Each link credits sign-ups to a partner. Create one from the partner's page."
            >
              {links.length === 0 ? (
                <EmptyState title="No referral links yet" />
              ) : (
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Link</TableCell>
                      <TableCell>Partner</TableCell>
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
                        <TableCell>
                          <Link
                            component={RouterLink}
                            to={`/partner-program/partners/${l.partnerId}`}
                          >
                            {partnerName(
                              partners.find((p) => p.id === l.partnerId)
                            ) || l.partnerId}
                          </Link>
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
            </Section>
          )}
        </>
      )}

      <PartnerFormDialog
        open={!!inviting}
        partner={
          inviting?.uid ? { uid: inviting.uid, cpid: inviting.cpid } : null
        }
        onClose={() => setInviting(null)}
        onSaved={() => {
          setInviting(null);
          done(
            "Invitation sent. They'll be asked to accept the agreement in the app."
          );
        }}
      />
      <SeatDialog
        open={!!seatFor}
        partner={seatFor?.partner}
        seat={seatFor?.seat}
        seats={seats}
        candidates={seatCandidates}
        started={started}
        onClose={() => setSeatFor(null)}
        onDone={() => {
          setSeatFor(null);
          done("Founder seated.");
        }}
      />
      <StatusActionDialog
        partner={action?.partner}
        action={action?.action}
        onClose={() => setAction(null)}
        onDone={() => {
          setAction(null);
          done("Done. It's in the partner's audit trail.");
        }}
      />
      <EraseDialog
        partner={eraseFor}
        onClose={() => setEraseFor(null)}
        onErased={() => {
          setEraseFor(null);
          done("Erased from the program.");
        }}
      />
    </React.Fragment>
  );
}

export default Partners;
