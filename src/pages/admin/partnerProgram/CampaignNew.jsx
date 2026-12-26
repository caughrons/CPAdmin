// New campaign sold by CruisaPalooza: a full page (it has up to 12 fields),
// in four sections, with a summary that stays in view. Errors show after a
// field is left or on Create; the button is never silently disabled.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  CircularProgress,
  Divider,
  FormControlLabel,
  Grid,
  InputAdornment,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { ImageUp } from "lucide-react";

import {
  checkAdImage,
  createCampaign,
  listPartnerCommunities,
  listPartners,
  money,
  uploadAdImage,
} from "@/services/partnerProgramAdmin";
import {
  ConfirmDialog,
  DateField,
  Facts,
  Loading,
  MonthField,
  PageHeader,
  Section,
  endOfDay,
  errText,
  monthLabel,
  dateLabel,
  startOfDay,
  useUnsavedChangesWarning,
} from "./ui";
import { useHelpPanelOpen } from "./help";
import { CATEGORY_SUGGESTIONS, PRODUCTS } from "./sponsorshipShared";

const EMPTY = {
  type: "",
  communityId: "",
  sponsorMonth: "",
  bookedImpressions: "",
  dailyMax: "",
  startAt: null,
  endAt: null,
  seller: "cp",
  gross: "",
  sponsorName: "",
  category: "",
  format: "image",
  imageUrl: "",
  altText: "",
  tag: "",
  clickUrl: "",
};

const digits = (s) => String(s ?? "").replace(/[^\d]/g, "");
const thousands = (s) =>
  digits(s) ? Number(digits(s)).toLocaleString("en-US") : "";
const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

function validate(f) {
  const e = {};
  if (!f.type) e.type = "Choose what was sold.";
  if (f.type && f.type !== "platform" && !f.communityId)
    e.communityId = "Choose the partner community.";
  if (f.type === "community_sponsor" && !f.sponsorMonth)
    e.sponsorMonth = "Choose the month.";
  if (f.type && f.type !== "community_sponsor") {
    const n = Number(digits(f.bookedImpressions));
    if (!n) e.bookedImpressions = "Enter how many impressions were sold.";
  }
  if (
    f.type === "community_ads" &&
    f.dailyMax &&
    Number(digits(f.dailyMax)) < 1
  )
    e.dailyMax = "Enter a whole number, or leave it empty.";
  if (f.type === "platform") {
    if (!f.startAt) e.startAt = "Choose the first day.";
    if (!f.endAt) e.endAt = "Choose the last day.";
    if (f.startAt && f.endAt && f.endAt < f.startAt)
      e.endAt = "The last day can't be before the first.";
  }
  const gross = Number(f.gross);
  if (!(gross > 0)) e.gross = "Enter what the sponsor paid, more than $0.";
  if (!f.sponsorName.trim())
    e.sponsorName = "Enter the sponsor's business name.";
  if (!f.category.trim()) e.category = "Enter a category.";
  else if (f.category.trim().length > 40)
    e.category = "Keep it to 40 characters.";
  if (f.format === "image") {
    if (!f.imageUrl) e.imageUrl = "Upload the ad image.";
    if (!f.altText.trim())
      e.altText = "Describe the image in a short sentence.";
  } else if (!f.tag.trim()) e.tag = "Paste the ad tag.";
  if (!/^https:\/\/[^\s.]+\.[^\s]+$/i.test(f.clickUrl.trim()))
    e.clickUrl = "Enter a full address starting with https://";
  return e;
}

/** The ad as it appears in the app: the label above, the creative at its real size. */
function AdPreview({ f }) {
  const [w, h] = PRODUCTS[f.type]?.size ?? [300, 250];
  return (
    <Box
      sx={{
        bgcolor: "grey.100",
        borderRadius: 2,
        p: 4,
        display: "inline-block",
      }}
    >
      <Typography
        variant="caption"
        color="text.secondary"
        display="block"
        textAlign="center"
        fontWeight={600}
        mb={1}
      >
        {f.type === "community_sponsor" ? "Community Sponsor" : "Sponsored"}
      </Typography>
      <Box
        sx={{
          width: w,
          height: h,
          bgcolor: "common.white",
          border: "1px dashed",
          borderColor: "grey.400",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {f.format === "image" && f.imageUrl ? (
          <img
            src={f.imageUrl}
            alt={f.altText}
            width={w}
            height={h}
            style={{ display: "block" }}
          />
        ) : (
          <Typography
            variant="caption"
            color="text.secondary"
            textAlign="center"
            px={2}
          >
            {f.format === "tag"
              ? "Ad tags render in the app, not here"
              : `${w}×${h}`}
          </Typography>
        )}
      </Box>
    </Box>
  );
}

function ProductPicker({ value, onChange, error }) {
  return (
    <RadioGroup value={value} onChange={(e) => onChange(e.target.value)}>
      <Grid container spacing={3}>
        {Object.entries(PRODUCTS).map(([k, p]) => (
          <Grid key={k} size={{ xs: 12, md: 4 }}>
            <Card
              variant="outlined"
              sx={{
                height: "100%",
                borderColor:
                  value === k
                    ? "primary.main"
                    : error
                    ? "error.main"
                    : undefined,
                borderWidth: value === k ? 2 : 1,
              }}
            >
              <CardActionArea
                onClick={() => onChange(k)}
                sx={{ height: "100%", alignItems: "flex-start" }}
              >
                <CardContent sx={{ p: 4 }}>
                  <FormControlLabel
                    value={k}
                    control={<Radio size="small" />}
                    label={<Typography fontWeight={600}>{p.long}</Typography>}
                    sx={{ m: 0 }}
                  />
                  <Typography variant="body2" color="text.secondary" mt={1}>
                    {p.description}
                  </Typography>
                </CardContent>
              </CardActionArea>
            </Card>
          </Grid>
        ))}
      </Grid>
      {error && (
        <Typography variant="caption" color="error" mt={2}>
          {error}
        </Typography>
      )}
    </RadioGroup>
  );
}

function CampaignNew() {
  const helpOpen = useHelpPanelOpen();
  const navigate = useNavigate();
  const [communities, setCommunities] = useState(null);
  const [founders, setFounders] = useState([]);
  const [f, setF] = useState(EMPTY);
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const topRef = useRef(null);

  useEffect(() => {
    Promise.all([listPartnerCommunities(), listPartners()])
      .then(([g, p]) => {
        setCommunities(g);
        setFounders(
          (p.partners ?? []).filter(
            (x) =>
              x.founding &&
              ["active", "winding_down"].includes(x.founding.status)
          )
        );
      })
      .catch((e) => setError(errText(e)));
  }, []);

  const dirty = useMemo(() => JSON.stringify(f) !== JSON.stringify(EMPTY), [f]);
  useUnsavedChangesWarning(dirty && !saving);
  const errors = useMemo(() => validate(f), [f]);
  const show = (k) => (touched[k] || submitted) && errors[k];
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const field = (k) => ({
    value: f[k],
    onChange: (e) => set(k, e.target.value),
    onBlur: () => setTouched((t) => ({ ...t, [k]: true })),
    error: !!show(k),
  });
  const [w, h] = PRODUCTS[f.type]?.size ?? [300, 250];

  const impressions = Number(digits(f.bookedImpressions)) || 0;
  const grossCents = Math.round(Number(f.gross || 0) * 100);
  const partnerShare =
    f.type === "platform"
      ? f.seller !== "cp"
        ? Math.floor(grossCents * 0.25)
        : 0
      : f.type
      ? Math.floor(grossCents * 0.2)
      : 0;
  const cpm =
    impressions > 0 && grossCents > 0
      ? grossCents / (impressions / 1000)
      : null;
  const communityName = communities?.find((c) => c.id === f.communityId)?.name;

  const onUpload = async (file) => {
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      await checkAdImage(file, [w, h]);
      set("imageUrl", await uploadAdImage(file, f.type || "platform"));
    } catch (e) {
      setUploadError(errText(e));
    } finally {
      setUploading(false);
    }
  };

  const create = async () => {
    setSubmitted(true);
    setError(null);
    if (Object.keys(errors).length > 0) {
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setSaving(true);
    try {
      const { campaignId } = await createCampaign({
        type: f.type,
        communityId: f.type !== "platform" ? f.communityId : undefined,
        sponsorMonth:
          f.type === "community_sponsor" ? f.sponsorMonth : undefined,
        bookedImpressions:
          f.type !== "community_sponsor" ? impressions : undefined,
        dailyMax:
          f.type === "community_ads" && digits(f.dailyMax)
            ? Number(digits(f.dailyMax))
            : undefined,
        grossCents,
        sellerPartnerId:
          f.type === "platform" && f.seller !== "cp" ? f.seller : undefined,
        startAt:
          f.type === "platform" ? startOfDay(f.startAt).getTime() : undefined,
        endAt: f.type === "platform" ? endOfDay(f.endAt).getTime() : undefined,
        sponsorName: f.sponsorName.trim(),
        category: f.category.trim().toLowerCase(),
        creative:
          f.format === "tag"
            ? { format: "tag", tag: f.tag, clickUrl: f.clickUrl.trim() }
            : {
                format: "image",
                imageUrl: f.imageUrl,
                altText: f.altText.trim(),
                clickUrl: f.clickUrl.trim(),
              },
      });
      navigate(`/partner-program/sponsorship/${campaignId}?created=1`, {
        replace: true,
      });
    } catch (e) {
      setError(errText(e));
      setSaving(false);
    }
  };

  const errorCount = submitted ? Object.keys(errors).length : 0;

  return (
    <React.Fragment>
      <Helmet title="New campaign" />
      <div ref={topRef} />
      <PageHeader
        help={
          f.type
            ? {
                platform: "new-platform",
                community_ads: "new-inhouse",
                community_sponsor: "new-cs",
              }[f.type]
            : "cpadmin-new"
        }
        title="New campaign"
        subtitle="For a campaign CruisaPalooza sold. Partners book their own through the partner portal. It's approved when you create it, and goes live once you link its Ad Manager line item."
        back={{ to: "/partner-program/sponsorship", label: "Sponsorship" }}
      />
      {errorCount > 0 && (
        <Alert severity="error" sx={{ mb: 6 }}>
          {errorCount === 1
            ? "One field needs attention"
            : `${errorCount} fields need attention`}{" "}
          before the campaign can be created.
        </Alert>
      )}
      {error && (
        <Alert severity="error" sx={{ mb: 6 }}>
          {error}
        </Alert>
      )}
      {!communities ? (
        <Loading />
      ) : (
        <Grid container spacing={6} alignItems="flex-start">
          <Grid size={{ xs: 12, lg: helpOpen ? 12 : 8 }}>
            <Section title="1. What was sold">
              <ProductPicker
                value={f.type}
                onChange={(v) =>
                  // A different ad size makes an uploaded image the wrong size.
                  setF((x) => ({
                    ...x,
                    type: v,
                    imageUrl:
                      String(PRODUCTS[x.type]?.size ?? [300, 250]) ===
                      String(PRODUCTS[v].size)
                        ? x.imageUrl
                        : "",
                  }))
                }
                error={show("type")}
              />
              {f.type && f.type !== "platform" && (
                <Grid container spacing={4} mt={4}>
                  <Grid size={{ xs: 12, md: 7 }}>
                    <TextField
                      select
                      fullWidth
                      label="Partner community"
                      {...field("communityId")}
                      helperText={
                        show("communityId") ||
                        (communities.length
                          ? "Content Partner communities only."
                          : "No Content Partner communities yet. Invite a partner first.")
                      }
                    >
                      {communities.map((c) => (
                        <MenuItem key={c.id} value={c.id}>
                          {c.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                  {f.type === "community_sponsor" && (
                    <Grid size={{ xs: 12, md: 5 }}>
                      <MonthField
                        label="Month"
                        value={f.sponsorMonth}
                        minMonth={thisMonth()}
                        onChange={(v) => {
                          set("sponsorMonth", v);
                          setTouched((t) => ({ ...t, sponsorMonth: true }));
                        }}
                        error={show("sponsorMonth")}
                        helperText={
                          show("sponsorMonth") ||
                          "The banner runs for the whole calendar month."
                        }
                      />
                    </Grid>
                  )}
                </Grid>
              )}
            </Section>

            <Section title="2. Sponsor">
              <Grid container spacing={4}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <TextField
                    fullWidth
                    label="Sponsor name"
                    {...field("sponsorName")}
                    inputProps={{ maxLength: 80 }}
                    helperText={
                      show("sponsorName") ||
                      "The business name, as it should appear in reports. Example: Annapolis Sailing School"
                    }
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Autocomplete
                    freeSolo
                    options={CATEGORY_SUGGESTIONS}
                    inputValue={f.category}
                    onInputChange={(_, v) => set("category", v)}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="Category"
                        onBlur={() =>
                          setTouched((t) => ({ ...t, category: true }))
                        }
                        error={!!show("category")}
                        helperText={
                          show("category") ||
                          "What the sponsor sells. Pick one or type your own. Used for reports and the blocklist."
                        }
                      />
                    )}
                  />
                </Grid>
              </Grid>
            </Section>

            {f.type && (
              <Section title="3. Delivery and price">
                <Grid container spacing={4}>
                  {f.type !== "community_sponsor" && (
                    <Grid size={{ xs: 12, md: 6 }}>
                      <TextField
                        fullWidth
                        label="Impressions sold"
                        {...field("bookedImpressions")}
                        value={thousands(f.bookedImpressions)}
                        onChange={(e) =>
                          set("bookedImpressions", digits(e.target.value))
                        }
                        inputProps={{ inputMode: "numeric" }}
                        helperText={
                          show("bookedImpressions") ||
                          "Times the ad is shown in total. The campaign completes when Ad Manager has delivered them."
                        }
                      />
                    </Grid>
                  )}
                  {f.type === "community_ads" && (
                    <Grid size={{ xs: 12, md: 6 }}>
                      <TextField
                        fullWidth
                        label="Daily maximum (optional)"
                        {...field("dailyMax")}
                        value={thousands(f.dailyMax)}
                        onChange={(e) =>
                          set("dailyMax", digits(e.target.value))
                        }
                        inputProps={{ inputMode: "numeric" }}
                        helperText={
                          show("dailyMax") ||
                          "Leave empty to deliver as fast as the community's traffic allows."
                        }
                      />
                    </Grid>
                  )}
                  {f.type === "platform" && (
                    <>
                      <Grid
                        size={{ xs: 12, md: 6 }}
                        sx={{ display: { xs: "none", md: "block" } }}
                      />
                      <Grid size={{ xs: 12, md: 6 }}>
                        <DateField
                          label="First day"
                          value={f.startAt}
                          onChange={(v) => {
                            set("startAt", v);
                            setTouched((t) => ({ ...t, startAt: true }));
                          }}
                          error={show("startAt")}
                          helperText={
                            show("startAt") ||
                            "Type it (MM/DD/YYYY) or pick it from the calendar."
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 6 }}>
                        <DateField
                          label="Last day"
                          value={f.endAt}
                          minDate={f.startAt ?? undefined}
                          onChange={(v) => {
                            set("endAt", v);
                            setTouched((t) => ({ ...t, endAt: true }));
                          }}
                          error={show("endAt")}
                          helperText={
                            show("endAt") ||
                            "Delivery is spread evenly through this day."
                          }
                        />
                      </Grid>
                    </>
                  )}
                  <Grid size={{ xs: 12, md: 6 }}>
                    <TextField
                      fullWidth
                      label="Amount the sponsor paid"
                      {...field("gross")}
                      onChange={(e) =>
                        set("gross", e.target.value.replace(/[^\d.]/g, ""))
                      }
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">$</InputAdornment>
                        ),
                      }}
                      inputProps={{ inputMode: "decimal" }}
                      helperText={
                        show("gross") ||
                        "In US dollars, before any partner share. For a test campaign, use 1."
                      }
                    />
                  </Grid>
                  {f.type === "platform" && (
                    <Grid size={{ xs: 12, md: 6 }}>
                      <TextField
                        select
                        fullWidth
                        label="Sold by"
                        value={f.seller}
                        onChange={(e) => set("seller", e.target.value)}
                        helperText="A Founding Partner who made the sale earns 25% of it."
                      >
                        <MenuItem value="cp">CruisaPalooza</MenuItem>
                        {founders.map((p) => (
                          <MenuItem key={p.id} value={p.id}>
                            {p.displayName ?? (p.cpid ? `~${p.cpid}` : p.id)}{" "}
                            (Founding Partner)
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                  )}
                </Grid>
              </Section>
            )}

            <Section
              title="4. The ad"
              description={`A standard ${w}×${h} display ad: the same file the sponsor would give any website or app.`}
            >
              <ToggleButtonGroup
                exclusive
                size="small"
                value={f.format}
                onChange={(_, v) => v && set("format", v)}
                sx={{ mb: 4 }}
              >
                <ToggleButton value="image">Image</ToggleButton>
                <ToggleButton value="tag">Ad tag</ToggleButton>
              </ToggleButtonGroup>
              <Grid container spacing={6}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Stack spacing={4}>
                    {f.format === "image" ? (
                      <>
                        <Box>
                          <Button
                            component="label"
                            variant="outlined"
                            startIcon={
                              uploading ? (
                                <CircularProgress size={16} />
                              ) : (
                                <ImageUp size={16} />
                              )
                            }
                            disabled={uploading}
                          >
                            {f.imageUrl ? "Replace image" : "Upload image"}
                            <input
                              hidden
                              type="file"
                              accept="image/png,image/jpeg,image/gif"
                              onChange={(e) => {
                                onUpload(e.target.files?.[0]);
                                e.target.value = "";
                              }}
                            />
                          </Button>
                          <Typography
                            variant="caption"
                            color={
                              uploadError || show("imageUrl")
                                ? "error"
                                : "text.secondary"
                            }
                            display="block"
                            mt={1}
                          >
                            {uploadError ||
                              show("imageUrl") ||
                              `Exactly ${w}×${h}, or ${w * 2}×${
                                h * 2
                              } for sharp screens. PNG, JPG or GIF, 150 KB max.`}
                          </Typography>
                        </Box>
                        <TextField
                          fullWidth
                          label="Alt text"
                          {...field("altText")}
                          inputProps={{ maxLength: 120 }}
                          helperText={
                            show("altText") ||
                            "Read aloud by screen readers. Example: Annapolis Sailing School, learn to sail this spring"
                          }
                        />
                      </>
                    ) : (
                      <TextField
                        fullWidth
                        multiline
                        minRows={6}
                        label="Ad tag"
                        {...field("tag")}
                        inputProps={{ maxLength: 20000 }}
                        helperText={
                          show("tag") ||
                          "Paste the HTML or JavaScript tag from the sponsor's ad server, unchanged. They count impressions on their side too."
                        }
                      />
                    )}
                    <TextField
                      fullWidth
                      label="Landing page"
                      placeholder="https://"
                      {...field("clickUrl")}
                      helperText={
                        show("clickUrl") || "Where a tap on the ad goes."
                      }
                    />
                  </Stack>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Typography variant="body2" color="text.secondary" mb={2}>
                    Preview at actual size
                  </Typography>
                  <AdPreview f={f} />
                </Grid>
              </Grid>
            </Section>
          </Grid>

          <Grid
            size={{ xs: 12, lg: helpOpen ? 12 : 4 }}
            sx={{ position: { lg: "sticky" }, top: { lg: 88 } }}
          >
            <Card variant="outlined">
              <CardContent sx={{ p: 6 }}>
                <Typography variant="h6" mb={4}>
                  Summary
                </Typography>
                <Facts
                  compact
                  rows={[
                    ["Product", f.type ? PRODUCTS[f.type].long : "—"],
                    [
                      "Runs in",
                      f.type === "platform"
                        ? "Whole app"
                        : communityName ?? "—",
                    ],
                    f.type === "community_sponsor" && [
                      "Month",
                      f.sponsorMonth ? monthLabel(f.sponsorMonth) : "—",
                    ],
                    f.type === "platform" && [
                      "Dates",
                      f.startAt && f.endAt
                        ? `${dateLabel(f.startAt)} – ${dateLabel(f.endAt)}`
                        : "—",
                    ],
                    f.type &&
                      f.type !== "community_sponsor" && [
                        "Impressions",
                        impressions ? impressions.toLocaleString() : "—",
                      ],
                    ["Sponsor", f.sponsorName.trim() || "—"],
                  ]}
                />
                <Divider sx={{ my: 4 }} />
                <Facts
                  compact
                  rows={[
                    ["Sponsor paid", grossCents > 0 ? money(grossCents) : "—"],
                    cpm != null && [
                      "Works out to",
                      `${money(Math.round(cpm))} per 1,000`,
                    ],
                    f.type && [
                      "Partner share",
                      partnerShare > 0
                        ? money(partnerShare)
                        : f.type === "platform"
                        ? "None (sold by CruisaPalooza)"
                        : "—",
                    ],
                    grossCents > 0 && [
                      "CruisaPalooza keeps",
                      money(grossCents - partnerShare),
                    ],
                  ]}
                />
                <Button
                  variant="contained"
                  size="large"
                  fullWidth
                  sx={{ mt: 6 }}
                  onClick={create}
                  disabled={saving || uploading}
                >
                  {saving ? (
                    <CircularProgress size={22} color="inherit" />
                  ) : (
                    "Create campaign"
                  )}
                </Button>
                <Button
                  fullWidth
                  sx={{ mt: 2 }}
                  disabled={saving}
                  onClick={() =>
                    dirty
                      ? setLeaving(true)
                      : navigate("/partner-program/sponsorship")
                  }
                >
                  Cancel
                </Button>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  display="block"
                  mt={4}
                >
                  Next, the campaign's page shows the exact Ad Manager settings.
                  It goes live when you link the line item.
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}
      <ConfirmDialog
        open={leaving}
        title="Discard this campaign?"
        body="What you've entered won't be saved."
        confirmLabel="Discard"
        danger
        reason={false}
        onClose={() => setLeaving(false)}
        onConfirm={() => navigate("/partner-program/sponsorship")}
      />
    </React.Fragment>
  );
}

export default CampaignNew;
