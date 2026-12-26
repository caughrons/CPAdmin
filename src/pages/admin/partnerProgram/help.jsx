// Inline help: a playbook in a panel that slides in from the right, opened at
// the section for what the page is doing, so the steps can be read while doing
// them. The page stays usable beside it (no backdrop). The panel stays open
// across pages until it's collapsed, and its width can be dragged. Masters:
// ~/Projects/SponsorshipPlaybook.html and ~/Projects/PaymentsPlaybook.html;
// `npm run dev` / `npm run build` copy them to public/help (scripts/sync-help.cjs).

import React, { useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  Drawer,
  IconButton,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ListTree,
} from "lucide-react";

export const HELP_DOCS = {
  sponsorship: {
    src: "/help/SponsorshipPlaybook.html",
    title: "Sponsorship Playbook",
    overview: "paths",
  },
  payments: {
    src: "/help/PaymentsPlaybook.html",
    title: "Payments Playbook",
    overview: "glance",
  },
};
const OPEN_KEY = "cpadmin.partnerHelp.open";
const WIDTH_KEY = "cpadmin.partnerHelp.width";
const EVENT = "partnerhelp:toggle";
const MIN_W = 360;
const MAX_W = 900;

const readWidth = () => {
  const w = Number(localStorage.getItem(WIDTH_KEY));
  return Number.isFinite(w) && w >= MIN_W && w <= MAX_W ? w : 520;
};

/**
 * Whether the help panel is open on a wide screen, so two-column pages can
 * stack into one column and leave the panel room.
 */
export function useHelpPanelOpen() {
  const wide = useMediaQuery("(min-width:1200px)");
  const [open, setOpen] = useState(
    () => localStorage.getItem(OPEN_KEY) === "1"
  );
  useEffect(() => {
    const sync = () => setOpen(localStorage.getItem(OPEN_KEY) === "1");
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  return open && wide;
}

/**
 * "Help" button for a page header. `doc` picks the playbook (sponsorship or
 * payments); `section` is its anchor for this page's current step.
 */
export function HelpButton({ doc = "sponsorship", section }) {
  const [docKey, setDocKey] = useState(doc);
  const D = HELP_DOCS[docKey] ?? HELP_DOCS.sponsorship;
  const other = docKey === "payments" ? "sponsorship" : "payments";
  const [open, setOpen] = useState(
    () => localStorage.getItem(OPEN_KEY) === "1"
  );
  const [width, setWidth] = useState(readWidth);
  const [dragging, setDragging] = useState(false);
  const frame = useRef(null);
  // The iframe's address is fixed when the panel opens; later steps only move the hash (no reload).
  const [src, setSrc] = useState(null);
  useEffect(() => {
    if (open && !src) setSrc(`${D.src}?embed=1${section ? `#${section}` : ""}`);
    if (!open) setSrc(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const switchDoc = () => {
    setDocKey(other);
    setSrc(`${HELP_DOCS[other].src}?embed=1#${HELP_DOCS[other].overview}`);
  };
  const wide = useMediaQuery("(min-width:1200px)");
  const panelWidth = wide ? width : "100%";

  useEffect(() => {
    localStorage.setItem(OPEN_KEY, open ? "1" : "0");
    window.dispatchEvent(new Event(EVENT));
  }, [open]);

  // Follow the page: when its step changes while the panel is open, jump there.
  useEffect(() => {
    const w = frame.current?.contentWindow;
    if (open && w && section && docKey === doc) {
      try {
        if (w.location.hash !== `#${section}`) w.location.hash = section;
      } catch {
        /* not loaded yet: the src already carries the section */
      }
    }
  }, [section, open, docKey, doc]);

  // Make room for the panel on wide screens so nothing is hidden under it.
  useEffect(() => {
    if (!open || !wide) return undefined;
    const prev = document.body.style.marginRight;
    document.body.style.marginRight = `${width}px`;
    return () => {
      document.body.style.marginRight = prev;
    };
  }, [open, wide, width]);

  const startDrag = (e) => {
    e.preventDefault();
    setDragging(true);
    const move = (ev) =>
      setWidth(
        Math.min(MAX_W, Math.max(MIN_W, window.innerWidth - ev.clientX))
      );
    const up = () => {
      setDragging(false);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setWidth((w) => {
        localStorage.setItem(WIDTH_KEY, String(Math.round(w)));
        return w;
      });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const goTo = (anchor) => {
    try {
      frame.current.contentWindow.location.hash = anchor;
    } catch {
      /* ignore */
    }
  };

  return (
    <>
      <Button
        variant={open ? "contained" : "outlined"}
        color="secondary"
        startIcon={<BookOpen size={16} />}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="partner-help-panel"
      >
        Help
      </Button>
      {/* Collapsed: a tab on the right edge that slides the panel back out. */}
      {!open && (
        <Box
          component="button"
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open help"
          sx={{
            position: "fixed",
            right: 0,
            top: "40%",
            zIndex: (t) => t.zIndex.drawer + 2,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 1,
            px: 1.5,
            py: 3,
            border: 0,
            borderRadius: "8px 0 0 8px",
            bgcolor: "secondary.main",
            color: "secondary.contrastText",
            boxShadow: 4,
            cursor: "pointer",
            font: "inherit",
            "&:hover": { bgcolor: "secondary.dark" },
          }}
        >
          <ChevronLeft size={16} />
          <BookOpen size={16} />
          <Box
            component="span"
            sx={{
              writingMode: "vertical-rl",
              transform: "rotate(180deg)",
              fontSize: 13,
              fontWeight: 600,
              letterSpacing: ".04em",
            }}
          >
            Help
          </Box>
        </Box>
      )}
      <Drawer
        id="partner-help-panel"
        anchor="right"
        variant="persistent"
        open={open}
        PaperProps={{
          sx: {
            width: panelWidth,
            maxWidth: "100vw",
            boxShadow: 8,
            borderLeft: 1,
            borderColor: "divider",
            zIndex: (t) => t.zIndex.drawer + 2,
          },
        }}
      >
        {wide && (
          <Box
            onPointerDown={startDrag}
            title="Drag to resize"
            sx={{
              position: "absolute",
              left: 0,
              top: 0,
              bottom: 0,
              width: 8,
              cursor: "col-resize",
              zIndex: 2,
              "&:hover": { bgcolor: "action.hover" },
            }}
          />
        )}
        <Stack
          direction="row"
          alignItems="center"
          spacing={1}
          sx={{ px: 4, py: 2, borderBottom: 1, borderColor: "divider" }}
        >
          <BookOpen size={18} />
          <Typography variant="subtitle1" fontWeight={600} flex={1} noWrap>
            {D.title}
          </Typography>
          <Tooltip title={`Switch to the ${HELP_DOCS[other].title}`}>
            <Button
              size="small"
              onClick={switchDoc}
              sx={{ minWidth: 0, whiteSpace: "nowrap" }}
            >
              {HELP_DOCS[other].title.replace(" Playbook", "")}
            </Button>
          </Tooltip>
          <Tooltip title="Back to the overview">
            <IconButton
              size="small"
              onClick={() => goTo(D.overview)}
              aria-label="Overview"
            >
              <ListTree size={16} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Open in a new tab">
            <IconButton
              size="small"
              component="a"
              href={`${D.src}#${docKey === doc ? section ?? "" : D.overview}`}
              target="_blank"
              rel="noopener"
              aria-label="Open in a new tab"
            >
              <ExternalLink size={16} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Collapse to the side">
            <IconButton
              size="small"
              onClick={() => setOpen(false)}
              aria-label="Collapse help"
            >
              <ChevronRight size={18} />
            </IconButton>
          </Tooltip>
        </Stack>
        <Box sx={{ position: "relative", flex: 1 }}>
          {open && src && (
            <iframe
              ref={frame}
              title={D.title}
              src={src}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                border: 0,
              }}
            />
          )}
          {/* While resizing, keep the pointer from disappearing into the iframe. */}
          {dragging && (
            <Box
              sx={{ position: "absolute", inset: 0, cursor: "col-resize" }}
            />
          )}
        </Box>
      </Drawer>
    </>
  );
}
