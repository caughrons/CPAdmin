import React from "react";
import { Accordion, AccordionDetails, AccordionSummary, Button, Card, CardContent, Stack, Typography } from "@mui/material";
import { usePortal } from "../App";
import { PageTitle } from "../ui";

const FAQ = [
  ["What can I sell?", "Two things, both shown only in your own community: a Community Sponsor month (one sponsor's banner pinned at the top of your community for a calendar month) and in-feed ads (a sponsor's ad shown in your community's feed until the impressions you bought are used up)."],
  ["How much should I charge my sponsor?", "That's up to you. The prices in the portal are what CruisaPalooza charges you. You agree your own price with the sponsor, bill them, and keep the difference."],
  ["How do I book one?", "Go to Sponsorships, pick what you sold, fill in the sponsor and their ad, and pay by card on Stripe's secure page. It takes a few minutes."],
  ["Can I sell in-feed ads to more than one sponsor?", "Yes. Book each sponsor separately; their ads run at the same time and take turns in your community's feed, and each gets its own report. All your in-feed bookings together can add up to about 90 days of your community's ad views, so every sponsor's ads keep showing on time. The booking page shows how many impressions are still available; more open up as running ads are shown and as your community grows."],
  ["What does the ad need to be?", "A standard display image: 320×100 for a Community Sponsor banner, 300×250 for in-feed ads (or double those sizes for sharper screens). PNG, JPG or GIF, 150 KB or less. Your sponsor can also give you an ad tag from their own ad server."],
  ["How do I book again for the same sponsor?", "On Sponsorships, use Add more impressions (while it's running), Book again (once it's finished) or Book another month next to the sponsor. The sponsor and their ad are filled in; choose the amount or month and pay. Or, when booking anything new, start typing the sponsor's name and pick them from the list. Each booking is reviewed and reported on separately."],
  ["My sponsor hasn't sent the ad yet. Can I still book?", "Yes. On the Sponsor and ad step, choose “I'll add it after paying”. Your booking is held once you pay. When your sponsor sends the ad, open the sponsorship (Sponsorships, then the sponsor's name) and use Add the sponsor's ad. We'll remind you until it's in. We review it once it's added, and it starts showing after that. For a Community Sponsor month, add it at least 3 business days before the month starts; a late ad doesn't extend the month."],
  ["What do I ask my sponsor for?", "Either an image (300×250 for in-feed ads, 320×100 for a Community Sponsor banner, or double those sizes; PNG, JPG or GIF, 150 KB or less) and the web address it should open, or an ad tag from their own ad server if they use one, like Google Campaign Manager 360. Most local businesses send an image."],
  ["How long does review take?", "Usually one business day. You'll get a notification in the app when it's approved. If we don't approve it, you get a full refund."],
  ["Why isn't my ad showing yet?", "After approval we set it up in our ad system, usually within a business day. The sponsorship page shows “Approved · starting soon” until then, and “Live” after."],
  ["What are impressions and clicks?", "An impression is one time the ad is shown on someone's screen. A click is someone tapping it. Both are counted by Google Ad Manager and updated hourly."],
  ["How do I show my sponsor the results?", "Open the sponsorship and choose Download report. Leave “Leave out CruisaPalooza's prices” on to send it straight to your sponsor."],
  ["Why can't I book right now?", "Bookings pause while your partner status is inactive, which happens when you post to all of CruisaPalooza less than the minimum. Keep posting with “Show to all of CruisaPalooza” on and it switches back."],
  ["When do I get paid?", "Monthly, after the month has closed and we've been paid for it. Set up payouts first (Payouts page) so we can send it to your bank through Stripe."],
];

export default function Help() {
  const { me } = usePortal();
  return (
    <>
      <PageTitle title="Help" subtitle="Answers to common questions. Still stuck? Email us and we'll help." />
      <Stack spacing={1}>
        {FAQ.map(([q, a]) => (
          <Accordion key={q} disableGutters variant="outlined" sx={{ borderRadius: 2, "&:before": { display: "none" } }}>
            <AccordionSummary expandIcon={<span aria-hidden>▾</span>}><Typography fontWeight={600}>{q}</Typography></AccordionSummary>
            <AccordionDetails><Typography color="text.secondary">{a}</Typography></AccordionDetails>
          </Accordion>
        ))}
      </Stack>
      <Card sx={{ mt: 4 }}>
        <CardContent sx={{ p: 3 }}>
          <Typography variant="h6" component="h2">Contact us</Typography>
          <Typography color="text.secondary" mt={0.5} mb={2}>We usually reply within one business day.</Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <Button variant="contained" href="mailto:partners@cruisapalooza.com">Email partners@cruisapalooza.com</Button>
            {me?.agreement?.url && <Button variant="outlined" href={me.agreement.url} target="_blank" rel="noopener">Read the partner agreement</Button>}
          </Stack>
        </CardContent>
      </Card>
    </>
  );
}
