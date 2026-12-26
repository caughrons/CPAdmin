// CruisaPalooza Partner Portal (docs/PARTNER_PROGRAM_PLAN.md 7.7).
//
// Partners book sponsorships for their own community here, on the web, so
// payment isn't an in-app purchase: a Community Sponsor month or a block of
// in-house ad impressions, paid to CruisaPalooza by Stripe Checkout, then
// reviewed. They follow delivery, download reports for their sponsor, and set
// up payouts. Everything goes through Cloud Functions (functions/src/sponsorship,
// functions/src/partnerProgram).
//
// Who sees what: signed out → Sign in. Not a partner → an explanation.
// Invited but not accepted → "accept in the app". Otherwise the portal.

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Box, Button, Card, CardContent, Stack, Typography } from "@mui/material";
import { onAuthStateChanged, signOut } from "firebase/auth";

import { auth, call } from "./firebase";
import { errText, ErrorNote, Loading, Shell } from "./ui";
import SignIn from "./pages/SignIn";
import Home from "./pages/Home";
import Sponsorships from "./pages/Sponsorships";
import Book from "./pages/Book";
import Campaign from "./pages/Campaign";
import Payouts from "./pages/Payouts";
import Help from "./pages/Help";

const PortalContext = createContext(null);
/** The signed-in partner's program record ({ isPartner, status, badge, communityId, agreement, … }). */
export const usePortal = () => useContext(PortalContext);

function useUser() {
  const [user, setUser] = useState(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  return user;
}

function Notice({ user, title, children, actions }) {
  return (
    <Shell user={user} nav={false}>
      <Box maxWidth={560} mx="auto" mt={{ md: 4 }}>
        <Card>
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Typography variant="h5" component="h1">{title}</Typography>
            <Stack spacing={1.5} mt={2} color="text.secondary">{children}</Stack>
            <Stack direction="row" spacing={1.5} mt={3} flexWrap="wrap" useFlexGap>{actions}</Stack>
          </CardContent>
        </Card>
      </Box>
    </Shell>
  );
}

export default function App() {
  const user = useUser();
  const [me, setMe] = useState(null);
  const [error, setError] = useState(null);

  const loadMe = useCallback(() => {
    setError(null);
    return call("getMyPartnerProgram").then(setMe).catch((e) => setError(errText(e)));
  }, []);
  useEffect(() => {
    setMe(null);
    if (user) loadMe();
  }, [user, loadMe]);

  if (user === undefined) return <Loading label="" />;
  if (!user) return <SignIn />;
  if (error) return <Shell user={user} nav={false}><ErrorNote error={error} onRetry={loadMe} /></Shell>;
  if (!me) return <Shell user={user} nav={false}><Loading /></Shell>;

  if (!me.isPartner) {
    return (
      <Notice user={user} title="This account isn't a partner"
        actions={<>
          <Button variant="contained" href="mailto:partners@cruisapalooza.com">Contact us</Button>
          <Button onClick={() => signOut(auth)}>Sign in with another account</Button>
        </>}>
        <Typography>
          You're signed in as <b>{user.email}</b>, but this account isn't in the CruisaPalooza Partner Program.
        </Typography>
        <Typography>
          If you were invited, sign in with the account the invitation was sent to. The Partner Program is by invitation;
          to ask about joining, contact us.
        </Typography>
      </Notice>
    );
  }

  if (me.status === "invited" || me.agreement?.needsAcceptance) {
    const update = me.status !== "invited";
    return (
      <Notice user={user} title={update ? "Accept the updated agreement" : "One step left: accept the agreement"}
        actions={<>
          <Button variant="contained" onClick={loadMe}>I've accepted, continue</Button>
          {me.agreement?.url && <Button href={me.agreement.url} target="_blank" rel="noopener">Read the agreement</Button>}
        </>}>
        <Typography>
          {update
            ? "There's a new version of the partner agreement. Accept it in the CruisaPalooza app to keep using the portal."
            : "Welcome! Before you can use the portal, accept the partner agreement in the CruisaPalooza app."}
        </Typography>
        <Box component="ol" sx={{ pl: 2.5, m: 0, "& li": { mb: 1 } }}>
          <li>Open the <b>CruisaPalooza app</b> on your phone, signed in as <b>{user.email}</b>. Update it first if an update is offered.</li>
          <li>The agreement opens by itself. If it doesn't, open the app's notifications and tap the partner invitation.</li>
          <li>Read it and tap <b>Accept</b>, then come back here and choose <b>I've accepted, continue</b>.</li>
        </Box>
      </Notice>
    );
  }

  return (
    <PortalContext.Provider value={{ me, reloadMe: loadMe }}>
      <Shell user={user} cpid={me.cpid}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/sponsorships" element={<Sponsorships />} />
          <Route path="/book/:type" element={<Book />} />
          <Route path="/campaigns/:id" element={<Campaign />} />
          <Route path="/payouts" element={<Payouts />} />
          <Route path="/help" element={<Help />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Shell>
    </PortalContext.Provider>
  );
}
