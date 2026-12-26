// Shared building blocks for the Partner Program pages.
//
// Patterns (see docs/PARTNER_PROGRAM_PLAN.md 7.12):
// - Long forms are pages, not dialogs; dialogs are for short confirmations.
// - What a field needs is said in visible helper text, not hidden in tooltips.
// - Dates are date-only and can be typed; the calendar is optional and closes
//   when a day is picked. Months use a month picker.
// - Actions with consequences confirm in a dialog that says what will happen
//   and asks for the audit-log reason there, not in an always-visible box.

import React, { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Link,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { ArrowLeft, Check, Copy, MoreHorizontal } from "lucide-react";

import { HelpButton, useHelpPanelOpen } from "./help";

export const errText = (e) => e?.message ?? String(e);

// ── Page structure ──────────────────────────────────────────────────────────

/** Title row: optional back link, title, one-line description, actions on the right. */
export function PageHeader({ title, subtitle, back, actions, chips, help }) {
  // With the help panel open the page is narrower: stack the title above the actions.
  const helpOpen = useHelpPanelOpen();
  return (
    <Box mb={6}>
      {back && (
        <Link
          component={RouterLink}
          to={back.to}
          underline="hover"
          sx={{
            display: "inline-flex",
            alignItems: "center",
            gap: 1,
            mb: 2,
            fontSize: 14,
          }}
        >
          <ArrowLeft size={16} /> {back.label}
        </Link>
      )}
      <Stack
        direction={{ xs: "column", md: helpOpen ? "column" : "row" }}
        justifyContent="space-between"
        alignItems={{
          xs: "flex-start",
          md: helpOpen ? "flex-start" : "center",
        }}
        spacing={3}
      >
        <Box minWidth={0}>
          <Stack
            direction="row"
            spacing={2}
            alignItems="center"
            flexWrap="wrap"
            useFlexGap
          >
            <Typography variant="h3" component="h1">
              {title}
            </Typography>
            {chips}
          </Stack>
          {subtitle && (
            <Typography
              variant="body2"
              color="text.secondary"
              mt={1}
              maxWidth={760}
            >
              {subtitle}
            </Typography>
          )}
        </Box>
        {(actions || help) && (
          <Stack direction="row" spacing={2} alignItems="center" flexShrink={0}>
            {actions}
            {help &&
              (typeof help === "string" ? (
                <HelpButton section={help} />
              ) : (
                <HelpButton doc={help.doc} section={help.section} />
              ))}
          </Stack>
        )}
      </Stack>
    </Box>
  );
}

/** A titled card. `action` sits at the top right. */
export function Section({
  title,
  description,
  action,
  children,
  sx,
  tone,
  id,
}) {
  return (
    <Card
      id={id}
      variant="outlined"
      sx={{
        mb: 6,
        ...(tone ? { borderColor: `${tone}.main`, borderWidth: 2 } : {}),
        ...sx,
      }}
    >
      <CardContent sx={{ p: 6, "&:last-child": { pb: 6 } }}>
        {(title || action) && (
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="flex-start"
            spacing={2}
            mb={description ? 1 : 4}
          >
            {title && (
              <Typography variant="h6" component="h2">
                {title}
              </Typography>
            )}
            {action}
          </Stack>
        )}
        {description && (
          <Typography
            variant="body2"
            color="text.secondary"
            mb={4}
            maxWidth={760}
          >
            {description}
          </Typography>
        )}
        {children}
      </CardContent>
    </Card>
  );
}

/** One number with a label, for the summary row at the top of a page. */
export function StatCard({ label, value, sub, tone, onClick, active }) {
  return (
    <Card
      variant="outlined"
      onClick={onClick}
      sx={{
        height: "100%",
        cursor: onClick ? "pointer" : "default",
        borderColor: active ? "primary.main" : undefined,
        borderWidth: active ? 2 : 1,
        transition: "border-color 120ms",
        "&:hover": onClick ? { borderColor: "primary.main" } : undefined,
      }}
    >
      <CardContent sx={{ p: 4, "&:last-child": { pb: 4 } }}>
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
        <Typography
          variant="h3"
          component="p"
          mt={1}
          color={tone ? `${tone}.main` : "text.primary"}
        >
          {value}
        </Typography>
        {sub && (
          <Typography variant="caption" color="text.secondary">
            {sub}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

export function StatusChip({ label, tone = "default", size = "small" }) {
  return (
    <Chip
      size={size}
      label={label}
      color={tone}
      variant={tone === "default" ? "outlined" : "filled"}
      sx={{ fontWeight: 600 }}
    />
  );
}

/** Filter pills with counts above a table. */
export function FilterChips({ options, value, onChange }) {
  return (
    <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
      {options.map((o) => (
        <Chip
          key={o.value}
          label={o.count != null ? `${o.label} · ${o.count}` : o.label}
          color={value === o.value ? "primary" : "default"}
          variant={value === o.value ? "filled" : "outlined"}
          onClick={() => onChange(o.value)}
        />
      ))}
    </Stack>
  );
}

export function EmptyState({ title, body, action }) {
  return (
    <Box textAlign="center" py={10} px={4}>
      <Typography variant="subtitle1" fontWeight={600}>
        {title}
      </Typography>
      {body && (
        <Typography
          variant="body2"
          color="text.secondary"
          mt={1}
          mx="auto"
          maxWidth={480}
        >
          {body}
        </Typography>
      )}
      {action && <Box mt={4}>{action}</Box>}
    </Box>
  );
}

export function Loading() {
  return (
    <Box display="flex" justifyContent="center" py={12}>
      <CircularProgress />
    </Box>
  );
}

/** Label / value rows. A row with `copy` gets a copy button. */
export function Facts({ rows, dense, compact, stacked }) {
  if (stacked) {
    return (
      <Box component="dl" sx={{ m: 0, display: "grid", rowGap: 3 }}>
        {rows.filter(Boolean).map(([label, value, copy]) => (
          <Box key={label}>
            <Typography component="dt" variant="caption" color="text.secondary">
              {label}
            </Typography>
            <Box
              component="dd"
              sx={{
                m: 0,
                display: "flex",
                alignItems: "center",
                gap: 1,
                minWidth: 0,
                overflowWrap: "anywhere",
              }}
            >
              <Typography variant="body2" component="span">
                {value ?? "—"}
              </Typography>
              {copy != null && <CopyButton value={copy} label={label} />}
            </Box>
          </Box>
        ))}
      </Box>
    );
  }
  return (
    <Box
      component="dl"
      sx={{
        m: 0,
        display: "grid",
        gridTemplateColumns: compact
          ? "auto 1fr"
          : { xs: "1fr", sm: "minmax(140px, 220px) 1fr" },
        columnGap: 4,
        rowGap: dense || compact ? 2 : 3,
      }}
    >
      {rows.filter(Boolean).map(([label, value, copy]) => (
        <React.Fragment key={label}>
          <Typography
            component="dt"
            variant="body2"
            color="text.secondary"
            sx={compact ? { whiteSpace: "nowrap" } : undefined}
          >
            {label}
          </Typography>
          <Box
            component="dd"
            sx={{
              m: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: compact ? "flex-end" : "flex-start",
              textAlign: compact ? "right" : "left",
              gap: 1,
              minWidth: 0,
              wordBreak: "break-word",
            }}
          >
            <Typography variant="body2" component="span">
              {value ?? "—"}
            </Typography>
            {copy != null && <CopyButton value={copy} label={label} />}
          </Box>
        </React.Fragment>
      ))}
    </Box>
  );
}

export function CopyButton({ value, label }) {
  const [done, setDone] = useState(false);
  return (
    <Tooltip
      title={done ? "Copied" : `Copy${label ? ` ${label.toLowerCase()}` : ""}`}
    >
      <IconButton
        size="small"
        aria-label={`Copy ${label ?? ""}`}
        onClick={async (e) => {
          e.stopPropagation();
          await navigator.clipboard.writeText(String(value));
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }}
      >
        {done ? <Check size={14} /> : <Copy size={14} />}
      </IconButton>
    </Tooltip>
  );
}

/** "⋯" menu for secondary actions. items: [{ label, onClick, icon?, danger?, disabled?, separated? (a line above it) }] */
export function MoreMenu({ items, label = "More actions", size = "medium" }) {
  const [anchor, setAnchor] = useState(null);
  const shown = items.filter(Boolean);
  if (shown.length === 0) return null;
  return (
    <>
      <Tooltip title={label}>
        <IconButton
          aria-label={label}
          size={size}
          onClick={(e) => {
            e.stopPropagation();
            setAnchor(e.currentTarget);
          }}
        >
          <MoreHorizontal size={18} />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        onClick={(e) => e.stopPropagation()}
      >
        {shown.flatMap((it, i) => [
          it.separated && i > 0 ? <Divider key={`d-${it.label}`} /> : null,
          <MenuItem
            key={it.label}
            disabled={it.disabled}
            onClick={() => {
              setAnchor(null);
              it.onClick();
            }}
            sx={it.danger ? { color: "error.main" } : undefined}
          >
            {it.icon && (
              <ListItemIcon
                sx={it.danger ? { color: "error.main" } : undefined}
              >
                {it.icon}
              </ListItemIcon>
            )}
            <ListItemText>{it.label}</ListItemText>
          </MenuItem>,
        ])}
      </Menu>
    </>
  );
}

// ── Dates ───────────────────────────────────────────────────────────────────

const isValidDate = (d) => d instanceof Date && !Number.isNaN(d.getTime());

/**
 * A date, typed (MM/DD/YYYY) or picked from the calendar, which closes as soon
 * as a day is chosen. value/onChange use Date or null.
 */
export function DateField({
  label,
  value,
  onChange,
  helperText,
  error,
  minDate,
  maxDate,
  required,
  disablePast,
}) {
  return (
    <DatePicker
      label={label}
      value={value ?? null}
      onChange={(v) => onChange(isValidDate(v) ? v : null)}
      minDate={minDate}
      maxDate={maxDate}
      disablePast={disablePast}
      format="MM/dd/yyyy"
      slotProps={{
        textField: { fullWidth: true, required, helperText, error: !!error },
        field: { clearable: !required },
      }}
    />
  );
}

/** "YYYY-MM" string ⇄ month picker. */
export function MonthField({
  label,
  value,
  onChange,
  helperText,
  error,
  minMonth,
  required,
  disabled,
}) {
  const toDate = (m) =>
    m && /^\d{4}-\d{2}$/.test(m)
      ? new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1)
      : null;
  const toMonth = (d) =>
    isValidDate(d)
      ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
      : "";
  return (
    <DatePicker
      label={label}
      views={["year", "month"]}
      openTo="month"
      value={toDate(value)}
      onChange={(d) => onChange(toMonth(d))}
      minDate={toDate(minMonth) ?? undefined}
      disabled={disabled}
      format="MMMM yyyy"
      slotProps={{
        textField: { fullWidth: true, required, helperText, error: !!error },
        field: { clearable: !required },
      }}
    />
  );
}

export const monthLabel = (m) => {
  if (!m || !/^\d{4}-\d{2}$/.test(m)) return m ?? "—";
  return new Date(
    Number(m.slice(0, 4)),
    Number(m.slice(5, 7)) - 1,
    1
  ).toLocaleDateString("en-US", { month: "long", year: "numeric" });
};
export const dateLabel = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "—";
export const dateTimeLabel = (d) =>
  d
    ? new Date(d).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";
export const startOfDay = (d) =>
  d ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0) : null;
export const endOfDay = (d) =>
  d
    ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999)
    : null;

// ── Dialogs ─────────────────────────────────────────────────────────────────

/**
 * Confirm an action. Says what will happen (body), optionally asks for the
 * audit-log reason, and runs onConfirm(reason). Errors stay in the dialog.
 * Clicking outside doesn't close it while something has been typed.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = "Confirm",
  danger,
  reason = true,
  reasonLabel,
  children,
  canConfirm = true,
  onConfirm,
  onClose,
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (open) {
      setText("");
      setError(null);
      setBusy(false);
    }
  }, [open]);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(text.trim());
    } catch (e) {
      setError(errText(e));
      setBusy(false);
    }
  };
  const reasonOk = !reason || text.trim().length >= 3;
  return (
    <Dialog
      open={open}
      onClose={(_, why) => {
        if (busy) return;
        if (why === "backdropClick" && text.trim()) return;
        onClose();
      }}
      maxWidth="sm"
      fullWidth
    >
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={4} mt={1}>
          {body &&
            (typeof body === "string" ? (
              <Typography variant="body2">{body}</Typography>
            ) : (
              body
            ))}
          {children}
          {reason && (
            <TextField
              label={reasonLabel ?? "Reason"}
              helperText="Saved to the audit log with your name. At least 3 characters."
              multiline
              minRows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              autoFocus
            />
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 6, pb: 4 }}>
        <Button onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color={danger ? "error" : "primary"}
          onClick={run}
          disabled={busy || !reasonOk || !canConfirm}
        >
          {busy ? <CircularProgress size={18} color="inherit" /> : confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Warn before leaving the page with unsaved changes (reload, close tab, external link). */
export function useUnsavedChangesWarning(dirty) {
  useEffect(() => {
    if (!dirty) return undefined;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
}

/** A page-level message that can be dismissed. */
export function Notice({ notice, onClose }) {
  if (!notice) return null;
  return (
    <Alert severity={notice.tone ?? "success"} onClose={onClose} sx={{ mb: 6 }}>
      {notice.text}
    </Alert>
  );
}
