import React from "react";
import { Navigate } from "react-router-dom";

// Layouts
import AuthLayout from "@/layouts/Auth";
import ErrorLayout from "@/layouts/Error";
import DashboardLayout from "@/layouts/Dashboard";

// Guards
import AuthGuard from "@/components/guards/AuthGuard";

// Auth pages
import SignIn from "@/pages/auth/SignIn";
import ResetPassword from "@/pages/auth/ResetPassword";
import Page403 from "@/pages/auth/Page403";
import Page404 from "@/pages/auth/Page404";
import Page500 from "@/pages/auth/Page500";

// Admin pages — Overview
import Activity from "@/pages/admin/Activity";
import Health from "@/pages/admin/Health";
import Financials from "@/pages/admin/Expenses";
import Ecommerce from "@/pages/admin/Ecommerce";

// Admin pages — Manage
import Users from "@/pages/admin/manage/Users";
import Communities from "@/pages/admin/manage/Communities";
import Ads from "@/pages/admin/manage/Ads";
import Feedback from "@/pages/admin/manage/Feedback";
import Spots from "@/pages/admin/manage/Spots";
import Rendezvous from "@/pages/admin/manage/Rendezvous";
import News from "@/pages/admin/manage/News";
import Waypoints from "@/pages/admin/manage/Waypoints";
import PotentialSpam from "@/pages/admin/manage/PotentialSpam";
import MapAdmin from "@/pages/admin/manage/MapAdmin";
import AIS from "@/pages/admin/manage/AIS";
import AdminChat from "@/pages/admin/manage/Chat";
import FeedPosts from "@/pages/admin/manage/FeedPosts";
import AdminMessages from "@/pages/admin/manage/AdminMessages";
import AppVersions from "@/pages/admin/manage/AppVersions";
import ReservedCpids from "@/pages/admin/manage/ReservedCpids";
import ProgramPartners from "@/pages/admin/partnerProgram/Partners";
import ProgramOverview from "@/pages/admin/partnerProgram/ProgramOverview";
import ProgramAlerts from "@/pages/admin/partnerProgram/Alerts";
import ProgramSettings from "@/pages/admin/partnerProgram/ProgramSettings";
import ProgramMonitor from "@/pages/admin/partnerProgram/ProgramMonitor";
import RevenueClose from "@/pages/admin/partnerProgram/RevenueClose";
import ProgramPayouts from "@/pages/admin/partnerProgram/Payouts";
import Sponsorship from "@/pages/admin/partnerProgram/Sponsorship";
import CampaignNew from "@/pages/admin/partnerProgram/CampaignNew";
import CampaignDetail from "@/pages/admin/partnerProgram/CampaignDetail";
import PartnerDetail from "@/pages/admin/partnerProgram/PartnerDetail";

import TestFirestoreQuery from "@/pages/admin/TestFirestoreQuery";
import TileManagement from "@/pages/maps/TileManagement";

// Admin pages — System
import Hosting from "@/pages/admin/Hosting";

const AdminLayout = () => (
  <AuthGuard>
    <DashboardLayout />
  </AuthGuard>
);

const routes = [
  {
    path: "/",
    element: <AdminLayout />,
    children: [
      { index: true, element: <Navigate to="/activity" replace /> },
      { path: "activity", element: <Activity /> },
      { path: "health", element: <Health /> },
      { path: "financials", element: <Financials /> },
      { path: "ecommerce", element: <Ecommerce /> },
      { path: "hosting", element: <Hosting /> },
      { path: "maps/tile-management", element: <TileManagement /> },

      { path: "test-firestore-query", element: <TestFirestoreQuery /> },
      {
        path: "partner-program",
        children: [
          {
            path: "",
            element: <Navigate to="/partner-program/overview" replace />,
          },
          { path: "overview", element: <ProgramOverview /> },
          { path: "partners", element: <ProgramPartners /> },
          { path: "partners/:id", element: <PartnerDetail /> },
          { path: "alerts", element: <ProgramAlerts /> },
          { path: "settings", element: <ProgramSettings /> },
          { path: "monitor", element: <ProgramMonitor /> },
          { path: "revenue", element: <RevenueClose /> },
          { path: "payouts", element: <ProgramPayouts /> },
          { path: "sponsorship", element: <Sponsorship /> },
          { path: "sponsorship/new", element: <CampaignNew /> },
          { path: "sponsorship/:id", element: <CampaignDetail /> },
        ],
      },
      {
        path: "manage",
        children: [
          { path: "", element: <Navigate to="/manage/users" replace /> },
          { path: "users", element: <Users /> },
          { path: "reserved-cpids", element: <ReservedCpids /> },
          { path: "communities", element: <Communities /> },
          {
            path: "partners",
            element: <Navigate to="/manage/communities" replace />,
          },
          {
            path: "sponsors",
            element: <Navigate to="/manage/communities" replace />,
          },
          { path: "ads", element: <Ads /> },
          { path: "feedback", element: <Feedback /> },
          { path: "spots", element: <Spots /> },
          { path: "rendezvous", element: <Rendezvous /> },
          { path: "news", element: <News /> },
          { path: "waypoints", element: <Waypoints /> },
          { path: "potential-spam", element: <PotentialSpam /> },
          { path: "map", element: <MapAdmin /> },
          { path: "map/ais", element: <AIS /> },
          { path: "feed-posts", element: <FeedPosts /> },
          { path: "chat", element: <AdminChat /> },
          { path: "admin-messages", element: <AdminMessages /> },
          { path: "app-versions", element: <AppVersions /> },
        ],
      },
    ],
  },
  {
    path: "auth",
    element: <AuthLayout />,
    children: [
      { path: "sign-in", element: <SignIn /> },
      { path: "reset-password", element: <ResetPassword /> },
    ],
  },
  {
    path: "error",
    element: <ErrorLayout />,
    children: [
      { path: "403", element: <Page403 /> },
      { path: "404", element: <Page404 /> },
      { path: "500", element: <Page500 /> },
    ],
  },
  {
    path: "*",
    element: <ErrorLayout />,
    children: [{ path: "*", element: <Page404 /> }],
  },
];

export default routes;
