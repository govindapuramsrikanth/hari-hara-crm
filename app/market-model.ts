import { afterDays } from "./crm-model";

export const ownProfile = "hari-hara";
export const profileLinks = [
  {key: "website", label: "Website"},
  {key: "maps", label: "Google Maps"},
  {key: "instagram", label: "Instagram"},
  {key: "youtube", label: "YouTube"},
] as const;

type ProfileLink = typeof profileLinks[number]["key"];
export type MarketProfile = {
  id: string;
  name: string;
  location: string;
  hidden: boolean;
} & Record<ProfileLink, string>;

export const starterProfiles: MarketProfile[] = [
  {id: ownProfile, name: "Hari Hara Machinery", location: "Hyderabad", hidden: false,
    website: "", maps: "", instagram: "", youtube: ""},
  {id: "canepro", name: "CanePro (SGK Industries)", location: "Jeedimetla, Hyderabad", hidden: false,
    website: "https://www.canepro.com/", maps: "", instagram: "", youtube: ""},
  {id: "amrutha", name: "Amrutha Machines", location: "Hyderabad", hidden: false,
    website: "https://www.amruthamachines.in/sugarcane-juice-extractor.html", maps: "", instagram: "", youtube: ""},
];

export const publicMetrics = [
  {key: "rating", label: "Google rating", max: 5, step: "0.1"},
  {key: "reviews", label: "Google reviews", max: 1_000_000_000},
  {key: "instagramFollowers", label: "Instagram followers", max: 1_000_000_000},
  {key: "instagramPosts", label: "Instagram posts this week", max: 1_000_000_000},
  {key: "youtubeSubscribers", label: "YouTube subscribers", max: 1_000_000_000},
  {key: "youtubeDemos", label: "YouTube demos this week", max: 1_000_000_000},
  {key: "listPrice", label: "Advertised price in ₹", max: 10_000_000},
] as const;

export const insightMetrics = [
  {key: "instagramReach", label: "Instagram accounts reached", max: 1_000_000_000},
  {key: "instagramProfileVisits", label: "Instagram profile visits", max: 1_000_000_000},
  {key: "youtubeViews", label: "YouTube views", max: 1_000_000_000},
  {key: "googleCallClicks", label: "Google Business call clicks", max: 1_000_000_000},
  {key: "googleWebsiteClicks", label: "Google Business website clicks", max: 1_000_000_000},
  {key: "googleMessageClicks", label: "Google Business message clicks", max: 1_000_000_000},
] as const;

export type PublicValues = Partial<Record<typeof publicMetrics[number]["key"], number>> & {
  model: string; warranty: string; evidence: string;
};
export type InsightValues = Partial<Record<typeof insightMetrics[number]["key"], number>>;
export type MarketWeek = {
  profileId: string;
  week: string;
  publicValues: PublicValues | null;
  insightValues: InsightValues | null;
};
export type MarketData = { profiles: MarketProfile[]; weeks: MarketWeek[] };

export function monday(day: string) {
  const weekday = new Date(day + "T00:00:00Z").getUTCDay();
  return afterDays(day, -((weekday + 6) % 7));
}

export function secureLink(value: string) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
