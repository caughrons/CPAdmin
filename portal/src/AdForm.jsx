// The sponsor's ad: an uploaded image or an ad tag, plus where it goes when
// tapped. Used when booking and, if the ad comes later, on the sponsorship's
// page.
import React, { useState } from "react";
import { Box, CircularProgress, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { call } from "./firebase";
import { errText } from "./ui";

export const AD_SIZES = { community_sponsor: [320, 100], community_ads: [300, 250] };
const MAX_IMAGE_BYTES = 150 * 1024;

export const emptyAd = () => ({ format: "image", imageUrl: null, altText: "", tag: "", clickUrl: "" });

export const validUrl = (u) => {
  try {
    const x = new URL(String(u ?? "").trim());
    return x.protocol === "https:" && x.hostname.includes(".");
  } catch {
    return false;
  }
};

/** Whether the ad is complete enough to send. */
export const adOk = (ad) =>
  validUrl(ad.clickUrl) && (ad.format === "tag" ? ad.tag.trim().length > 0 : !!ad.imageUrl && ad.altText.trim().length > 0);

/** The ad as the functions expect it. */
export const creativeFrom = (ad) =>
  ad.format === "tag"
    ? { format: "tag", tag: ad.tag, clickUrl: ad.clickUrl.trim() }
    : { format: "image", imageUrl: ad.imageUrl, altText: ad.altText.trim(), clickUrl: ad.clickUrl.trim() };

/** Checks an ad image is a standard size (1× or 2×), PNG/JPG/GIF, 150 KB or less. */
async function checkAdImage(file, [w, h]) {
  if (!["image/png", "image/jpeg", "image/gif"].includes(file.type)) throw new Error("Use a PNG, JPG or GIF image.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error(`That image is ${Math.round(file.size / 1024)} KB. It must be 150 KB or smaller.`);
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Couldn't read that image."));
      i.src = url;
    });
    const ok = (img.naturalWidth === w && img.naturalHeight === h) || (img.naturalWidth === w * 2 && img.naturalHeight === h * 2);
    if (!ok) throw new Error(`That image is ${img.naturalWidth}×${img.naturalHeight}. It must be exactly ${w}×${h} (or ${w * 2}×${h * 2}).`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Sent through a function (uploadAdCreative), which checks it again and stores it.
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("Couldn't read that image."));
    r.readAsDataURL(file);
  });
}

/**
 * The ad fields. `ad` / `setAd` hold the value; `onError` shows an upload
 * problem; `onUploading` reports when an upload is in progress.
 */
export function AdFields({ type, ad, setAd, onError, onUploading }) {
  const [w, h] = AD_SIZES[type] ?? AD_SIZES.community_ads;
  const [uploading, setUploading] = useState(false);
  const [touchedUrl, setTouchedUrl] = useState(false);
  const set = (k) => (e) => setAd((x) => ({ ...x, [k]: e.target.value }));
  const urlOk = validUrl(ad.clickUrl);

  const upload = async (file) => {
    if (!file) return;
    onError?.(null);
    setUploading(true);
    onUploading?.(true);
    try {
      await checkAdImage(file, [w, h]);
      const { url } = await call("uploadAdCreative", { type, dataBase64: await fileToBase64(file) });
      setAd((x) => ({ ...x, imageUrl: url }));
    } catch (e) {
      onError?.(errText(e));
    } finally {
      setUploading(false);
      onUploading?.(false);
    }
  };

  return (
    <Stack spacing={3}>
      <ToggleButtonGroup exclusive value={ad.format} onChange={(_, v) => v && setAd((x) => ({ ...x, format: v }))} size="small" color="primary">
        <ToggleButton value="image">Upload an image</ToggleButton>
        <ToggleButton value="tag">Use an ad tag</ToggleButton>
      </ToggleButtonGroup>

      {ad.format === "image" ? (
        <>
          <Box component="label"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); upload(e.dataTransfer.files?.[0]); }}
            sx={{
              display: "block", border: "2px dashed", borderColor: ad.imageUrl ? "success.main" : "divider", borderRadius: 3, p: 3,
              textAlign: "center", cursor: "pointer", bgcolor: ad.imageUrl ? "#F1FAF3" : "#FAFBFD", "&:hover": { borderColor: "primary.main" },
            }}>
            <input hidden type="file" accept="image/jpeg,image/png,image/gif" onChange={(e) => upload(e.target.files?.[0])} />
            {uploading ? (
              <Stack alignItems="center" spacing={1}><CircularProgress size={24} /><Typography variant="body2">Checking and uploading…</Typography></Stack>
            ) : (
              <>
                <Typography fontWeight={600}>{ad.imageUrl ? "Image uploaded. Click to replace it." : "Click to choose an image, or drop it here"}</Typography>
                <Typography variant="body2" color="text.secondary" mt={0.5}>
                  Exactly {w}×{h} pixels (or {w * 2}×{h * 2} for sharper screens) · PNG, JPG or GIF · 150 KB or less
                </Typography>
              </>
            )}
          </Box>
          <TextField label="Describe the image" placeholder="e.g. Harbor Marine Supply: 20% off anchors this month" value={ad.altText} onChange={set("altText")}
            inputProps={{ maxLength: 120 }} helperText="Read aloud to people using a screen reader. Required." />
        </>
      ) : (
        <TextField label="Ad tag" value={ad.tag} onChange={set("tag")} multiline minRows={4}
          helperText="The HTML snippet from the sponsor's ad server (for example Google Campaign Manager 360). Use this if they track the ad on their side." />
      )}
      <TextField label="Where the ad goes when tapped" placeholder="https://" value={ad.clickUrl} onChange={set("clickUrl")} onBlur={() => setTouchedUrl(true)}
        error={touchedUrl && !urlOk}
        helperText={touchedUrl && !urlOk ? "Enter a full web address starting with https://" : "The sponsor's website or offer page. We check it in review."} />
    </Stack>
  );
}
