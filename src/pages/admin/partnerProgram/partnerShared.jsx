// Partner dialogs and labels shared by the Partners list and a partner's page.

import React, { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";

import {
  erasePartner,
  seatFounder,
  updatePartnerStatus,
  upsertPartner,
} from "@/services/partnerProgramAdmin";
import { ConfirmDialog, dateTimeLabel, errText } from "./ui";

/** "Invite sent Dec 21, 2:00 PM (2 times)" for an invited partner. */
export const inviteSentText = (p) => {
  const at = p?.invite?.sentAt ?? p?.createdAt;
  const n = p?.invite?.sentCount ?? 1;
  return `Invite sent ${at ? dateTimeLabel(at) : "(date unknown)"}${
    n > 1 ? ` (${n} times)` : ""
  }`;
};

export const partnerName = (p) =>
  p?.displayName ?? (p?.cpid ? `~${p.cpid}` : p?.id ?? "");

export const STATUS = {
  invited: {
    label: "Invite pending",
    tone: "info",
    hint: "Hasn't accepted the agreement in the app yet",
  },
  active: { label: "Active", tone: "success" },
  inactive: {
    label: "Inactive",
    tone: "warning",
    hint: "Below the posting minimum; in-house ads paused",
  },
  removed: { label: "Removed", tone: "error" },
};

export const FOUNDING = {
  active: "Founding Partner",
  winding_down: "Founding Partner (winding down)",
  graduated: "Founding Partner (graduated)",
  removed: "Founding seat removed",
};

export const typeLabel = (p) =>
  p.founding
    ? `${FOUNDING[p.founding.status] ?? "Founding"} · seat ${p.founding.seat}`
    : "Content Partner";

/** Status actions that make sense for a partner right now, in menu order. */
export function statusActions(p) {
  const f = p.founding;
  const out = [];
  if (p.status === "active") out.push("set_inactive");
  if (p.status === "inactive") out.push("reactivate");
  if (f?.status === "active")
    out.push("start_founder_wind_down", "graduate_founder", "remove_founder");
  if (f?.status === "winding_down")
    out.push("graduate_founder", "remove_founder");
  if (p.status === "invited") out.push("resend_invite", "withdraw_invite");
  else if (p.status !== "removed") out.push("remove_partner");
  else out.push("reinvite");
  return out;
}

export const ACTIONS = {
  resend_invite: {
    label: "Resend invite",
    title: "Send the invitation again?",
    body: "They get the invitation email and push again, with the portal link. Nothing else changes.",
    noReason: true,
  },
  reinvite: {
    label: "Invite again",
    title: "Invite this partner again?",
    body: "They're sent a new invitation and show as Invited until they accept the agreement in the portal.",
    noReason: true,
  },
  withdraw_invite: {
    label: "Withdraw invite",
    title: "Withdraw this invitation?",
    body: "They're told the invitation was withdrawn (your reason stays in the audit log, not the email). You can invite them again later.",
    danger: true,
    serverAction: "remove_partner",
  },
  set_inactive: {
    label: "Set inactive",
    title: "Set this partner inactive?",
    body: "Their community's in-house sponsor ads pause until they're reactivated. They keep their badge and agreement.",
  },
  reactivate: {
    label: "Reactivate",
    title: "Reactivate this partner?",
    body: "Their community's in-house sponsor ads resume.",
  },
  start_founder_wind_down: {
    label: "Start founder wind-down",
    title: "Start this founder's wind-down?",
    body: "Their recurring share winds down over the next 3 closed months (100%, 75%, 50%), then stops. They keep the Founding Partner badge and bonuses already earned.",
  },
  graduate_founder: {
    label: "Mark founder graduated",
    title: "Mark this founder graduated?",
    body: "Their founding share ends now. They keep the Founding Partner badge and Content Partner benefits.",
  },
  remove_founder: {
    label: "Remove from founding seat",
    title: "Remove from the founding seat?",
    body: "Their recurring share winds down over 3 months (100%, 75%, 50%) and bonuses already earned are still paid. They lose the Founding Partner badge but stay a Content Partner. The seat can then be refilled.",
    danger: true,
  },
  remove_partner: {
    label: "Remove from the program",
    title: "Remove from the Partner Program?",
    body: "They lose the partner badge and role. A founder's share winds down over 3 months and bonuses already earned are still paid. They're emailed. To undo a test account instead, use Erase.",
    danger: true,
  },
};

/** Confirms one status action (with the audit-log reason). */
export function StatusActionDialog({ partner, action, onClose, onDone }) {
  const a = action ? ACTIONS[action] : null;
  return (
    <ConfirmDialog
      open={!!a}
      title={
        a
          ? `${a.title
              .replace("this partner", partnerName(partner))
              .replace("this founder", partnerName(partner))}`
          : ""
      }
      body={a?.body}
      confirmLabel={a?.label}
      danger={a?.danger}
      reason={!a?.noReason}
      onClose={onClose}
      onConfirm={async (reason) => {
        if (action === "resend_invite")
          await upsertPartner({ uid: partner.id, resendInvite: true });
        else if (action === "reinvite")
          await upsertPartner({ uid: partner.id, invite: true });
        else
          await updatePartnerStatus({
            uid: partner.id,
            action: a.serverAction ?? action,
            reason,
          });
        onDone();
      }}
    />
  );
}

/** Seat a partner as a Founding Partner. Either the seat or the partner is fixed by the caller. */
export function SeatDialog({
  open,
  partner,
  seat,
  seats,
  candidates,
  started,
  onClose,
  onDone,
}) {
  const [pick, setPick] = useState("");
  const [seatNo, setSeatNo] = useState("");
  useEffect(() => {
    if (!open) return;
    setPick(partner?.id ?? "");
    setSeatNo(
      seat
        ? String(seat)
        : String(
            seats.find((s) => !s.holder && (!started || s.replaceable))?.seat ??
              ""
          )
    );
  }, [open, partner, seat, seats, started]);
  const who = partner ?? candidates.find((c) => c.id === pick);
  return (
    <ConfirmDialog
      open={open}
      title={
        partner
          ? `Seat ${partnerName(partner)} as a Founding Partner`
          : `Fill seat ${seat}`
      }
      body={
        started
          ? "The program has started, so a seat can only be filled to replace a removed founder. The new founder starts at the current tier, without bonuses for milestones already reached."
          : "Until program month 1, any open seat can be filled."
      }
      confirmLabel="Seat founder"
      canConfirm={!!who && !!seatNo}
      onClose={onClose}
      onConfirm={async (reason) => {
        await seatFounder({ uid: who.id, seat: Number(seatNo), reason });
        onDone();
      }}
    >
      {!partner && (
        <TextField
          select
          label="Partner"
          value={pick}
          onChange={(e) => setPick(e.target.value)}
          helperText={
            candidates.length
              ? "Content Partners without a seat."
              : "No Content Partner without a seat. Invite one first."
          }
        >
          {candidates.map((c) => (
            <MenuItem key={c.id} value={c.id}>
              {partnerName(c)}
            </MenuItem>
          ))}
        </TextField>
      )}
      {!seat && (
        <TextField
          select
          label="Seat"
          value={seatNo}
          onChange={(e) => setSeatNo(e.target.value)}
        >
          {seats.map((s) => (
            <MenuItem
              key={s.seat}
              value={String(s.seat)}
              disabled={!!s.holder || (started && !s.replaceable)}
            >
              Seat {s.seat}
              {s.holder
                ? ` · ${partnerName(s.holder)}`
                : started && !s.replaceable
                ? " · not open"
                : " · open"}
            </MenuItem>
          ))}
        </TextField>
      )}
    </ConfirmDialog>
  );
}

/** Invite a partner, or edit an existing one's details (5 fields: a dialog is enough). */
export function PartnerFormDialog({ open, partner, onClose, onSaved }) {
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const isNew = !partner?.id;
  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    setForm({
      cpid: partner?.cpid ?? "",
      uid: partner?.id ?? partner?.uid ?? "",
      youtubeChannelUrl: partner?.youtubeChannelUrl ?? "",
      facebookPageUrl: partner?.facebookPageUrl ?? "",
      notes: partner?.notes ?? "",
    });
  }, [open, partner]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const data = {
        youtubeChannelUrl: form.youtubeChannelUrl.trim(),
        facebookPageUrl: form.facebookPageUrl.trim(),
        notes: form.notes,
      };
      if (form.uid) data.uid = form.uid.trim();
      else data.cpid = form.cpid.trim();
      if (isNew) data.invite = true;
      await upsertPartner(data);
      onSaved();
    } catch (e) {
      setError(errText(e));
      setSaving(false);
    }
  };
  const dirty =
    open && (form.cpid || form.youtubeChannelUrl || form.notes) && isNew;
  return (
    <Dialog
      open={open}
      onClose={(_, why) => {
        if (saving || (why === "backdropClick" && dirty)) return;
        onClose();
      }}
      maxWidth="sm"
      fullWidth
    >
      <DialogTitle>
        {isNew ? "Invite a Content Partner" : `Edit ${partnerName(partner)}`}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={4} mt={1}>
          {isNew && !partner?.uid && (
            <TextField
              label="CP ID"
              placeholder="~sailinglife"
              value={form.cpid ?? ""}
              onChange={set("cpid")}
              autoFocus
              helperText="Their CruisaPalooza ID, with or without the ~."
            />
          )}
          <Typography variant="body2" color="text.secondary">
            <b>Partner community</b> links automatically. In the app, the
            partner creates a community with{" "}
            <i>Designate as provider community</i> checked, or turns that on for
            one they already own.
          </Typography>
          <TextField
            label="YouTube channel (optional)"
            placeholder="https://www.youtube.com/@…"
            value={form.youtubeChannelUrl ?? ""}
            onChange={set("youtubeChannelUrl")}
            helperText="Used for the weekly YouTube activity check."
          />
          <TextField
            label="Facebook page (optional)"
            placeholder="https://www.facebook.com/…"
            value={form.facebookPageUrl ?? ""}
            onChange={set("facebookPageUrl")}
          />
          <TextField
            label="Notes (optional)"
            multiline
            minRows={2}
            value={form.notes ?? ""}
            onChange={set("notes")}
            helperText="Only admins see these."
          />
          {isNew && (
            <Alert severity="info">
              They're asked to accept the partner agreement the next time they
              open the app. Partner features start once they accept.
            </Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 6, pb: 4 }}>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={save}
          disabled={saving || (isNew && !form.cpid && !form.uid)}
        >
          {saving ? (
            <CircularProgress size={18} color="inherit" />
          ) : isNew ? (
            "Send invitation"
          ) : (
            "Save changes"
          )}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Erase a test or mistaken partner (no money history) completely. */
export function EraseDialog({ partner, onClose, onErased }) {
  const [preview, setPreview] = useState(null);
  const [confirmText, setConfirmText] = useState("");
  const [loadError, setLoadError] = useState(null);
  useEffect(() => {
    if (!partner) return;
    setPreview(null);
    setConfirmText("");
    setLoadError(null);
    erasePartner({ uid: partner.id, dryRun: true }).then(setPreview, (e) =>
      setLoadError(errText(e))
    );
  }, [partner]);
  const blocked = preview?.blockers?.length > 0;
  return (
    <ConfirmDialog
      open={!!partner}
      title={`Erase ${partnerName(partner)} from the program?`}
      confirmLabel="Erase"
      danger
      reason={!!preview && !blocked}
      canConfirm={!!preview && !blocked && confirmText.trim() === "ERASE"}
      onClose={onClose}
      onConfirm={async (reason) => {
        await erasePartner({ uid: partner.id, reason, confirm: "ERASE" });
        onErased();
      }}
      body={
        <Stack spacing={2}>
          <Typography variant="body2">
            For test accounts and mistakes. Deletes them from the program as if
            they'd never joined: founding seat, badge and partner role, referral
            links, alerts, YouTube history, unpaid campaigns and their Stripe
            payout account. People who signed up through their links stay,
            counted as organic. Only the audit log keeps a record, and no email
            is sent.
          </Typography>
          <Typography variant="body2" color="text.secondary">
            To end a real partnership, use Remove instead. It keeps their
            history and pays what they're owed.
          </Typography>
        </Stack>
      }
    >
      {loadError && <Alert severity="error">{loadError}</Alert>}
      {!preview && !loadError && (
        <Box display="flex" justifyContent="center">
          <CircularProgress size={22} />
        </Box>
      )}
      {blocked && (
        <Alert severity="error">
          Can't erase, because money is involved:
          <ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>
            {preview.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          Use Remove instead.
        </Alert>
      )}
      {preview && !blocked && (
        <>
          <Alert severity="warning">
            {[
              preview.seat ? `Frees founding seat ${preview.seat}.` : null,
              preview.deletesCampaigns.length
                ? `Deletes ${preview.deletesCampaigns.length} unpaid campaign(s).`
                : null,
              preview.deletesStripeAccount
                ? `Deletes Stripe account ${preview.deletesStripeAccount}.`
                : null,
              "This can't be undone.",
            ]
              .filter(Boolean)
              .join(" ")}
          </Alert>
          <TextField
            label="Type ERASE to confirm"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
          />
        </>
      )}
    </ConfirmDialog>
  );
}
