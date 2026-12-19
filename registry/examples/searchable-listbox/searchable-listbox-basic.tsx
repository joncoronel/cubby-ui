import { SearchableListbox } from "@/registry/default/searchable-listbox/searchable-listbox";

// `keywords` let a city or an abbreviation find its zone.
const timeZones = [
  {
    value: "Pacific/Honolulu",
    label: "Hawaii Time",
    keywords: ["Honolulu", "HST"],
  },
  {
    value: "America/Anchorage",
    label: "Alaska Time",
    keywords: ["Anchorage", "AKST"],
  },
  {
    value: "America/Los_Angeles",
    label: "Pacific Time",
    keywords: ["Los Angeles", "Vancouver", "PST"],
  },
  {
    value: "America/Denver",
    label: "Mountain Time",
    keywords: ["Denver", "Calgary", "MST"],
  },
  {
    value: "America/Chicago",
    label: "Central Time",
    keywords: ["Chicago", "Mexico City", "CST"],
  },
  {
    value: "America/New_York",
    label: "Eastern Time",
    keywords: ["New York", "Toronto", "EST"],
  },
  {
    value: "America/Sao_Paulo",
    label: "Brasília Time",
    keywords: ["São Paulo", "Rio de Janeiro", "BRT"],
  },
  {
    value: "Europe/London",
    label: "Greenwich Mean Time",
    keywords: ["London", "Dublin", "GMT"],
  },
  {
    value: "Europe/Paris",
    label: "Central European Time",
    keywords: ["Paris", "Berlin", "Madrid", "CET"],
  },
  {
    value: "Europe/Athens",
    label: "Eastern European Time",
    keywords: ["Athens", "Helsinki", "EET"],
  },
  {
    value: "Asia/Dubai",
    label: "Gulf Standard Time",
    keywords: ["Dubai", "Abu Dhabi", "GST"],
  },
  {
    value: "Asia/Kolkata",
    label: "India Standard Time",
    keywords: ["Mumbai", "Delhi", "IST"],
  },
  {
    value: "Asia/Shanghai",
    label: "China Standard Time",
    keywords: ["Shanghai", "Beijing", "CST"],
  },
  {
    value: "Asia/Tokyo",
    label: "Japan Standard Time",
    keywords: ["Tokyo", "Osaka", "JST"],
  },
  {
    value: "Australia/Sydney",
    label: "Australian Eastern Time",
    keywords: ["Sydney", "Melbourne", "AEST"],
  },
  {
    value: "Pacific/Auckland",
    label: "New Zealand Time",
    keywords: ["Auckland", "Wellington", "NZST"],
  },
];

export default function SearchableListboxBasic() {
  return (
    <SearchableListbox
      label="Time zone"
      placeholder="Search zones or cities…"
      items={timeZones}
      defaultValue="America/New_York"
      className="w-72"
    />
  );
}
