// Partner Portal look: CruisaPalooza navy (the wordmark), ocean blue for
// actions (the app's accent), manta for soft highlights.
import { createTheme } from "@mui/material";

export const BRAND = {
  navy: "#1C2660",
  ocean: "#1976D2",
  oceanLight: "#EAF3FC",
  manta: "#9EB4DD",
  mantaLight: "#E7EEF8",
  bg: "#F6F8FC",
};

export const theme = createTheme({
  palette: {
    primary: { main: BRAND.ocean },
    secondary: { main: BRAND.navy },
    background: { default: BRAND.bg, paper: "#fff" },
    text: { primary: "#14172B", secondary: "#5B6270" },
    divider: "#E3E7EF",
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    h4: { fontWeight: 700, color: BRAND.navy, fontSize: "1.75rem" },
    h5: { fontWeight: 700, color: BRAND.navy, fontSize: "1.35rem" },
    h6: { fontWeight: 650, color: BRAND.navy, fontSize: "1.1rem" },
    subtitle1: { fontWeight: 600 },
    button: { textTransform: "none", fontWeight: 600 },
  },
  components: {
    MuiCard: {
      defaultProps: { variant: "outlined" },
      styleOverrides: { root: { borderRadius: 14 } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 10, paddingInline: 18 },
        sizeLarge: { paddingBlock: 10 },
      },
    },
    MuiTextField: { defaultProps: { fullWidth: true } },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiTableCell: {
      styleOverrides: { head: { fontWeight: 600, color: "#5B6270" } },
    },
  },
});
