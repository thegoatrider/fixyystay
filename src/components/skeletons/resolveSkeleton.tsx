import React from "react"
import { DashboardSkeleton } from "./DashboardSkeleton"
import { GuestExploreSkeleton } from "./GuestExploreSkeleton"
import { PropertyDetailSkeleton } from "./PropertyDetailSkeleton"
import { PropertyManageSkeleton } from "./PropertyManageSkeleton"
import { ProfileFormSkeleton } from "./ProfileFormSkeleton"
import { InboxChatSkeleton } from "./InboxChatSkeleton"
import { EditorialSkeleton } from "./EditorialSkeleton"
import { PortalSkeleton } from "./PortalSkeleton"

export interface SkeletonResolution {
  element: React.ReactNode
  isDark?: boolean
  /** When true, keep the desktop OwnerSidebar uncovered on md+ viewports */
  keepOwnerSidebar?: boolean
  /** When true, hide BottomNav gap because destination route hides BottomNav */
  fullHeightMobile?: boolean
}

export function resolveSkeletonForPath(
  targetPathname: string,
  currentPathname?: string
): SkeletonResolution {
  const path = targetPathname.split("?")[0].split("#")[0] || "/"
  const onOwnerDashboard = Boolean(currentPathname?.startsWith("/dashboard/owner"))
  const toOwnerDashboard = path.startsWith("/dashboard/owner")
  const keepOwnerSidebar = onOwnerDashboard && toOwnerDashboard

  const fullHeightMobile =
    path === "/login" ||
    path === "/signup" ||
    path.startsWith("/g/") ||
    path.startsWith("/staff")

  // Property Detail (guest & SEO)
  if (
    /^\/guest\/property\/[^/]+/.test(path) ||
    /^\/property\/[^/]+/.test(path)
  ) {
    return {
      element: <PropertyDetailSkeleton />,
      fullHeightMobile,
    }
  }

  // Guest Explore & SEO city/category listing pages
  if (
    path === "/guest" ||
    path.startsWith("/stays-in-") ||
    /^\/[^/]+-in-[^/]+$/.test(path)
  ) {
    return {
      element: <GuestExploreSkeleton />,
      fullHeightMobile,
    }
  }

  // Messages / WhatsApp Inbox
  if (
    path.endsWith("/messages") ||
    path.includes("/whatsapp")
  ) {
    return {
      element: <InboxChatSkeleton />,
      keepOwnerSidebar,
      fullHeightMobile,
    }
  }

  // Property Management / Edit (Owner & Admin)
  if (
    /^\/dashboard\/owner\/property\/[^/]+/.test(path) ||
    /^\/dashboard\/admin\/properties\/[^/]+/.test(path)
  ) {
    return {
      element: <PropertyManageSkeleton />,
      keepOwnerSidebar,
      fullHeightMobile,
    }
  }

  // Dark-themed Campaigns views
  if (path.startsWith("/dashboard/owner/campaigns")) {
    return {
      element: <PortalSkeleton tone="dark" />,
      isDark: true,
      keepOwnerSidebar,
      fullHeightMobile,
    }
  }

  // Profiles, Subscriptions, Onboarding, Checkin, Account forms
  if (
    path.endsWith("/profile") ||
    path.startsWith("/onboarding") ||
    path.startsWith("/renew") ||
    path.startsWith("/checkin") ||
    path.startsWith("/delete-account") ||
    path.startsWith("/owner-contact") ||
    path.startsWith("/dashboard/owner/leads/import")
  ) {
    return {
      element: <ProfileFormSkeleton />,
      keepOwnerSidebar,
      fullHeightMobile,
    }
  }

  // Role Dashboards
  if (path.startsWith("/dashboard")) {
    return {
      element: <DashboardSkeleton />,
      keepOwnerSidebar,
      fullHeightMobile,
    }
  }

  // Blog & Legal Editorial
  if (
    path.startsWith("/blog") ||
    path.startsWith("/privacy-policy") ||
    path.startsWith("/terms-and-conditions")
  ) {
    return {
      element: <EditorialSkeleton />,
      fullHeightMobile,
    }
  }

  // Default / Home / Portals (/g/[token], /staff, /client/[slug], /pricing, /login, /signup)
  return {
    element: <PortalSkeleton />,
    fullHeightMobile,
  }
}
