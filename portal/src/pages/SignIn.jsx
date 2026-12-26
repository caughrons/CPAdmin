import React, { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { appleProvider, auth, googleProvider } from "../firebase";
import { BRAND } from "../theme";
import { errText, Logo } from "../ui";

const GoogleMark = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);
const AppleMark = () => (
  <svg width="16" height="18" viewBox="0 0 384 512" aria-hidden="true">
    <path fill="currentColor" d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
  </svg>
);

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn) => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    if (!email.trim()) {
      setError("Enter your email above, then choose “Forgot password?” again.");
      return;
    }
    run(async () => {
      await sendPasswordResetEmail(auth, email.trim());
      setInfo(`If ${email.trim()} has a CruisaPalooza account, a reset link is on its way.`);
    });
  };

  return (
    <Box sx={{ minHeight: "100vh", display: "grid", gridTemplateColumns: { xs: "1fr", md: "1.1fr 1fr" } }}>
      <Box
        sx={{
          display: { xs: "none", md: "flex" }, flexDirection: "column", justifyContent: "center", px: 8,
          background: `linear-gradient(160deg, ${BRAND.oceanLight} 0%, ${BRAND.mantaLight} 100%)`,
        }}
      >
        <Box maxWidth={460}>
          <Logo height={56} />
          <Typography variant="h4" component="p" mt={5}>Partner Portal</Typography>
          <Typography color="text.secondary" mt={1.5} fontSize={17}>
            Sell sponsorships in your CruisaPalooza community, follow how they're doing, and get paid.
          </Typography>
          <Stack spacing={1.5} mt={4}>
            {["Book a Community Sponsor month or in-feed ads", "See impressions and clicks, and download reports for your sponsors", "Set up payouts and see what you've earned"].map((t) => (
              <Stack key={t} direction="row" spacing={1.5} alignItems="center">
                <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: BRAND.ocean, flexShrink: 0 }} />
                <Typography>{t}</Typography>
              </Stack>
            ))}
          </Stack>
        </Box>
      </Box>

      <Stack justifyContent="center" alignItems="center" px={2} py={6}>
        <Box width="100%" maxWidth={400}>
          <Box display={{ md: "none" }} mb={4} textAlign="center">
            <Box display="inline-block"><Logo height={40} /></Box>
            <Typography variant="h6" component="p" mt={2}>Partner Portal</Typography>
          </Box>
          <Card>
            <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
              <Typography variant="h5" component="h1">Sign in</Typography>
              <Typography variant="body2" color="text.secondary" mt={0.5} mb={3}>
                Use the same account you use in the CruisaPalooza app.
              </Typography>
              <Stack spacing={1.5}>
                <Button size="large" variant="outlined" color="inherit" startIcon={<GoogleMark />} disabled={busy}
                  onClick={() => run(() => signInWithPopup(auth, googleProvider))}>
                  Continue with Google
                </Button>
                <Button size="large" variant="outlined" color="inherit" startIcon={<AppleMark />} disabled={busy}
                  onClick={() => run(() => signInWithPopup(auth, appleProvider))}>
                  Continue with Apple
                </Button>
              </Stack>
              <Divider sx={{ my: 3, color: "text.secondary", fontSize: 13 }}>or with email</Divider>
              <Stack component="form" spacing={2} onSubmit={(e) => { e.preventDefault(); run(() => signInWithEmailAndPassword(auth, email.trim(), password)); }}>
                <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                <TextField label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                <Box textAlign="right" mt={-1}>
                  <Link component="button" type="button" variant="body2" onClick={reset}>Forgot password?</Link>
                </Box>
                {error && <Alert severity="error">{error}</Alert>}
                {info && <Alert severity="success">{info}</Alert>}
                <Button type="submit" size="large" variant="contained" disabled={busy || !email || !password}>
                  {busy ? "Signing in…" : "Sign in"}
                </Button>
              </Stack>
            </CardContent>
          </Card>
          <Typography variant="body2" color="text.secondary" textAlign="center" mt={3}>
            Not a partner yet? The Partner Program is by invitation.{" "}
            <Link href="mailto:partners@cruisapalooza.com">Contact us</Link>
          </Typography>
        </Box>
      </Stack>
    </Box>
  );
}
