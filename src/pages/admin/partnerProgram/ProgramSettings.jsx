// Program Settings: grouped fields with their effect spelled out, then a
// publish bar that shows what changed and when it takes effect. Each publish
// is a new version; the version history is below.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  FormControlLabel,
  Grid,
  InputAdornment,
  Radio,
  RadioGroup,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";

import {
  createConfigVersion,
  currentConfig,
  listConfigVersions,
} from "@/services/partnerProgramAdmin";
import {
  ConfirmDialog,
  DateField,
  Loading,
  MonthField,
  Notice,
  PageHeader,
  Section,
  StatusChip,
  dateLabel,
  dateTimeLabel,
  errText,
  monthLabel,
  startOfDay,
  useUnsavedChangesWarning,
} from "./ui";

// Same defaults as functions/src/partnerProgram/config.ts.
const DEFAULTS = {
  timezone: "America/Los_Angeles",
  programStartMonth: null,
  maxFoundingPartners: 5,
  agreement: { version: null, url: null },
  broadcast: { maxPerPartnerPerDay: 2, legacyPartnerBroadcastUntil: null },
  activePartner: {
    minBroadcastPostsPerWeek: 3,
    averagingWeeks: 4,
    warnAfterDaysNoPost: 14,
    inactiveAfterDaysBelowMin: 30,
  },
  contentAdShare: {
    enabled: false,
    rateBpsDuringFounding: 3000,
    rateBpsAfter: 5000,
    minPayoutCents: 2500,
    perViewerDailyCap: 50,
    minMembers: null,
  },
};

const TIMEZONES = (() => {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return [
      "America/Los_Angeles",
      "America/Denver",
      "America/Chicago",
      "America/New_York",
      "UTC",
    ];
  }
})();

const pad = (n) => String(n).padStart(2, "0");
const newVersionId = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(
    d.getHours()
  )}${pad(d.getMinutes())}`;
const asDate = (v) => (v ? (v.toDate ? v.toDate() : new Date(v)) : null);

/** The form's fields, from a config. */
function toForm(cur) {
  return {
    agreementVersion: cur.agreement?.version ?? "",
    agreementUrl: cur.agreement?.url ?? "",
    programStartMonth: cur.programStartMonth ?? "",
    timezone: cur.timezone ?? DEFAULTS.timezone,
    maxPerPartnerPerDay: String(cur.broadcast?.maxPerPartnerPerDay ?? 2),
    legacyUntil: asDate(cur.broadcast?.legacyPartnerBroadcastUntil),
    minPerWeek: String(cur.activePartner?.minBroadcastPostsPerWeek ?? 3),
    warnDays: String(cur.activePartner?.warnAfterDaysNoPost ?? 14),
    inactiveDays: String(cur.activePartner?.inactiveAfterDaysBelowMin ?? 30),
    ytNoVideo:
      cur.youtube?.noVideoAlertDays != null
        ? String(cur.youtube.noVideoAlertDays)
        : "",
    ytDrop:
      cur.youtube?.viewsDropAlertPct != null
        ? String(cur.youtube.viewsDropAlertPct)
        : "",
    adsEnabled: cur.contentAdShare?.enabled === true,
    adsRateDuring: String(
      (cur.contentAdShare?.rateBpsDuringFounding ?? 3000) / 100
    ),
    adsRateAfter: String((cur.contentAdShare?.rateBpsAfter ?? 5000) / 100),
    adsMinPayout: String((cur.contentAdShare?.minPayoutCents ?? 2500) / 100),
    adsViewerCap: String(cur.contentAdShare?.perViewerDailyCap ?? 50),
    adsMinMembers:
      cur.contentAdShare?.minMembers != null
        ? String(cur.contentAdShare.minMembers)
        : "",
  };
}

const FIELDS = [
  ["agreementVersion", "Agreement version", (v) => v || "None"],
  ["agreementUrl", "Agreement address", (v) => v || "None"],
  [
    "programStartMonth",
    "Program month 1",
    (v) => (v ? monthLabel(v) : "Not started"),
  ],
  ["timezone", "Program timezone", (v) => v],
  ["maxPerPartnerPerDay", "Posts to everyone per day", (v) => v],
  [
    "legacyUntil",
    "Older app builds stop posting to everyone",
    (v) => (v ? dateLabel(v) : "Not set"),
  ],
  ["minPerWeek", "Minimum posts a week", (v) => v],
  ["warnDays", "Alert after days without a post", (v) => v],
  ["inactiveDays", "Inactive after days below minimum", (v) => v],
  ["ytNoVideo", "Alert after days without a video", (v) => v || "Off"],
  ["ytDrop", "Alert when weekly views drop by", (v) => (v ? `${v}%` : "Off")],
  ["adsEnabled", "Community ad earnings", (v) => (v ? "On" : "Off")],
  ["adsRateDuring", "Ad share during the founding program", (v) => `${v}%`],
  ["adsRateAfter", "Ad share after graduation", (v) => `${v}%`],
  ["adsMinPayout", "Ad share payout minimum", (v) => `$${v}`],
  ["adsViewerCap", "Counted ads per viewer per day", (v) => v],
  ["adsMinMembers", "Members needed to earn", (v) => v || "No minimum"],
];
const same = (a, b) =>
  a instanceof Date || b instanceof Date
    ? (a?.getTime?.() ?? null) === (b?.getTime?.() ?? null)
    : String(a ?? "") === String(b ?? "");

function validate(f) {
  const e = {};
  if (f.agreementVersion && !f.agreementUrl.trim())
    e.agreementUrl = "Add the address partners read the agreement at.";
  if (f.agreementUrl && !/^https:\/\//.test(f.agreementUrl.trim()))
    e.agreementUrl = "Start with https://";
  const int = (k, min, label) => {
    const n = Number(f[k]);
    if (f[k] === "" || !Number.isInteger(n) || n < min)
      e[k] = `${label} must be a whole number of at least ${min}.`;
  };
  int("maxPerPartnerPerDay", 0, "It");
  int("minPerWeek", 0, "It");
  int("warnDays", 1, "It");
  int("inactiveDays", 1, "It");
  if (
    f.ytNoVideo !== "" &&
    !(Number.isInteger(Number(f.ytNoVideo)) && Number(f.ytNoVideo) >= 1)
  )
    e.ytNoVideo = "A whole number of days, or empty for no alert.";
  if (f.ytDrop !== "" && !(Number(f.ytDrop) > 0 && Number(f.ytDrop) <= 100))
    e.ytDrop = "A percentage from 1 to 100, or empty for no alert.";
  const pctField = (k) => {
    const n = Number(f[k]);
    if (f[k] === "" || !(n >= 0 && n <= 100))
      e[k] = "A percentage from 0 to 100.";
  };
  pctField("adsRateDuring");
  pctField("adsRateAfter");
  if (f.adsMinPayout === "" || !(Number(f.adsMinPayout) >= 0))
    e.adsMinPayout = "A dollar amount, 0 or more.";
  int("adsViewerCap", 1, "It");
  if (
    f.adsMinMembers !== "" &&
    !(Number.isInteger(Number(f.adsMinMembers)) && Number(f.adsMinMembers) >= 1)
  )
    e.adsMinMembers = "A whole number, or empty for no minimum.";
  if (!TIMEZONES.includes(f.timezone))
    e.timezone = "Choose a timezone from the list.";
  return e;
}

function ProgramSettings() {
  const [versions, setVersions] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(null);
  const [base, setBase] = useState(null);
  const [when, setWhen] = useState("now");
  const [effectiveDate, setEffectiveDate] = useState(null);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const v = await listConfigVersions();
      setVersions(v);
      const f = toForm({ ...DEFAULTS, ...(currentConfig(v) ?? {}) });
      setForm(f);
      setBase(f);
      setWhen("now");
      setEffectiveDate(null);
    } catch (e) {
      setError(errText(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const current = useMemo(
    () => (versions ? currentConfig(versions) : null),
    [versions]
  );
  const scheduled = useMemo(
    () =>
      (versions ?? []).filter((v) => v.activeFrom && v.activeFrom > new Date()),
    [versions]
  );
  const changes = useMemo(
    () => (form && base ? FIELDS.filter(([k]) => !same(form[k], base[k])) : []),
    [form, base]
  );
  const errors = useMemo(() => (form ? validate(form) : {}), [form]);
  useUnsavedChangesWarning(changes.length > 0);

  const set = (k) => (e) =>
    setForm((f) => ({ ...f, [k]: e?.target ? e.target.value : e }));
  const num = (k, label, helper, extra = {}) => (
    <TextField
      fullWidth
      label={label}
      value={form[k]}
      onChange={(e) =>
        setForm((f) => ({ ...f, [k]: e.target.value.replace(/[^\d.]/g, "") }))
      }
      inputProps={{ inputMode: "numeric" }}
      error={!!errors[k]}
      helperText={errors[k] || helper}
      {...extra}
    />
  );

  const activeFrom = when === "now" ? new Date() : startOfDay(effectiveDate);
  const publish = async () => {
    const f = form;
    await createConfigVersion(
      newVersionId(),
      current ?? DEFAULTS,
      {
        timezone: f.timezone,
        programStartMonth: f.programStartMonth || null,
        agreement: {
          version: f.agreementVersion.trim() || null,
          url: f.agreementUrl.trim() || null,
        },
        broadcast: {
          maxPerPartnerPerDay: Number(f.maxPerPartnerPerDay),
          legacyPartnerBroadcastUntil: f.legacyUntil ?? null,
        },
        activePartner: {
          minBroadcastPostsPerWeek: Number(f.minPerWeek),
          averagingWeeks: 4,
          warnAfterDaysNoPost: Number(f.warnDays),
          inactiveAfterDaysBelowMin: Number(f.inactiveDays),
        },
        youtube: {
          noVideoAlertDays: f.ytNoVideo === "" ? null : Number(f.ytNoVideo),
          viewsDropAlertPct: f.ytDrop === "" ? null : Number(f.ytDrop),
        },
        contentAdShare: {
          enabled: f.adsEnabled === true,
          rateBpsDuringFounding: Math.round(Number(f.adsRateDuring) * 100),
          rateBpsAfter: Math.round(Number(f.adsRateAfter) * 100),
          minPayoutCents: Math.round(Number(f.adsMinPayout) * 100),
          perViewerDailyCap: Number(f.adsViewerCap),
          minMembers: f.adsMinMembers === "" ? null : Number(f.adsMinMembers),
        },
      },
      activeFrom
    );
    setConfirming(false);
    setNotice({
      text:
        when === "now"
          ? "Published. The new settings are in effect now (functions pick them up within 5 minutes)."
          : `Scheduled for ${dateLabel(activeFrom)}.`,
    });
    await load();
  };

  return (
    <React.Fragment>
      <Helmet title="Program Settings" />
      <PageHeader
        help={{ doc: "payments", section: "setup" }}
        title="Program Settings"
        subtitle="Each publish saves a new version, so the history stays intact. The newest version whose start has passed is in effect."
      />
      {error && (
        <Alert severity="error" sx={{ mb: 6 }}>
          {error}
        </Alert>
      )}
      <Notice notice={notice} onClose={() => setNotice(null)} />
      {!form ? (
        <Loading />
      ) : (
        <>
          <Alert severity="info" sx={{ mb: 6 }}>
            In effect:{" "}
            {current
              ? `version ${current.id}, since ${dateTimeLabel(
                  current.activeFrom
                )}`
              : "the defaults (no version published yet)"}
            .
            {scheduled.length > 0 &&
              ` Scheduled: ${scheduled
                .map((v) => `${v.id} on ${dateLabel(v.activeFrom)}`)
                .join(", ")}.`}
          </Alert>

          <Section
            title="Partner agreement"
            description="Partners must accept the current version before partner features work. Changing the version asks every partner to accept again the next time they open the app."
          >
            <Grid container spacing={4}>
              <Grid size={{ xs: 12, md: 4 }}>
                <TextField
                  fullWidth
                  label="Version"
                  value={form.agreementVersion}
                  onChange={set("agreementVersion")}
                  placeholder="e.g. 1"
                  helperText="Any label. Change it when the terms change."
                />
              </Grid>
              <Grid size={{ xs: 12, md: 8 }}>
                <TextField
                  fullWidth
                  label="Address"
                  value={form.agreementUrl}
                  onChange={set("agreementUrl")}
                  placeholder="https://"
                  error={!!errors.agreementUrl}
                  helperText={
                    errors.agreementUrl || "Where partners read the agreement."
                  }
                />
              </Grid>
            </Grid>
          </Section>

          <Section
            title="Program schedule"
            description="Month 1 starts the Founding Growth Program: the founders' pool, milestones and the 36-month growth period count from it. Earlier months can still close for partner earnings only."
          >
            <Grid container spacing={4}>
              <Grid size={{ xs: 12, md: 6 }}>
                <MonthField
                  label="Program month 1"
                  value={form.programStartMonth}
                  onChange={(v) =>
                    setForm((f) => ({ ...f, programStartMonth: v }))
                  }
                  helperText="Leave empty until the program starts. After it's set, a founding seat can only be refilled as a replacement."
                />
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <Autocomplete
                  options={TIMEZONES}
                  value={form.timezone}
                  onChange={(_, v) =>
                    setForm((f) => ({ ...f, timezone: v ?? "" }))
                  }
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Program timezone"
                      error={!!errors.timezone}
                      helperText={
                        errors.timezone ||
                        "Use the AdMob account's reporting timezone, so months line up with AdMob's."
                      }
                    />
                  )}
                />
              </Grid>
            </Grid>
          </Section>

          <Section
            title="Posting to everyone"
            description="Partners can send a limited number of posts to every user's feed each day. Other posts go to their community only."
          >
            <Grid container spacing={4}>
              <Grid size={{ xs: 12, md: 6 }}>
                {num(
                  "maxPerPartnerPerDay",
                  "Posts to everyone per day",
                  "Per partner, per day in the program timezone."
                )}
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <DateField
                  label="Older app builds stop posting to everyone on (optional)"
                  value={form.legacyUntil}
                  onChange={(v) => setForm((f) => ({ ...f, legacyUntil: v }))}
                  helperText="Builds without the post-to-everyone switch send partner posts to everyone until this day. Set it once partners have updated."
                />
              </Grid>
            </Grid>
          </Section>

          <Section
            title="Active partner rules"
            description="Checked daily. An inactive partner's in-house sponsor ads pause until they're active again."
          >
            <Grid container spacing={4}>
              <Grid size={{ xs: 12, md: 4 }}>
                {num(
                  "minPerWeek",
                  "Minimum posts a week",
                  "Posts to everyone, averaged over 4 weeks."
                )}
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                {num(
                  "warnDays",
                  "Alert after days without a post",
                  "Adds a Program Alert.",
                  {
                    InputProps: {
                      endAdornment: (
                        <InputAdornment position="end">days</InputAdornment>
                      ),
                    },
                  }
                )}
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                {num(
                  "inactiveDays",
                  "Inactive after days below the minimum",
                  "The partner is then set inactive automatically.",
                  {
                    InputProps: {
                      endAdornment: (
                        <InputAdornment position="end">days</InputAdornment>
                      ),
                    },
                  }
                )}
              </Grid>
            </Grid>
          </Section>

          <Section
            title="Community ad earnings"
            description="Content Partners earn a share of the AdMob ads shown in their own community feed, once they meet the minimum posts a week above. Paid at the monthly close, out of CruisaPalooza's share; the founders' pool and reserve don't change. Seated founders don't earn this until they graduate."
          >
            <FormControlLabel
              sx={{ mb: 4 }}
              control={
                <Switch
                  checked={form.adsEnabled}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, adsEnabled: e.target.checked }))
                  }
                />
              }
              label={
                form.adsEnabled
                  ? "On: ads in partner community feeds are counted and paid"
                  : "Off: nothing is counted or paid"
              }
            />
            <Grid container spacing={4}>
              <Grid size={{ xs: 12, md: 4 }}>
                {num(
                  "adsRateDuring",
                  "Share during the founding program",
                  "Of the ads' value. While founders and the reserve take 50% of ad revenue, more than 50% costs CruisaPalooza more than those ads earn; the monthly close refuses it.",
                  {
                    InputProps: {
                      endAdornment: (
                        <InputAdornment position="end">%</InputAdornment>
                      ),
                    },
                  }
                )}
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                {num(
                  "adsRateAfter",
                  "Share after the founders graduate",
                  "Applies from the first close after the founding program graduates.",
                  {
                    InputProps: {
                      endAdornment: (
                        <InputAdornment position="end">%</InputAdornment>
                      ),
                    },
                  }
                )}
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                {num(
                  "adsMinPayout",
                  "Payout minimum",
                  "Smaller balances carry to the next month.",
                  {
                    InputProps: {
                      startAdornment: (
                        <InputAdornment position="start">$</InputAdornment>
                      ),
                    },
                  }
                )}
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                {num(
                  "adsViewerCap",
                  "Counted ads per viewer per day",
                  "Per community. Limits what one member can add."
                )}
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                {num(
                  "adsMinMembers",
                  "Members needed to earn (optional)",
                  "Empty: no minimum, the posting threshold alone decides."
                )}
              </Grid>
            </Grid>
          </Section>

          <Section
            title="YouTube alerts"
            description="Optional alerts from the daily YouTube check. Leave a field empty to turn that alert off."
          >
            <Grid container spacing={4}>
              <Grid size={{ xs: 12, md: 6 }}>
                {num(
                  "ytNoVideo",
                  "Alert after days without a new video",
                  "Empty: no alert.",
                  {
                    InputProps: {
                      endAdornment: (
                        <InputAdornment position="end">days</InputAdornment>
                      ),
                    },
                  }
                )}
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                {num(
                  "ytDrop",
                  "Alert when weekly views drop by",
                  "Checked on Mondays, week over week. Empty: no alert.",
                  {
                    InputProps: {
                      endAdornment: (
                        <InputAdornment position="end">%</InputAdornment>
                      ),
                    },
                  }
                )}
              </Grid>
            </Grid>
          </Section>

          <Card
            variant="outlined"
            sx={{
              position: "sticky",
              bottom: 16,
              zIndex: 2,
              mb: 6,
              borderColor: changes.length ? "primary.main" : undefined,
              boxShadow: changes.length ? 6 : 0,
            }}
          >
            <CardContent sx={{ p: 4, "&:last-child": { pb: 4 } }}>
              <Stack
                direction={{ xs: "column", md: "row" }}
                spacing={4}
                alignItems={{ md: "center" }}
                justifyContent="space-between"
              >
                <Box>
                  <Typography fontWeight={600}>
                    {changes.length === 0
                      ? "No changes"
                      : `${changes.length} change${
                          changes.length > 1 ? "s" : ""
                        } not published`}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {changes.length
                      ? changes.map(([, label]) => label).join(", ")
                      : "Edit a field above to publish a new version."}
                  </Typography>
                </Box>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={3}
                  alignItems={{ sm: "center" }}
                >
                  <RadioGroup
                    row
                    value={when}
                    onChange={(e) => setWhen(e.target.value)}
                  >
                    <FormControlLabel
                      value="now"
                      control={<Radio size="small" />}
                      label="Takes effect now"
                    />
                    <FormControlLabel
                      value="later"
                      control={<Radio size="small" />}
                      label="On a date"
                    />
                  </RadioGroup>
                  {when === "later" && (
                    <Box width={200}>
                      <DateField
                        label="Date"
                        value={effectiveDate}
                        onChange={setEffectiveDate}
                        disablePast
                      />
                    </Box>
                  )}
                  <Button
                    onClick={() => setForm(base)}
                    disabled={changes.length === 0}
                  >
                    Discard
                  </Button>
                  <Button
                    variant="contained"
                    disabled={
                      changes.length === 0 ||
                      Object.keys(errors).length > 0 ||
                      (when === "later" && !effectiveDate)
                    }
                    onClick={() => setConfirming(true)}
                  >
                    Publish
                  </Button>
                </Stack>
              </Stack>
              {changes.length > 0 && Object.keys(errors).length > 0 && (
                <Typography
                  variant="caption"
                  color="error"
                  display="block"
                  mt={2}
                >
                  Fix the highlighted fields to publish.
                </Typography>
              )}
            </CardContent>
          </Card>

          <Section title="Version history">
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Version</TableCell>
                  <TableCell>Takes effect</TableCell>
                  <TableCell>Agreement</TableCell>
                  <TableCell>Month 1</TableCell>
                  <TableCell align="right">Posts a day</TableCell>
                  <TableCell align="right">Minimum a week</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(versions ?? []).map((v) => (
                  <TableRow key={v.id}>
                    <TableCell>
                      <Stack direction="row" spacing={2} alignItems="center">
                        <span>{v.id}</span>
                        {v.id === current?.id && (
                          <StatusChip label="In effect" tone="success" />
                        )}
                        {v.activeFrom > new Date() && (
                          <StatusChip label="Scheduled" tone="info" />
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell>{dateTimeLabel(v.activeFrom)}</TableCell>
                    <TableCell>{v.agreement?.version ?? "—"}</TableCell>
                    <TableCell>
                      {v.programStartMonth
                        ? monthLabel(v.programStartMonth)
                        : "—"}
                    </TableCell>
                    <TableCell align="right">
                      {v.broadcast?.maxPerPartnerPerDay ?? "—"}
                    </TableCell>
                    <TableCell align="right">
                      {v.activePartner?.minBroadcastPostsPerWeek ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>
        </>
      )}

      <ConfirmDialog
        open={confirming}
        title={
          when === "now"
            ? "Publish these settings now?"
            : `Schedule these settings for ${dateLabel(activeFrom)}?`
        }
        confirmLabel={when === "now" ? "Publish" : "Schedule"}
        reason={false}
        onClose={() => setConfirming(false)}
        onConfirm={publish}
        body={
          <Stack spacing={3}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Setting</TableCell>
                  <TableCell>Now</TableCell>
                  <TableCell>New</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {changes.map(([k, label, fmt]) => (
                  <TableRow key={k}>
                    <TableCell>{label}</TableCell>
                    <TableCell>{fmt(base[k])}</TableCell>
                    <TableCell>
                      <b>{fmt(form[k])}</b>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {changes.some(([k]) => k === "agreementVersion") && (
              <Alert severity="warning">
                Every partner will be asked to accept the agreement again.
              </Alert>
            )}
            {changes.some(([k]) => k === "programStartMonth") &&
              form.programStartMonth && (
                <Alert severity="warning">
                  Founding seats can then only be refilled as replacements, and
                  the founders' pool starts from{" "}
                  {monthLabel(form.programStartMonth)}.
                </Alert>
              )}
          </Stack>
        }
      />
    </React.Fragment>
  );
}

export default ProgramSettings;
