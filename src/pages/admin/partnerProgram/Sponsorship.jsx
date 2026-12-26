// Sponsorship: every campaign, what needs doing, community forecasts and the
// sponsor blocklist. A campaign opens on its own page (CampaignDetail); a new
// CP-sold campaign is entered on its own page too (CampaignNew).

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  Grid,
  InputAdornment,
  LinearProgress,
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
import { Plus, RefreshCw, Search, Trash2 } from "lucide-react";

import {
  addBlocklistEntry,
  listBlocklist,
  listCampaigns,
  listForecasts,
  listPartnerCommunities,
  listPartners,
  money,
  removeBlocklistEntry,
  runGamSync,
  runSponsorshipDaily,
} from "@/services/partnerProgramAdmin";
import {
  ConfirmDialog,
  EmptyState,
  FilterChips,
  Loading,
  MoreMenu,
  Notice,
  PageHeader,
  Section,
  StatCard,
  StatusChip,
  dateLabel,
  dateTimeLabel,
  errText,
  monthLabel,
} from "./ui";
import { PRODUCTS, campaignState, soldByLabel } from "./sponsorshipShared";

const TABS = ["campaigns", "forecasts", "blocklist"];

const FILTERS = [
  { value: "todo", label: "Needs action", test: (s) => s.todo },
  {
    value: "live",
    label: "Live",
    test: (s) => s.key === "live" || s.key === "sync",
  },
  { value: "paused", label: "Paused", test: (s) => s.key === "paused" },
  {
    value: "payment",
    label: "Awaiting payment",
    test: (s) => s.key === "payment",
  },
  { value: "ended", label: "Ended", test: (s) => s.key === "ended" },
  { value: "all", label: "All", test: () => true },
];

function Delivery({ c }) {
  const delivered = Number(c.deliveredImpressions ?? 0);
  if (c.type === "community_sponsor") {
    return (
      <Typography variant="body2">
        {delivered.toLocaleString()} impressions
      </Typography>
    );
  }
  const booked = Number(c.bookedImpressions ?? 0);
  const pct = booked > 0 ? Math.min(100, (delivered / booked) * 100) : 0;
  return (
    <Box minWidth={140}>
      <Typography variant="body2">
        {delivered.toLocaleString()}{" "}
        <Typography component="span" variant="body2" color="text.secondary">
          of {booked.toLocaleString()}
        </Typography>
      </Typography>
      <LinearProgress
        variant="determinate"
        value={pct}
        sx={{ mt: 1, height: 6, borderRadius: 3 }}
      />
    </Box>
  );
}

function schedule(c) {
  if (c.type === "community_sponsor") return monthLabel(c.sponsorMonth);
  if (c.type === "platform")
    return c.startAt || c.endAt
      ? `${dateLabel(c.startAt)} – ${dateLabel(c.endAt)}`
      : "No dates";
  return c.dailyMax
    ? `Up to ${Number(c.dailyMax).toLocaleString()} a day`
    : "Until delivered";
}

function CampaignsTab({ campaigns, names, communityName }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const states = useMemo(
    () => new Map(campaigns.map((c) => [c.id, campaignState(c)])),
    [campaigns]
  );
  const counts = useMemo(
    () =>
      Object.fromEntries(
        FILTERS.map((f) => [
          f.value,
          campaigns.filter((c) => f.test(states.get(c.id))).length,
        ])
      ),
    [campaigns, states]
  );
  const filter = params.get("filter") ?? (counts.todo > 0 ? "todo" : "all");
  const [query, setQuery] = useState("");
  const setFilter = (v) =>
    setParams(
      (p) => {
        p.set("filter", v);
        return p;
      },
      { replace: true }
    );

  const shown = useMemo(() => {
    const f =
      FILTERS.find((x) => x.value === filter) ?? FILTERS[FILTERS.length - 1];
    const q = query.trim().toLowerCase();
    return campaigns.filter(
      (c) =>
        f.test(states.get(c.id)) &&
        (!q || `${c.sponsorName} ${c.category}`.toLowerCase().includes(q))
    );
  }, [campaigns, states, filter, query]);

  return (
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
              ["todo", "all"].includes(f.value) ||
              f.value === filter
          ).map((f) => ({
            value: f.value,
            label: f.label,
            count: counts[f.value],
          }))}
          value={filter}
          onChange={setFilter}
        />
        <TextField
          size="small"
          placeholder="Search sponsors"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          sx={{ minWidth: 240 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Search size={16} />
              </InputAdornment>
            ),
          }}
        />
      </Stack>
      <Card variant="outlined" sx={{ overflowX: "auto" }}>
        {shown.length === 0 ? (
          <EmptyState
            title={
              campaigns.length === 0
                ? "No campaigns yet"
                : filter === "todo"
                ? "Nothing needs action"
                : "No campaigns match"
            }
            body={
              campaigns.length === 0
                ? "Partners book through the partner portal. Campaigns CruisaPalooza sold are entered here with New campaign."
                : filter === "todo"
                ? "Campaigns waiting for review or Ad Manager setup show up here."
                : "Try another filter or search."
            }
          />
        ) : (
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Sponsor</TableCell>
                <TableCell>Product</TableCell>
                <TableCell>Runs in</TableCell>
                <TableCell>Schedule</TableCell>
                <TableCell>Delivered</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {shown.map((c) => {
                const s = states.get(c.id);
                return (
                  <TableRow
                    key={c.id}
                    hover
                    tabIndex={0}
                    sx={{ cursor: "pointer" }}
                    onClick={() =>
                      navigate(`/partner-program/sponsorship/${c.id}`)
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter")
                        navigate(`/partner-program/sponsorship/${c.id}`);
                    }}
                  >
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {c.sponsorName}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {c.category} · sold by {soldByLabel(c, names)}
                      </Typography>
                    </TableCell>
                    <TableCell>{PRODUCTS[c.type]?.label ?? c.type}</TableCell>
                    <TableCell>
                      {c.communityId
                        ? communityName(c.communityId)
                        : "Whole app"}
                    </TableCell>
                    <TableCell>{schedule(c)}</TableCell>
                    <TableCell>
                      <Delivery c={c} />
                    </TableCell>
                    <TableCell>
                      <StatusChip label={s.label} tone={s.tone} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}

function ForecastsTab({ forecasts, communityName }) {
  return (
    <Section
      title="Community forecasts"
      description="From the last 28 days. Visits set the Community Sponsor fee (visits × $5 per 1,000, plus 25%, at least $50). Ad-slot views estimate how long an in-house block takes to deliver."
    >
      {forecasts.length === 0 ? (
        <EmptyState
          title="No data yet"
          body="Forecasts appear once partner communities get visits."
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Community</TableCell>
              <TableCell align="right">Visits a month</TableCell>
              <TableCell align="right">Ad-slot views a day</TableCell>
              <TableCell align="right">Community Sponsor fee</TableCell>
              <TableCell>Updated</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {forecasts.map((f) => (
              <TableRow key={f.id}>
                <TableCell>{communityName(f.id)}</TableCell>
                <TableCell align="right">
                  {Number(f.visitsPerMonth ?? 0).toLocaleString()}
                </TableCell>
                <TableCell align="right">
                  {Number(f.slotViewsPerDay ?? 0).toLocaleString()}
                </TableCell>
                <TableCell align="right">
                  {money(f.communitySponsorFeeCents)}
                </TableCell>
                <TableCell>{dateTimeLabel(f.updatedAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}

const BLOCK_KINDS = {
  brand: {
    label: "Brand name",
    help: "Blocks any sponsor whose name contains it, ignoring case. Example: navionics",
  },
  category: {
    label: "Category",
    help: "Blocks that exact category, ignoring case. Example: gambling",
  },
  domain: {
    label: "Website domain",
    help: "Matches the landing page's domain and its subdomains. Example: example.com",
  },
};

function BlocklistTab({ blocklist, onChanged }) {
  const [kind, setKind] = useState("brand");
  const [value, setValue] = useState("");
  const [removing, setRemoving] = useState(null);
  const [error, setError] = useState(null);
  const add = async () => {
    setError(null);
    try {
      await addBlocklistEntry(kind, value);
      setValue("");
      onChanged();
    } catch (e) {
      setError(errText(e));
    }
  };
  return (
    <Section
      title="Blocklist"
      description="Sponsors CruisaPalooza won't accept, such as competing apps or unsuitable brands. Checked when a partner books and when you enter a campaign."
    >
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={3}
        alignItems="flex-start"
        mb={6}
      >
        <TextField
          select
          label="Match on"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          sx={{ minWidth: 180 }}
        >
          {Object.entries(BLOCK_KINDS).map(([k, v]) => (
            <MenuItem key={k} value={k}>
              {v.label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          label="Value"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          helperText={BLOCK_KINDS[kind].help}
          sx={{ flex: 1, maxWidth: 420 }}
        />
        <Button
          variant="contained"
          onClick={add}
          disabled={!value.trim()}
          sx={{ mt: { sm: 2 } }}
        >
          Add to blocklist
        </Button>
      </Stack>
      {error && (
        <Alert severity="error" sx={{ mb: 4 }}>
          {error}
        </Alert>
      )}
      {blocklist.length === 0 ? (
        <EmptyState title="Nothing blocked" />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Match on</TableCell>
              <TableCell>Value</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {blocklist.map((b) => (
              <TableRow key={b.id}>
                <TableCell>{BLOCK_KINDS[b.kind]?.label ?? b.kind}</TableCell>
                <TableCell>{b.value}</TableCell>
                <TableCell align="right">
                  <Button
                    size="small"
                    color="error"
                    startIcon={<Trash2 size={14} />}
                    onClick={() => setRemoving(b)}
                  >
                    Remove
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <ConfirmDialog
        open={!!removing}
        title={`Remove "${removing?.value}" from the blocklist?`}
        body="Sponsors matching it can book again."
        confirmLabel="Remove"
        danger
        reason={false}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          await removeBlocklistEntry(removing.id);
          setRemoving(null);
          onChanged();
        }}
      />
    </Section>
  );
}

function Sponsorship() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = Math.max(0, TABS.indexOf(params.get("tab") ?? "campaigns"));
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [campaigns, forecasts, blocklist, communities, p] =
        await Promise.all([
          listCampaigns(),
          listForecasts(),
          listBlocklist(),
          listPartnerCommunities(),
          listPartners(),
        ]);
      setData({
        campaigns,
        forecasts,
        blocklist,
        communities,
        partners: p.partners ?? [],
      });
    } catch (e) {
      setError(errText(e));
    }
  }, []);
  useEffect(() => {
    load();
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
  const communityName = useCallback(
    (id) => data?.communities.find((x) => x.id === id)?.name ?? id,
    [data]
  );

  const stats = useMemo(() => {
    if (!data) return null;
    const st = data.campaigns.map(campaignState);
    const active = data.campaigns.filter((c) =>
      ["approved", "paused"].includes(c.status)
    );
    return {
      todo: st.filter((s) => s.todo).length,
      live: st.filter((s) => s.key === "live" || s.key === "sync").length,
      delivered: active.reduce(
        (s, c) => s + Number(c.deliveredImpressions ?? 0),
        0
      ),
      booked: active.reduce(
        (s, c) => s + Number(c.grossCents ?? c.priceCents ?? 0),
        0
      ),
    };
  }, [data]);

  const sync = async () => {
    try {
      const r = await runGamSync();
      setNotice({
        text: `Ad Manager sync: ${r.synced} synced, ${r.completed} completed${
          r.errors.length ? `, ${r.errors.length} failed` : ""
        }.`,
        tone: r.errors.length ? "warning" : "success",
      });
      load();
    } catch (e) {
      setNotice({ text: errText(e), tone: "error" });
    }
  };
  const rollup = async () => {
    try {
      const r = await runSponsorshipDaily();
      setNotice({
        text: `Daily rollup done: ${r.campaigns} campaigns, ${r.forecasts} forecasts.`,
      });
      load();
    } catch (e) {
      setNotice({ text: errText(e), tone: "error" });
    }
  };

  return (
    <React.Fragment>
      <Helmet title="Sponsorship" />
      <PageHeader
        help={"paths"}
        title="Sponsorship"
        subtitle="Sponsored ads are served and counted by Google Ad Manager. A campaign goes live once its Ad Manager line item is linked; delivery syncs every hour."
        actions={
          <>
            <Button startIcon={<RefreshCw size={16} />} onClick={load}>
              Refresh
            </Button>
            <Button
              variant="contained"
              startIcon={<Plus size={16} />}
              onClick={() => navigate("/partner-program/sponsorship/new")}
            >
              New campaign
            </Button>
            <MoreMenu
              items={[
                { label: "Sync Ad Manager now", onClick: sync },
                { label: "Run daily rollup now", onClick: rollup },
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
          <Grid container spacing={4} mb={6}>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label="Needs action"
                value={stats.todo}
                tone={stats.todo ? "warning" : undefined}
                sub="Review or Ad Manager setup"
                onClick={() => setParams({ tab: "campaigns", filter: "todo" })}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label="Live"
                value={stats.live}
                sub="Serving through Ad Manager"
                onClick={() => setParams({ tab: "campaigns", filter: "live" })}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label="Delivered (active campaigns)"
                value={stats.delivered.toLocaleString()}
                sub="Impressions"
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label="Booked (active campaigns)"
                value={money(stats.booked)}
                sub="What sponsors paid"
              />
            </Grid>
          </Grid>
          <Tabs
            value={tab}
            onChange={(_, v) => setParams({ tab: TABS[v] })}
            sx={{ mb: 6, borderBottom: 1, borderColor: "divider" }}
          >
            <Tab label="Campaigns" />
            <Tab label="Community forecasts" />
            <Tab label={`Blocklist (${data.blocklist.length})`} />
          </Tabs>
          {tab === 0 && (
            <CampaignsTab
              campaigns={data.campaigns}
              names={names}
              communityName={communityName}
            />
          )}
          {tab === 1 && (
            <ForecastsTab
              forecasts={data.forecasts}
              communityName={communityName}
            />
          )}
          {tab === 2 && (
            <BlocklistTab blocklist={data.blocklist} onChanged={load} />
          )}
        </>
      )}
    </React.Fragment>
  );
}

export default Sponsorship;
