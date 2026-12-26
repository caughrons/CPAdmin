import {
  Activity,
  Heart,
  DollarSign,
  ShoppingBag,
  Users,
  Building2,
  Megaphone,
  MessageSquare,
  MapPin,
  Calendar,
  Newspaper,
  Navigation,
  Map,
  MessageCircle,
  Server,
  ShieldAlert,
  BellRing,
  Smartphone,
  Rss,
  AtSign,
  Handshake,
  AlertTriangle,
  SlidersHorizontal,
  Gauge,
  Landmark,
  Banknote,
  BadgeDollarSign,
  ExternalLink,
  Compass,
} from "lucide-react";

const manageSection = [
  {
    href: "/manage/users",
    icon: Users,
    title: "Users",
  },
  {
    href: "/manage/reserved-cpids",
    icon: AtSign,
    title: "Reserved CP IDs",
  },
  {
    href: "/manage/communities",
    icon: Building2,
    title: "Communities",
  },
  {
    href: "/manage/ads",
    icon: Megaphone,
    title: "Ads",
  },
  {
    href: "/manage/feedback",
    icon: MessageSquare,
    title: "Feedback",
  },
  {
    href: "/manage/spots",
    icon: MapPin,
    title: "Spots",
  },
  {
    href: "/manage/rendezvous",
    icon: Calendar,
    title: "Rendezvous",
  },
  {
    href: "/manage/news",
    icon: Newspaper,
    title: "News",
  },
  {
    href: "/manage/waypoints",
    icon: Navigation,
    title: "Voyages",
  },
  {
    href: "/manage/potential-spam",
    icon: ShieldAlert,
    title: "Potential Spam",
  },
  {
    href: "/manage/map",
    icon: Map,
    title: "Map",
    children: [
      {
        href: "/manage/map/ais",
        title: "AIS",
      },
      {
        href: "/maps/tile-management",
        title: "Tile Management",
      },
    ],
  },
  {
    href: "/manage/feed-posts",
    icon: Rss,
    title: "Feed Posts",
  },
  {
    href: "/manage/chat",
    icon: MessageCircle,
    title: "Chat",
  },
  {
    href: "/manage/admin-messages",
    icon: BellRing,
    title: "Admin Messages",
  },
  {
    href: "/manage/app-versions",
    icon: Smartphone,
    title: "App Versions",
  },
];

const navItems = [
  {
    title: "Overview",
    pages: [
      {
        href: "/activity",
        icon: Activity,
        title: "Activity",
      },
      {
        href: "/health",
        icon: Heart,
        title: "Health",
      },
      {
        href: "/financials",
        icon: DollarSign,
        title: "Financials",
      },
      {
        href: "/ecommerce",
        icon: ShoppingBag,
        title: "Ecommerce",
      },
    ],
  },
  {
    title: "Manage",
    pages: manageSection,
  },
  {
    title: "Partner Program",
    pages: [
      {
        href: "/partner-program/overview",
        icon: Compass,
        title: "Overview (start here)",
      },
      {
        href: "/partner-program/partners",
        icon: Handshake,
        title: "Partners",
      },
      {
        href: "/partner-program/monitor",
        icon: Gauge,
        title: "Program Monitor",
      },
      {
        href: "/partner-program/revenue",
        icon: Landmark,
        title: "Revenue & Close",
      },
      {
        href: "/partner-program/payouts",
        icon: Banknote,
        title: "Payouts & Statements",
      },
      {
        href: "/partner-program/sponsorship",
        icon: BadgeDollarSign,
        title: "Sponsorship",
      },
      {
        href: "/partner-program/alerts",
        icon: AlertTriangle,
        title: "Program Alerts",
      },
      {
        href: "/partner-program/settings",
        icon: SlidersHorizontal,
        title: "Program Settings",
      },
      {
        // Opens in a new tab (any http href does): the partners' own site.
        href: "https://cruisapalooza-partners.web.app",
        icon: ExternalLink,
        title: "Partner portal ↗",
      },
    ],
  },
  {
    title: "System",
    pages: [
      {
        href: "/hosting",
        icon: Server,
        title: "Hosting",
      },
    ],
  },
];

export default navItems;
