import React, { useEffect, useState } from "react";
import { Accordion, AccordionDetails, AccordionSummary, Button, Card, CardContent, Stack, Typography } from "@mui/material";
import { call } from "../firebase";
import { usePortal } from "../App";
import { PageTitle } from "../ui";

const ADS_Q = "Do I earn from the regular ads in my community?";

const FAQ = [
  ["What can I sell?", "Two things, both shown only in your own community: a Community Sponsor month (one sponsor's banner pinned at the top of your community for a calendar month) and in-feed ads (a sponsor's ad shown in your community's feed until the impressions you bought are used up)."],
  ["How much should I charge my sponsor?", "That's up to you. The prices in the portal are what CruisaPalooza charges you. You agree your own price with the sponsor, bill them, and keep the difference."],
  ["How do I book one?", "Go to Sponsorships, pick what you sold, fill in the sponsor and their ad, and pay by card on Stripe's secure page. It takes a few minutes."],
  ["Can I sell in-feed ads to more than one sponsor?", "Yes. Book each sponsor separately; their ads run at the same time and take turns in your community's feed, and each gets its own report. All your in-feed bookings together can add up to about 90 days of your community's ad views, so every sponsor's ads keep showing on time. The booking page shows how many impressions are still available; more open up as running ads are shown and as your community grows."],
  ["What does the ad need to be?", "A standard display image: 320×100 for a Community Sponsor banner, 300×250 for in-feed ads. PNG, JPG or GIF, 150 KB or less. A double-size image (640×200 or 600×500) is accepted too, but it's shown at the standard size, so it won't look any sharper. Your sponsor can also give you an ad tag from their own ad server."],
  ["How do I book again for the same sponsor?", "On Sponsorships, use Add more impressions (while it's running), Book again (once it's finished) or Book another month next to the sponsor. The sponsor and their ad are filled in; choose the amount or month and pay. Or, when booking anything new, start typing the sponsor's name and pick them from the list. Each booking is reviewed and reported on separately."],
  ["My sponsor hasn't sent the ad yet. Can I still book?", "Yes. On the Sponsor and ad step, choose “I'll add it after paying”. Your booking is held once you pay. When your sponsor sends the ad, open the sponsorship (Sponsorships, then the sponsor's name) and use Add the sponsor's ad. We'll remind you until it's in. We review it once it's added, and it starts showing after that. For a Community Sponsor month, add it at least 3 business days before the month starts; a late ad doesn't extend the month."],
  ["What do I ask my sponsor for?", "Either an image (300×250 for in-feed ads, 320×100 for a Community Sponsor banner, or double those sizes; PNG, JPG or GIF, 150 KB or less) and the web address it should open, or an ad tag from their own ad server if they use one, like Google Campaign Manager 360. Most local businesses send an image."],
  ["How long does review take?", "Usually one business day. You'll get a notification in the app when it's approved. If we don't approve it, you get a full refund."],
  ["Why isn't my ad showing yet?", "After approval we set it up in our ad system, usually within a business day. The sponsorship page shows “Approved · starting soon” until then, and “Live” after. Once it's live, allow up to an hour for it to start appearing."],
  ["Where does the ad show, and how often?", "Only to people viewing your community in the app's Live Feed. In-feed ads show among your community's posts; a Community Sponsor banner sits at the top of the community. To keep ads from getting repetitive, each person sees the same in-feed ad at most 3 times an hour and 20 times a day; the rest of the time other ads fill the slot. If you don't see it, open your community, scroll through a few posts, or close and reopen the app."],
  ["What are impressions and clicks?", "An impression is one time the ad is shown on someone's screen. A click is someone tapping it. Both are counted by Google Ad Manager and updated hourly."],
  ["How do I show my sponsor the results?", "Open the sponsorship and choose Download report. Leave “Leave out CruisaPalooza's prices” on to send it straight to your sponsor."],
  ["Why can't I book right now?", "Bookings pause while your partner status is inactive, which happens when you post to all of CruisaPalooza less than the minimum. Keep posting with “Show to all of CruisaPalooza” on and it switches back."],
  [ADS_Q, "Yes. You earn a share of the AdMob ads shown to your members while they're in your community's own feed. Ads in the main feed, sponsored ads, and ads seen by you, your admins and moderators don't count, and each member counts for at most 50 ads a day. Your share is 30% of the ads' value while the Founding Program runs and 50% after it ends. You start earning once you share an average of 3 posts a week with all of CruisaPalooza (over 4 weeks); posts inside your community don't count toward that, but post there as much as you like. Founding Partners earn this after they graduate. Your status and this month's numbers are on Home here and in the app under My Partner, then Community ad earnings."],
  ["When do I get paid?", "Monthly, after the month has closed and we've been paid for it.[[ Community ad earnings are paid about seven weeks after the month ends, once your balance reaches $25; smaller amounts carry over to the next month.]] Set up payouts first (Payouts page) so we can send it to your bank through Stripe. Each payment shows under Payment history on the Payouts page, and Stripe sends it on to your bank, usually within a couple of business days."],
  ["What does payout setup ask for?", "Stripe asks for your legal name, date of birth, address and phone, your tax ID (your Social Security number if you're paid as an individual, or your EIN if you're paid through a business), and the bank account or debit card to pay into. Choose Individual if you're paid personally, or Company if you're paid through an LLC or corporation. It takes about 5 minutes. Stripe keeps these details; we never see them. When you're done, the Payouts page shows Ready."],
  ["Will I get a tax form?", "Yes, if you're paid enough in a year for the IRS to require one. Stripe sends US partners a 1099-NEC each January for the previous year. If you agreed to electronic delivery in Stripe, you'll get an email and can download it from your Stripe account (Payouts page, then Open my Stripe account). Otherwise it's mailed to you."],
  ["Where do I find my partner tools in the app?", "Open the menu and tap My Partner: Settings, Analytics, Sponsorships & payouts (opens this portal) and, for Founding Partners, Founding Program with your monthly statements.[[ Community ad earnings appears there too once you can earn them.]] Your partner badge shows next to your name on your posts in the Live Feed."],
  ["I'm a Founding Partner. How is my monthly share worked out?", "Each month, once it's closed, a share of CruisaPalooza's ad revenue is split equally among the Founding Partners, plus any milestone bonuses. Your statement for each month is in the app under My Partner, then Founding Program, and the payment appears on the Payouts page here.[[ After you graduate, you earn community ad earnings instead (see above).]]"],
];

export default function Help() {
  const { me } = usePortal();
  // The community ad answers only show once that feature is switched on.
  const [adsOn, setAdsOn] = useState(false);
  useEffect(() => {
    call("getContentPartnerAdDashboard")
      .then((d) => setAdsOn(d?.enabled === true))
      .catch(() => setAdsOn(false));
  }, []);
  // [[…]] marks text that only applies once community ad earnings is on.
  const faq = FAQ.filter(([q]) => adsOn || q !== ADS_Q).map(([q, a]) => [
    q,
    adsOn ? a.replace(/\[\[|\]\]/g, "") : a.replace(/\[\[.*?\]\]/g, ""),
  ]);
  return (
    <>
      <PageTitle title="Help" subtitle="Answers to common questions. Still stuck? Email us and we'll help." />
      <Stack spacing={1}>
        {faq.map(([q, a]) => (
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
