import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Grid,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import firebase from "firebase/compat/app";
import "firebase/compat/auth";
import {
  PLATFORMS,
  getVersionConfig,
  saveVersionConfig,
  listReports,
} from "@/services/appVersionsAdmin";
import { listAllUsers } from "@/services/userAdmin";

const PLATFORM_LABEL = { ios: "iPhone", android: "Android" };

function formatDate(date) {
  if (!date) return "—";
  return date.toLocaleString();
}

/** Where a build stands against a platform's settings. */
function buildStatus(build, cfg) {
  if (cfg?.minBuild && build < cfg.minBuild) {
    return { label: "Blocked until updated", color: "error" };
  }
  if (cfg?.latestBuild && build < cfg.latestBuild) {
    return { label: "Update available", color: "warning" };
  }
  return { label: "Up to date", color: "success" };
}

function PlatformSettings({ platform, initial, onSaved }) {
  const [form, setForm] = useState({
    latestVersion: initial.latestVersion ?? "",
    latestBuild: initial.latestBuild ? String(initial.latestBuild) : "",
    minBuild: initial.minBuild ? String(initial.minBuild) : "",
    notes: initial.notes ?? "",
    storeUrl: initial.storeUrl ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  const set = (key) => (e) => {
    setSaved(false);
    setForm((f) => ({ ...f, [key]: e.target.value }));
  };

  const handleSave = async () => {
    const latestBuild = form.latestBuild.trim() ? parseInt(form.latestBuild, 10) : 0;
    const minBuild = form.minBuild.trim() ? parseInt(form.minBuild, 10) : 0;
    if (!Number.isInteger(latestBuild) || latestBuild < 0 ||
        !Number.isInteger(minBuild) || minBuild < 0) {
      setError("Build numbers must be whole numbers, like 18.");
      return;
    }
    if (minBuild > latestBuild) {
      setError("Minimum build can't be higher than the latest build.");
      return;
    }
    if (latestBuild > 0 && platform === "ios" && !form.latestVersion.trim()) {
      setError(
        "Enter the version name too (like 1.0.2). The app uses it to check " +
        "the App Store has the update before telling anyone."
      );
      return;
    }
    if (minBuild > initial.minBuild &&
        !window.confirm(
          `Block everyone on ${PLATFORM_LABEL[platform]} builds older than ${minBuild} ` +
          "until they update? They won't be able to use the app at all until then."
        )) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const user = firebase.auth().currentUser;
      await saveVersionConfig(
        platform,
        { ...form, latestBuild, minBuild },
        user?.email ?? user?.uid ?? "unknown"
      );
      setSaved(true);
      onSaved();
    } catch (e) {
      setError(e?.message ?? String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Paper sx={{ p: 3, height: "100%" }}>
      <Stack spacing={2}>
        <Typography variant="subtitle1" fontWeight={600}>
          {PLATFORM_LABEL[platform]}
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        {saved && <Alert severity="success">Saved. Phones pick it up right away.</Alert>}
        <Stack direction="row" spacing={2}>
          <TextField
            label="Latest version name"
            value={form.latestVersion}
            onChange={set("latestVersion")}
            placeholder="1.0.2"
            sx={{ flex: 1 }}
          />
          <TextField
            label="Latest build"
            type="number"
            value={form.latestBuild}
            onChange={set("latestBuild")}
            placeholder="18"
            inputProps={{ min: 0, step: 1 }}
            sx={{ flex: 1 }}
          />
        </Stack>
        <TextField
          label="Minimum build (blocks older builds)"
          type="number"
          value={form.minBuild}
          onChange={set("minBuild")}
          placeholder="0"
          inputProps={{ min: 0, step: 1 }}
          helperText="Leave blank or 0 for no minimum. Use only for security fixes or changes that break older versions."
        />
        <TextField
          label="What's new"
          multiline
          minRows={3}
          value={form.notes}
          onChange={set("notes")}
          placeholder="Shown in the update notice."
        />
        <TextField
          label="Store link (optional)"
          value={form.storeUrl}
          onChange={set("storeUrl")}
          placeholder={platform === "ios" ? "Defaults to the CruisaPalooza App Store page" : ""}
        />
        <Box>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </Box>
      </Stack>
    </Paper>
  );
}

function AppVersions() {
  const [config, setConfig] = useState(null);
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState(null);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadConfig = useCallback(async () => {
    setConfig(await getVersionConfig());
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfg, reps] = await Promise.all([getVersionConfig(), listReports(days)]);
      setConfig(cfg);
      setReports(reps);
    } catch (e) {
      setError(e?.message ?? String(e));
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  // Names and emails for the "needs to update" list. Optional: falls back to
  // CP ID / uid if this fails.
  useEffect(() => {
    listAllUsers()
      .then((list) => setUsers(list))
      .catch(() => setUsers([]));
  }, []);

  const userByUid = useMemo(() => {
    const map = {};
    (users ?? []).forEach((u) => {
      map[u.uid] = u;
    });
    return map;
  }, [users]);

  const store = reports.filter((r) => !r.testFlight);
  const testFlightCount = reports.length - store.length;

  const byPlatform = useMemo(() => {
    const out = {};
    PLATFORMS.forEach((p) => {
      const rows = {};
      store
        .filter((r) => r.platform === p)
        .forEach((r) => {
          const key = r.build;
          rows[key] ??= { build: r.build, version: r.version, count: 0 };
          rows[key].count += 1;
        });
      const list = Object.values(rows).sort((a, b) => b.build - a.build);
      const total = list.reduce((n, r) => n + r.count, 0);
      out[p] = { list, total };
    });
    return out;
  }, [store]);

  const behind = useMemo(() => {
    if (!config) return [];
    return store
      .filter((r) => {
        const latest = config[r.platform]?.latestBuild ?? 0;
        return latest > 0 && r.build < latest;
      })
      .sort((a, b) => a.build - b.build || (b.lastSeenAt ?? 0) - (a.lastSeenAt ?? 0));
  }, [store, config]);

  const notReporting =
    users && users.length > 0
      ? users.filter((u) => !reports.some((r) => r.uid === u.uid)).length
      : null;

  return (
    <React.Fragment>
      <Helmet title="App Versions" />
      <Box display="flex" flexDirection="column" gap={3}>
        <Box>
          <Typography variant="h4" gutterBottom>
            App Versions
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Phones older than the latest build see a &ldquo;new version
            available&rdquo; notice (once the App Store offers it in their
            country, and again 3 days after they tap Later). Phones older than
            the minimum build are blocked until they update. Changes apply
            right away, with no app release needed. Works in app 1.0.2 and
            later. To reach people on older versions, post an Admin Message
            with &ldquo;Only show to app builds older than&rdquo; set.
          </Typography>
        </Box>

        {error && <Alert severity="error">{error}</Alert>}

        {/* Settings */}
        {config ? (
          <Grid container spacing={3}>
            {PLATFORMS.map((p) => (
              <Grid item xs={12} md={6} key={p}>
                <PlatformSettings
                  platform={p}
                  initial={config[p]}
                  onSaved={loadConfig}
                />
              </Grid>
            ))}
          </Grid>
        ) : (
          loading && <CircularProgress size={24} />
        )}
        {config?.updatedAt && (
          <Typography variant="caption" color="text.secondary">
            Last changed {formatDate(config.updatedAt)}
            {config.updatedBy ? ` by ${config.updatedBy}` : ""}
          </Typography>
        )}

        {/* Adoption */}
        <Box display="flex" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={2}>
          <Typography variant="h6">Who&rsquo;s on which version</Typography>
          <Stack direction="row" spacing={1} alignItems="center">
            <TextField
              select
              size="small"
              label="Active in the last"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              sx={{ minWidth: 180 }}
            >
              <MenuItem value={7}>7 days</MenuItem>
              <MenuItem value={30}>30 days</MenuItem>
              <MenuItem value={90}>90 days</MenuItem>
            </TextField>
            <Button variant="outlined" onClick={load} disabled={loading}>
              Refresh
            </Button>
          </Stack>
        </Box>

        <Alert severity="info">
          Only app 1.0.2 and later report their version. People on 1.0.1 or
          older aren&rsquo;t counted here
          {notReporting != null
            ? ` (${notReporting} of ${users.length} accounts haven't reported, either on an older version or not opened the app since).`
            : "."}
          {testFlightCount > 0 ? ` ${testFlightCount} TestFlight phone(s) left out.` : ""}
        </Alert>

        <Grid container spacing={3}>
          {PLATFORMS.map((p) => {
            const { list, total } = byPlatform[p] ?? { list: [], total: 0 };
            return (
              <Grid item xs={12} md={6} key={p}>
                <Paper sx={{ p: 3, height: "100%" }}>
                  <Typography variant="subtitle1" fontWeight={600} gutterBottom>
                    {PLATFORM_LABEL[p]} &middot; {total} phone{total === 1 ? "" : "s"}
                  </Typography>
                  {loading ? (
                    <CircularProgress size={20} />
                  ) : list.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No reports yet.
                    </Typography>
                  ) : (
                    <Stack spacing={1.5}>
                      {list.map((row) => {
                        const pct = total ? Math.round((row.count / total) * 100) : 0;
                        const status = buildStatus(row.build, config?.[p]);
                        return (
                          <Box key={row.build}>
                            <Box display="flex" justifyContent="space-between" alignItems="center" mb={0.5} gap={1}>
                              <Typography variant="body2">
                                {row.version} ({row.build})
                              </Typography>
                              <Box display="flex" alignItems="center" gap={1}>
                                <Chip size="small" label={status.label} color={status.color} variant="outlined" />
                                <Typography variant="body2" sx={{ minWidth: 70, textAlign: "right" }}>
                                  {row.count} &middot; {pct}%
                                </Typography>
                              </Box>
                            </Box>
                            <LinearProgress
                              variant="determinate"
                              value={pct}
                              color={status.color}
                              sx={{ height: 8, borderRadius: 4 }}
                            />
                          </Box>
                        );
                      })}
                    </Stack>
                  )}
                </Paper>
              </Grid>
            );
          })}
        </Grid>

        {/* Who needs to update */}
        <Typography variant="h6">Needs to update ({behind.length})</Typography>
        <Paper>
          {behind.length === 0 ? (
            <Box p={3}>
              <Typography variant="body2" color="text.secondary">
                {loading ? "Loading…" : "Everyone who reported is up to date."}
              </Typography>
            </Box>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>CP ID</TableCell>
                  <TableCell>Phone</TableCell>
                  <TableCell>Version</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Last seen</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {behind.map((r) => {
                  const u = userByUid[r.uid];
                  const status = buildStatus(r.build, config?.[r.platform]);
                  return (
                    <TableRow key={r.uid}>
                      <TableCell>
                        {u?.displayName || u?.email || (
                          <Typography variant="caption" color="text.secondary">
                            {r.uid}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>{r.cpid ? `~${r.cpid}` : "—"}</TableCell>
                      <TableCell>{PLATFORM_LABEL[r.platform]}</TableCell>
                      <TableCell>
                        {r.version} ({r.build})
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={status.label} color={status.color} variant="outlined" />
                      </TableCell>
                      <TableCell>{formatDate(r.lastSeenAt)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Paper>
      </Box>
    </React.Fragment>
  );
}

export default AppVersions;
