// Shared pieces of the Partner Portal: the page frame (logo header, nav,
// phone bottom bar), status labels, and small helpers.
import React, { useState } from "react";
import { Link as RouterLink, useLocation } from "react-router-dom";
import {
  Alert,
  Avatar,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Divider,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { signOut } from "firebase/auth";
import { auth } from "./firebase";
import { BRAND } from "./theme";

// ── Helpers ─────────────────────────────────────────────────────────────────

export const fmt = (n) => (n == null ? "—" : Number(n).toLocaleString("en-US"));

/** "2026-12" → "December 2026". */
export const monthLabel = (ym) => {
  if (!ym) return "";
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
};

/** "2026-12-21" → "Dec 21". */
export const dayLabel = (d) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const AUTH_ERRORS = {
  "auth/invalid-credential": "That email and password don't match. Check them, or reset your password.",
  "auth/wrong-password": "That email and password don't match. Check them, or reset your password.",
  "auth/user-not-found": "There's no CruisaPalooza account with that email.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes, or reset your password.",
  "auth/popup-closed-by-user": null,
  "auth/cancelled-popup-request": null,
  "auth/network-request-failed": "No connection. Check your internet and try again.",
};

/** A message a partner can act on, or null when there's nothing to say. */
export function errText(e) {
  if (e?.code && e.code in AUTH_ERRORS) return AUTH_ERRORS[e.code];
  return e?.message ?? String(e);
}

// ── Campaign status ─────────────────────────────────────────────────────────

const CAMPAIGN_STATUS = {
  pending_payment: { label: "Not paid yet", color: "default" },
  pending_review: { label: "In review", color: "warning" },
  approved: { label: "Live", color: "success" },
  paused: { label: "Paused", color: "warning" },
  completed: { label: "Completed", color: "info" },
  rejected: { label: "Not approved · refunded", color: "error" },
  cancelled: { label: "Cancelled", color: "default" },
};

export function campaignStatus(c) {
  if (c.status === "pending_review" && !c.creative) return { label: "Needs your ad", color: "warning" };
  if (c.status === "approved" && !c.adManagerReady) return { label: "Approved · starting soon", color: "info" };
  return CAMPAIGN_STATUS[c.status] ?? { label: c.status, color: "default" };
}

export const CampaignChip = ({ c, size = "small" }) => {
  const s = campaignStatus(c);
  return <Chip size={size} label={s.label} color={s.color} variant={s.color === "default" ? "outlined" : "filled"} />;
};

export const productLabel = (c) =>
  c.type === "community_sponsor"
    ? `Community Sponsor · ${monthLabel(c.sponsorMonth)}`
    : `In-feed ads · ${fmt(c.bookedImpressions)} impressions`;

// ── Layout ──────────────────────────────────────────────────────────────────

export const Logo = ({ height = 34 }) => (
  <Box component="img" src="/logo-wordmark.png" alt="CruisaPalooza" sx={{ height, width: "auto", display: "block" }} />
);

const NAV = [
  { to: "/", label: "Home", icon: "home", match: (p) => p === "/" },
  { to: "/sponsorships", label: "Sponsorships", icon: "campaign", match: (p) => p.startsWith("/sponsorships") || p.startsWith("/book") || p.startsWith("/campaigns") },
  { to: "/payouts", label: "Payouts", icon: "payments", match: (p) => p.startsWith("/payouts") },
  { to: "/help", label: "Help", icon: "help", match: (p) => p.startsWith("/help") },
];

// Small inline icons (no icon font to load).
const PATHS = {
  home: "M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z",
  campaign: "M18 11v2h4v-2h-4zm-2 6.61c.96.71 2.21 1.65 3.2 2.39.4-.53.8-1.07 1.2-1.6-.99-.74-2.24-1.68-3.2-2.4-.4.54-.8 1.08-1.2 1.61zM20.4 5.6c-.4-.53-.8-1.07-1.2-1.6-.99.74-2.24 1.68-3.2 2.4.4.53.8 1.07 1.2 1.6.96-.72 2.21-1.65 3.2-2.4zM4 9c-1.1 0-2 .9-2 2v2c0 1.1.9 2 2 2h1v4h2v-4h1l5 3V6L8 9H4zm11.5 3c0-1.33-.58-2.53-1.5-3.35v6.69c.92-.81 1.5-2.01 1.5-3.34z",
  payments: "M19 14V6c0-1.1-.9-2-2-2H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zm-9-1c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm13-6v11c0 1.1-.9 2-2 2H4v-2h17V7h2z",
  help: "M11 18h2v-2h-2v2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-2.21 0-4 1.79-4 4h2c0-1.1.9-2 2-2s2 .9 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5 0-2.21-1.79-4-4-4z",
  check: "M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
  logout: "M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z",
  open: "M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z",
};
export const Icon = ({ name, size = 22, color = "currentColor" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>
    <path d={PATHS[name]} fill={color} />
  </svg>
);

function AccountMenu({ user, cpid }) {
  const [anchor, setAnchor] = useState(null);
  const initial = (user.displayName || user.email || "?").trim()[0]?.toUpperCase();
  return (
    <>
      <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Account" size="small">
        <Avatar sx={{ width: 34, height: 34, bgcolor: BRAND.navy, fontSize: 15, borderRadius: "9px" }}>{initial}</Avatar>
      </IconButton>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        <Box px={2} py={1}>
          <Typography variant="body2" fontWeight={600}>{cpid ? "~" + cpid : user.displayName || "Signed in"}</Typography>
          <Typography variant="caption" color="text.secondary">{user.email}</Typography>
        </Box>
        <Divider />
        <MenuItem onClick={() => signOut(auth)}>
          <ListItemIcon><Icon name="logout" size={18} /></ListItemIcon>
          Sign out
        </MenuItem>
      </Menu>
    </>
  );
}

/** Header with the logo and navigation; a bottom bar on phones. */
export function Shell({ user, cpid, nav = true, children }) {
  const { pathname } = useLocation();
  const phone = useMediaQuery("(max-width:720px)");
  const current = NAV.findIndex((n) => n.match(pathname));
  return (
    <Box minHeight="100vh" pb={phone && nav ? 9 : 0}>
      <Box component="header" sx={{ bgcolor: "#fff", borderBottom: 1, borderColor: "divider", position: "sticky", top: 0, zIndex: 10 }}>
        <Container maxWidth="lg" sx={{ display: "flex", alignItems: "center", gap: 3, height: 64 }}>
          <Box component={RouterLink} to="/" sx={{ display: "flex", alignItems: "center", gap: 1.5, textDecoration: "none" }}>
            <Logo height={phone ? 28 : 34} />
            {!phone && (
              <Typography sx={{ color: BRAND.navy, fontWeight: 600, borderLeft: 1, borderColor: "divider", pl: 1.5, whiteSpace: "nowrap" }}>
                Partner Portal
              </Typography>
            )}
          </Box>
          {nav && !phone && (
            <Stack direction="row" spacing={0.5} component="nav" aria-label="Main">
              {NAV.map((n, i) => (
                <Button
                  key={n.to}
                  component={RouterLink}
                  to={n.to}
                  aria-current={i === current ? "page" : undefined}
                  sx={{
                    color: i === current ? BRAND.ocean : "text.secondary",
                    bgcolor: i === current ? BRAND.oceanLight : "transparent",
                    px: 2,
                  }}
                >
                  {n.label}
                </Button>
              ))}
            </Stack>
          )}
          <Box flex={1} />
          {user && <AccountMenu user={user} cpid={cpid} />}
        </Container>
      </Box>
      <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 } }} component="main">
        {children}
      </Container>
      {nav && phone && (
        <Paper elevation={8} sx={{ position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 10 }}>
          <BottomNavigation showLabels value={current}>
            {NAV.map((n) => (
              <BottomNavigationAction key={n.to} component={RouterLink} to={n.to} label={n.label} icon={<Icon name={n.icon} />} />
            ))}
          </BottomNavigation>
        </Paper>
      )}
    </Box>
  );
}

export function PageTitle({ title, subtitle, action }) {
  return (
    <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems={{ sm: "flex-end" }} justifyContent="space-between" mb={4}>
      <Box>
        <Typography variant="h4" component="h1">{title}</Typography>
        {subtitle && <Typography component="div" color="text.secondary" mt={0.5} maxWidth={640}>{subtitle}</Typography>}
      </Box>
      {action}
    </Stack>
  );
}

export const Loading = ({ label = "Loading…" }) => (
  <Stack alignItems="center" spacing={2} py={8}>
    <CircularProgress />
    <Typography color="text.secondary" variant="body2">{label}</Typography>
  </Stack>
);

export const ErrorNote = ({ error, onRetry }) =>
  error ? (
    <Alert severity="error" action={onRetry && <Button color="inherit" size="small" onClick={onRetry}>Try again</Button>}>
      {error}
    </Alert>
  ) : null;

export function Stat({ label, value, hint }) {
  return (
    <Card sx={{ flex: 1, minWidth: 160 }}>
      <CardContent>
        <Typography variant="body2" color="text.secondary">{label}</Typography>
        <Typography variant="h5" component="p" mt={0.5}>{value}</Typography>
        {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
      </CardContent>
    </Card>
  );
}

/** A numbered or ticked step in a checklist. */
export function Step({ n, done, title, children, action }) {
  return (
    <Stack direction="row" spacing={2} alignItems="flex-start" py={2}>
      <Box
        sx={{
          width: 30, height: 30, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center",
          bgcolor: done ? "success.main" : BRAND.oceanLight, color: done ? "#fff" : BRAND.ocean, fontWeight: 700, fontSize: 14,
        }}
      >
        {done ? <Icon name="check" size={18} /> : n}
      </Box>
      <Box flex={1} minWidth={0}>
        <Typography fontWeight={600} sx={{ textDecoration: done ? "none" : undefined }}>{title}</Typography>
        {children && <Typography variant="body2" color="text.secondary" mt={0.25}>{children}</Typography>}
      </Box>
      {action && <Box flexShrink={0}>{action}</Box>}
    </Stack>
  );
}

/** The ad as it will look in the app: a feed card with the "Sponsored" label. */
export function AdPreview({ imageUrl, altText, w, h, label = "Sponsored" }) {
  return (
    <Box sx={{ width: "100%", maxWidth: 360, bgcolor: "#fff", border: 1, borderColor: "divider", borderRadius: 3, p: 1.5 }}>
      <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 700, display: "block", textAlign: "center", mb: 1 }}>
        {label}
      </Typography>
      <Box
        sx={{
          width: "100%", aspectRatio: `${w} / ${h}`, bgcolor: BRAND.mantaLight, borderRadius: 1.5, overflow: "hidden",
          display: "grid", placeItems: "center", color: "text.secondary", fontSize: 13, textAlign: "center",
        }}
      >
        {imageUrl ? (
          <Box component="img" src={imageUrl} alt={altText} sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        ) : (
          <span>{w}×{h} image</span>
        )}
      </Box>
    </Box>
  );
}
