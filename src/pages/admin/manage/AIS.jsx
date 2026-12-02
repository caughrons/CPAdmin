import React, {
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import { Helmet } from "react-helmet-async";
import {
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { keyframes } from "@mui/system";
import { Play, Power, Square } from "lucide-react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { fetchRegionAisStats } from "@/services/aisStats";
import {
  aisPhase,
  getAisServerStatus,
  setAisFeed,
} from "@/services/aisServerAdmin";
import { AIS_REGION_BOXES } from "@/config";
import firebase from "firebase/compat/app";
import "firebase/compat/database";
import "firebase/compat/auth";
import { AuthContext } from "@/contexts/FirebaseAuthContext";

const rtdb = firebase.database();

mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;

const POLL_MS = 20000; // re-poll /vessels while a region is selected
const HEARTBEAT_MS = 45000; // re-write the admin viewport (keeps coverage alive)
const ACTIVATION_GRACE_MS = 60000; // "activating" window before "no vessels" is real
const STATUS_FAST_MS = 5000; // server status poll while starting/stopping/populating
const STATUS_SLOW_MS = 30000; // server status poll while off or live

// Selected automatically when the page opens with the server up, and each
// time the feed finishes starting, so the map shows boats straight away.
const DEFAULT_REGION_ID = "us_east_florida_atl";

const VESSEL_COLORS = { ais: "#2196f3", gps: "#4caf50", merged: "#e040fb" };

// Startup progress, in order. `step` = index of the step in progress (all
// before it are done); STEPS.length = everything done.
const STEPS = ["Server", "AIS stream", "Vessel data", "Live"];

// Server phase → how the status panel shows it. tone drives the dot colour.
const PHASES = {
  off: { label: "Off", tone: "idle", step: -1, busy: false },
  starting: { label: "Starting server", tone: "info", step: 0, busy: true },
  connecting: {
    label: "Connecting to AIS stream",
    tone: "info",
    step: 1,
    busy: true,
  },
  populating: {
    label: "Collecting vessels",
    tone: "info",
    step: 2,
    busy: true,
  },
  live: { label: "Live", tone: "success", step: STEPS.length, busy: false },
  reconnecting: {
    label: "Live",
    tone: "success",
    step: STEPS.length,
    busy: false,
  },
  stopping: { label: "Shutting down", tone: "idle", step: -1, busy: true },
  running_while_off: {
    label: "Server still running",
    tone: "warning",
    step: -1,
    busy: false,
  },
  server_off_while_on: {
    label: "Server is off",
    tone: "warning",
    step: -1,
    busy: false,
  },
};

const pulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(33, 150, 243, 0.45); }
  70% { box-shadow: 0 0 0 7px rgba(33, 150, 243, 0); }
  100% { box-shadow: 0 0 0 0 rgba(33, 150, 243, 0); }
`;

const SRC_BOXES = "coverage-boxes";
const SRC_VESSELS = "vessels";

// ── All coverage boxes as a GeoJSON FeatureCollection ─────────────────────────

function boxesFeatureCollection(selectedId) {
  return {
    type: "FeatureCollection",
    features: AIS_REGION_BOXES.map((b) => ({
      type: "Feature",
      properties: {
        id: b.id,
        label: b.label,
        selected: b.id === selectedId,
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [b.west, b.south],
            [b.east, b.south],
            [b.east, b.north],
            [b.west, b.north],
            [b.west, b.south],
          ],
        ],
      },
    })),
  };
}

function vesselsFeatureCollection(list) {
  return {
    type: "FeatureCollection",
    features: (list || [])
      .filter((v) => v.lat != null && v.lng != null)
      .map((v) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [v.lng, v.lat] },
        properties: { source: v.source },
      })),
  };
}

// ── Map ──────────────────────────────────────────────────────────────────────

function RegionMap({ vessels, selectedBox, onSelectBox }) {
  const mapContainer = useRef(null);
  const map = useRef(null);
  const styleReady = useRef(false);
  const onSelectRef = useRef(onSelectBox);

  useEffect(() => {
    onSelectRef.current = onSelectBox;
  }, [onSelectBox]);

  useEffect(() => {
    if (map.current) return;

    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/light-v11",
      center: [-80, 30],
      zoom: 2.2,
    });

    map.current.addControl(new mapboxgl.NavigationControl(), "top-right");
    map.current.addControl(new mapboxgl.FullscreenControl(), "top-right");
    map.current.addControl(new mapboxgl.ScaleControl(), "bottom-left");

    map.current.on("load", () => {
      styleReady.current = true;

      map.current.addSource(SRC_BOXES, {
        type: "geojson",
        data: boxesFeatureCollection(null),
      });
      map.current.addLayer({
        id: "box-fill",
        type: "fill",
        source: SRC_BOXES,
        paint: {
          "fill-color": "#1976d2",
          "fill-opacity": [
            "case",
            ["boolean", ["get", "selected"], false],
            0.08,
            0.02,
          ],
        },
      });
      map.current.addLayer({
        id: "box-outline",
        type: "line",
        source: SRC_BOXES,
        paint: {
          "line-color": [
            "case",
            ["boolean", ["get", "selected"], false],
            "#1565c0",
            "#90a4ae",
          ],
          "line-width": [
            "case",
            ["boolean", ["get", "selected"], false],
            2,
            0.8,
          ],
          "line-dasharray": [
            "case",
            ["boolean", ["get", "selected"], false],
            ["literal", [1, 0]],
            ["literal", [2, 2]],
          ],
        },
      });

      map.current.addSource(SRC_VESSELS, {
        type: "geojson",
        data: vesselsFeatureCollection([]),
      });
      map.current.addLayer({
        id: "vessel-circles",
        type: "circle",
        source: SRC_VESSELS,
        paint: {
          "circle-radius": 4,
          "circle-color": [
            "match",
            ["get", "source"],
            "ais",
            "#2196f3",
            "gps",
            "#4caf50",
            "merged",
            "#e040fb",
            "#999999",
          ],
          "circle-opacity": 0.85,
          "circle-stroke-width": 1,
          "circle-stroke-color": "#ffffff",
        },
      });

      map.current.on("click", "box-fill", (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (id && onSelectRef.current) onSelectRef.current(id);
      });
      map.current.on("mouseenter", "box-fill", () => {
        map.current.getCanvas().style.cursor = "pointer";
      });
      map.current.on("mouseleave", "box-fill", () => {
        map.current.getCanvas().style.cursor = "";
      });
    });

    return () => {
      map.current?.remove();
      map.current = null;
      styleReady.current = false;
    };
  }, []);

  // Vessels
  useEffect(() => {
    const m = map.current;
    if (!m || !styleReady.current) return;
    m.getSource(SRC_VESSELS)?.setData(vesselsFeatureCollection(vessels));
  }, [vessels]);

  // Selection: recolour boxes + fit to the selected one
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const apply = () => {
      m.getSource(SRC_BOXES)?.setData(
        boxesFeatureCollection(selectedBox?.id ?? null)
      );
      if (selectedBox) {
        const { north, south, east, west } = selectedBox;
        m.fitBounds(
          [
            [west, south],
            [east, north],
          ],
          { padding: 60, duration: 800 }
        );
      }
    };
    if (styleReady.current) apply();
    else m.once("load", apply);
  }, [selectedBox]);

  return (
    <div
      ref={mapContainer}
      style={{ width: "100%", height: "100%", borderRadius: 8 }}
    />
  );
}

// ── Status panel ─────────────────────────────────────────────────────────────

const TONE_COLOR = {
  idle: "grey.400",
  info: "info.main",
  success: "success.main",
  warning: "warning.main",
  error: "error.main",
};

function formatUptime(sec) {
  if (sec == null) return null;
  if (sec < 90) return `${Math.round(sec)}s`;
  if (sec < 5400) return `${Math.round(sec / 60)}m`;
  return `${Math.round(sec / 3600)}h`;
}

/** One-line explanation under the status label. Always present. */
function statusDetail(phase, health, statusError) {
  if (statusError) return "Couldn't read the server status. Retrying…";
  const n = health?.vessels;
  switch (phase) {
    case null:
    case undefined:
      return "Checking the AIS server…";
    case "off":
      return "Feed and server are off. Nothing is billed.";
    case "starting":
      return "Powering up the server. This takes about a minute.";
    case "connecting":
      return "Server is up. Opening the AISStream connection…";
    case "populating":
      return `${(
        n ?? 0
      ).toLocaleString()} vessels so far. Filling in over the next minute or two.`;
    case "live": {
      const up = formatUptime(health?.uptimeSec);
      return `${(n ?? 0).toLocaleString()} vessels tracked across ${
        health?.activeRegions ?? 0
      } coverage areas${up ? ` · up ${up}` : ""}`;
    }
    case "reconnecting":
      return `${(
        n ?? 0
      ).toLocaleString()} vessels tracked · updating coverage areas…`;
    case "stopping":
      return "Turning the server off. Billing stops once it's down.";
    case "running_while_off":
      return "The feed is off but its server is still running and billing. Shut it down.";
    case "server_off_while_on":
      return "The feed is on but its server is powered down. Start it to resume.";
    default:
      return "";
  }
}

function StatusDot({ tone, busy }) {
  return (
    <Box
      component="span"
      sx={{
        width: 10,
        height: 10,
        borderRadius: "50%",
        bgcolor: TONE_COLOR[tone] ?? TONE_COLOR.idle,
        flexShrink: 0,
        animation: busy ? `${pulse} 1.6s ease-out infinite` : "none",
      }}
    />
  );
}

function StepTrack({ step, tone }) {
  return (
    <Stack direction="row" spacing={0.75} sx={{ width: "100%" }}>
      {STEPS.map((name, i) => {
        const done = i < step;
        const active = i === step;
        return (
          <Box key={name} sx={{ flex: 1, minWidth: 0 }}>
            <Box
              sx={{
                height: 4,
                borderRadius: 2,
                bgcolor: done
                  ? tone === "success"
                    ? "success.main"
                    : "info.main"
                  : active
                  ? "info.light"
                  : "action.hover",
                transition: "background-color 300ms",
              }}
            />
            <Typography
              variant="caption"
              noWrap
              sx={{
                display: "block",
                mt: 0.5,
                color: done || active ? "text.primary" : "text.disabled",
                fontWeight: active ? 600 : 400,
              }}
            >
              {name}
            </Typography>
          </Box>
        );
      })}
    </Stack>
  );
}

function StatTile({ label, value, color, emphasize }) {
  return (
    <Box sx={{ minWidth: 76 }}>
      <Stack direction="row" spacing={0.75} alignItems="center">
        {color && (
          <Box
            component="span"
            sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: color }}
          />
        )}
        <Typography variant="caption" color="text.secondary" noWrap>
          {label}
        </Typography>
      </Stack>
      <Typography
        variant={emphasize ? "h6" : "subtitle1"}
        sx={{
          fontWeight: emphasize ? 700 : 600,
          lineHeight: 1.3,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {value}
      </Typography>
    </Box>
  );
}

/** Region numbers. Fixed layout: shows "—" until data arrives. */
function RegionStats({ stats }) {
  const fmt = (n) => (stats ? n.toLocaleString() : "—");
  const ago = stats?.lastAisUpdate
    ? `${Math.max(
        0,
        Math.round((Date.now() - stats.lastAisUpdate.getTime()) / 1000)
      )}s ago`
    : "—";
  return (
    <Stack direction="row" spacing={3} alignItems="flex-start">
      <StatTile label="Targets" value={fmt(stats?.totalTargets)} emphasize />
      <StatTile
        label="AIS"
        value={fmt(stats?.aisOnly)}
        color={VESSEL_COLORS.ais}
      />
      <StatTile
        label="App GPS"
        value={fmt(stats?.gpsOnly)}
        color={VESSEL_COLORS.gps}
      />
      <StatTile
        label="Linked"
        value={fmt(stats?.both)}
        color={VESSEL_COLORS.merged}
      />
      <StatTile label="Latest AIS" value={ago} />
    </Stack>
  );
}

function MapNotice({ children, tone = "info" }) {
  return (
    <Paper
      elevation={3}
      sx={{
        position: "absolute",
        top: 12,
        left: "50%",
        transform: "translateX(-50%)",
        px: 1.75,
        py: 0.75,
        borderRadius: 5,
        display: "flex",
        alignItems: "center",
        gap: 1,
        borderLeft: 3,
        borderColor: TONE_COLOR[tone],
        pointerEvents: "none",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </Paper>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

function AIS() {
  const { isAuthenticated, isInitialized } = useContext(AuthContext);

  const [selectedBox, setSelectedBox] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [feedEnabled, setFeedEnabled] = useState(null);
  const [feedToggling, setFeedToggling] = useState(false);

  const pollRef = useRef(null);
  const heartbeatRef = useRef(null);
  const selectedAtRef = useRef(0);
  const feedEnabledRef = useRef(null);

  const adminViewportKey = () => {
    const uid = firebase.auth().currentUser?.uid;
    return uid ? `${uid}~admin` : null;
  };

  useEffect(() => {
    feedEnabledRef.current = feedEnabled;
  }, [feedEnabled]);

  useEffect(() => {
    const ref = rtdb.ref("ais_config/enabled");
    const handler = (snap) =>
      setFeedEnabled(snap.exists() ? snap.val() === true : false);
    ref.on("value", handler, () => setFeedEnabled(false));
    const timeout = setTimeout(
      () => setFeedEnabled((prev) => (prev === null ? false : prev)),
      3000
    );
    return () => {
      ref.off("value", handler);
      clearTimeout(timeout);
    };
  }, []);

  // ── Server status polling (fast while changing, slow when settled) ──
  const [serverStatus, setServerStatus] = useState(null);
  const [statusError, setStatusError] = useState(null);
  const vesselHistoryRef = useRef([]);
  const statusTimerRef = useRef(null);

  const pollStatus = useCallback(async () => {
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    let next = null;
    try {
      next = await getAisServerStatus();
      // Keep the count history through brief re-subscribes (not connected,
      // boats still in memory) so "live" doesn't fall back to "collecting".
      const v = next?.health ? next.health.vessels : null;
      vesselHistoryRef.current =
        v == null ? [] : [...vesselHistoryRef.current, v].slice(-6);
      setServerStatus(next);
      setStatusError(null);
    } catch (e) {
      console.error("[AIS server status]", e);
      setStatusError(e.message || "Could not read server status");
    }
    const p = aisPhase(next, vesselHistoryRef.current);
    const slow =
      !next ||
      p === "off" ||
      p === "live" ||
      p === "reconnecting" ||
      p === "running_while_off" ||
      p === "server_off_while_on";
    statusTimerRef.current = setTimeout(
      pollStatus,
      slow ? STATUS_SLOW_MS : STATUS_FAST_MS
    );
  }, []);

  useEffect(() => {
    if (!isInitialized || !isAuthenticated) return undefined;
    pollStatus();
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, [isInitialized, isAuthenticated, pollStatus]);

  const phase = aisPhase(serverStatus, vesselHistoryRef.current);
  const serverBusy = phase === "starting" || phase === "stopping";
  // The region picker needs a running server to have anything to show.
  const serverUp =
    phase === "connecting" ||
    phase === "populating" ||
    phase === "live" ||
    phase === "reconnecting";
  const serverUpRef = useRef(false);
  serverUpRef.current = serverUp;

  const toggleFeed = async () => {
    if (feedToggling || feedEnabled === null) return;
    if (!isAuthenticated) {
      alert("You must be signed in to control the AIS feed.");
      return;
    }
    // "Running with feed off" → the button shuts the server down.
    const newValue =
      phase === "running_while_off"
        ? false
        : phase === "server_off_while_on"
        ? true
        : !feedEnabled;
    setFeedToggling(true);
    vesselHistoryRef.current = [];
    try {
      await setAisFeed(newValue);
    } catch (e) {
      console.error("[AIS feed toggle]", e);
      alert(
        e.message || `Failed to ${newValue ? "start" : "stop"} the AIS feed.`
      );
    } finally {
      setFeedToggling(false);
      pollStatus();
    }
  };

  const refresh = useCallback(async (box) => {
    if (!box) return;
    try {
      const data = await fetchRegionAisStats(box);
      setStats(data);
    } catch (e) {
      console.error("[AIS region]", e);
    } finally {
      setLoading(false);
    }
  }, []);

  const writeHeartbeat = useCallback((box) => {
    const key = adminViewportKey();
    if (!key || !box) return;
    rtdb
      .ref(`active_viewports/${key}`)
      .set({
        north: box.north,
        south: box.south,
        east: box.east,
        west: box.west,
        updatedAt: firebase.database.ServerValue.TIMESTAMP,
      })
      .catch((e) => console.error("[AIS heartbeat]", e));
  }, []);

  const stopRegion = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    pollRef.current = null;
    heartbeatRef.current = null;
    const key = adminViewportKey();
    if (key)
      rtdb
        .ref(`active_viewports/${key}`)
        .remove()
        .catch(() => {});
  }, []);

  const selectRegion = useCallback(
    (boxOrId) => {
      const box =
        typeof boxOrId === "string"
          ? AIS_REGION_BOXES.find((b) => b.id === boxOrId) || null
          : boxOrId;

      // Ignore map clicks while the feed or server is off (the picker is
      // already disabled).
      if (box && (feedEnabledRef.current === false || !serverUpRef.current))
        return;

      stopRegion();
      setSelectedBox(box);
      setStats(null);
      if (!box) return;

      selectedAtRef.current = Date.now();
      setLoading(true);
      writeHeartbeat(box);
      refresh(box);
      pollRef.current = setInterval(() => refresh(box), POLL_MS);
      heartbeatRef.current = setInterval(
        () => writeHeartbeat(box),
        HEARTBEAT_MS
      );
    },
    [refresh, stopRegion, writeHeartbeat]
  );

  useEffect(() => stopRegion, [stopRegion]);

  // Server went down (feed stopped): drop the monitored region.
  useEffect(() => {
    if (!serverUp && selectedBox) selectRegion(null);
  }, [serverUp, selectedBox, selectRegion]);

  // Default to the Florida east coast whenever the server comes up (page
  // load with the feed running, or after Start Feed). If the admin clears
  // the picker, respect that until the next start.
  const userClearedRef = useRef(false);
  useEffect(() => {
    if (!serverUp) {
      userClearedRef.current = false;
      return;
    }
    if (!selectedBox && !userClearedRef.current) {
      selectRegion(DEFAULT_REGION_ID);
    }
  }, [serverUp, selectedBox, selectRegion]);

  const inGrace =
    selectedBox &&
    Date.now() - selectedAtRef.current < ACTIVATION_GRACE_MS &&
    (stats?.totalTargets ?? 0) === 0;

  const phaseInfo = phase ? PHASES[phase] : null;
  const tone = statusError ? "error" : phaseInfo?.tone ?? "idle";
  const busy = feedToggling || (phaseInfo?.busy ?? false);
  const stopStyle =
    (feedEnabled && phase !== "server_off_while_on") ||
    phase === "running_while_off";
  const buttonLabel =
    feedEnabled === null
      ? "Loading…"
      : phase === "running_while_off"
      ? "Shut Down Server"
      : phase === "server_off_while_on"
      ? "Start Server"
      : feedEnabled
      ? "Stop Feed"
      : "Start Feed";

  // One map notice at a time, most important first. Overlaid on the map so
  // nothing in the layout moves when it appears or goes away.
  let notice = null;
  if (!serverUp) {
    notice = (
      <MapNotice tone="idle">
        <Power size={14} />
        <Typography variant="body2">
          {busy
            ? "Waiting for the server…"
            : "Start the feed to see vessels on the map"}
        </Typography>
      </MapNotice>
    );
  } else if (!selectedBox) {
    notice = (
      <MapNotice>
        <Typography variant="body2">
          Click a coverage box or choose a region above
        </Typography>
      </MapNotice>
    );
  } else if (inGrace) {
    notice = (
      <MapNotice>
        <CircularProgress size={14} />
        <Typography variant="body2">
          Activating coverage for {selectedBox.label}…
        </Typography>
      </MapNotice>
    );
  } else if (loading && !stats) {
    notice = (
      <MapNotice>
        <CircularProgress size={14} />
        <Typography variant="body2">Loading vessels…</Typography>
      </MapNotice>
    );
  }

  return (
    <React.Fragment>
      <Helmet title="AIS" />

      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          height: "calc(100vh - 170px)",
          minHeight: 560,
          gap: 1.5,
        }}
      >
        {/* Header */}
        <Stack direction="row" alignItems="baseline" spacing={1.5}>
          <Typography variant="h5" fontWeight={700}>
            AIS &amp; GPS
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Live vessel feed for the app map
          </Typography>
        </Stack>

        {/* Control + status panel: fixed height, every slot always rendered */}
        <Paper
          variant="outlined"
          sx={{
            borderRadius: 2,
            display: "grid",
            gridTemplateColumns: {
              xs: "1fr",
              lg: "auto minmax(320px, 1fr) auto",
            },
            alignItems: "center",
            columnGap: 3,
            rowGap: 2,
            px: 2.5,
            py: 2,
          }}
        >
          {/* Feed control */}
          <Tooltip
            title={
              !isAuthenticated
                ? "Sign in required"
                : phase === "running_while_off"
                ? "The feed is off but its server is still running. Shut it down to stop billing."
                : phase === "server_off_while_on"
                ? "The feed is on but its server is powered down. Start it to resume the feed."
                : feedEnabled
                ? "Stop the AIS feed and shut down its server"
                : "Start the AIS server and feed (about 1–2 minutes, ~7¢/hour while on)"
            }
          >
            <span>
              <Button
                variant="contained"
                color={stopStyle ? "error" : "success"}
                disabled={
                  !isInitialized ||
                  !isAuthenticated ||
                  feedEnabled === null ||
                  feedToggling ||
                  serverBusy
                }
                startIcon={
                  feedToggling ? (
                    <CircularProgress size={16} color="inherit" />
                  ) : stopStyle ? (
                    <Square size={16} />
                  ) : (
                    <Play size={16} />
                  )
                }
                onClick={toggleFeed}
                sx={{ fontWeight: 700, minWidth: 176, height: 44 }}
              >
                {buttonLabel}
              </Button>
            </span>
          </Tooltip>

          {/* Status */}
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} alignItems="center">
              <StatusDot tone={tone} busy={busy} />
              <Typography variant="subtitle1" fontWeight={700} noWrap>
                {statusError
                  ? "Status unavailable"
                  : phaseInfo?.label ?? "Checking…"}
              </Typography>
            </Stack>
            <Tooltip title={statusError || ""}>
              <Typography
                variant="body2"
                color="text.secondary"
                noWrap
                sx={{ mb: 1, mt: 0.25 }}
              >
                {statusDetail(phase, serverStatus?.health, statusError)}
              </Typography>
            </Tooltip>
            <StepTrack step={phaseInfo?.step ?? -1} tone={tone} />
          </Box>

          {/* Region */}
          <Autocomplete
            size="small"
            options={AIS_REGION_BOXES}
            groupBy={(o) => o.region}
            getOptionLabel={(o) => o.label}
            isOptionEqualToValue={(o, v) => o.id === v.id}
            value={selectedBox}
            onChange={(_, v) => {
              if (!v) userClearedRef.current = true;
              selectRegion(v);
            }}
            disabled={!serverUp}
            sx={{ width: 300 }}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Region on the map"
                placeholder={serverUp ? "Choose a region" : "Feed is off"}
              />
            )}
          />
        </Paper>

        {/* Region numbers + legend: fixed height, "—" until data arrives */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          flexWrap="wrap"
          useFlexGap
          spacing={2}
          sx={{ px: 0.5, minHeight: 52 }}
        >
          <Box sx={{ minWidth: 220 }}>
            <Typography variant="caption" color="text.secondary">
              Showing
            </Typography>
            <Typography variant="subtitle1" fontWeight={600} noWrap>
              {selectedBox ? selectedBox.label : "No region selected"}
            </Typography>
          </Box>
          <RegionStats stats={selectedBox ? stats : null} />
        </Stack>

        {/* Map: always visible, fills the rest */}
        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            borderRadius: 2,
            overflow: "hidden",
            border: "1px solid",
            borderColor: "divider",
            position: "relative",
          }}
        >
          <RegionMap
            vessels={stats?.vessels ?? []}
            selectedBox={selectedBox}
            onSelectBox={selectRegion}
          />
          {notice}
          {stats?.truncated && (
            <Chip
              size="small"
              color="warning"
              label="Showing the first 2,500 vessels"
              sx={{ position: "absolute", bottom: 12, right: 12 }}
            />
          )}
        </Box>
      </Box>
    </React.Fragment>
  );
}

export default AIS;
