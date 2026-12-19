import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
  SelectFilter,
  SelectInput,
  SelectEmpty,
  SelectList,
} from "@/registry/default/select/select";

const countries = [
  { label: "Argentina", value: "ar" },
  { label: "Australia", value: "au" },
  { label: "Brazil", value: "br" },
  { label: "Canada", value: "ca" },
  { label: "France", value: "fr" },
  { label: "Germany", value: "de" },
  { label: "India", value: "in" },
  { label: "Japan", value: "jp" },
  { label: "Mexico", value: "mx" },
  { label: "Netherlands", value: "nl" },
  { label: "Spain", value: "es" },
  { label: "United Kingdom", value: "gb" },
  { label: "United States", value: "us" },
];

export default function SelectWithFilter() {
  return (
    <SelectFilter>
      <Select items={countries}>
        <SelectTrigger className="w-56">
          <SelectValue placeholder="Select a country" />
        </SelectTrigger>
        <SelectContent>
          <SelectInput aria-label="Search countries" placeholder="Search..." />
          <SelectEmpty>No countries found.</SelectEmpty>
          <SelectList>
            {countries.map((country) => (
              <SelectItem key={country.value} value={country.value}>
                {country.label}
              </SelectItem>
            ))}
          </SelectList>
        </SelectContent>
      </Select>
    </SelectFilter>
  );
}
