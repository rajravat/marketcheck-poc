const fields = ["postcode", "radius", "make", "model", "variant", "minPrice", "maxPrice", "minYear", "maxYear", "maxMiles", "fuel_type", "transmission", "body_type", "base_ext_color", "doors", "seating_capacity", "sort", "page"] as const;
type Field = typeof fields[number];
type Filters = Partial<Record<Field, string>>;
type Car = {
  id: string; title: string; make: string; model: string; variant: string;
  year?: number; price?: number; miles?: number; fuel: string; transmission: string;
  body: string; colour: string; doors: string; seats: string; engine: string;
  ulez?: boolean; writeoff: string; photos: string[]; dealer: string; city: string;
  postcode: string; phone: string; website: string; listingUrl: string;
  distance?: number; description: string; features: string[]; expired: boolean;
};
const sorts: Record<string, [string, string]> = {
  nearest: ["dist", "asc"], priceAsc: ["price", "asc"], priceDesc: ["price", "desc"],
  mileage: ["miles", "asc"], newest: ["first_seen", "desc"],
};
const resultWindow = 1500;
const categories = ["make", "model", "variant", "fuel_type", "transmission", "body_type", "base_ext_color", "doors", "seating_capacity"] as const;
type Category = typeof categories[number];
type Option = { value: string; count: number };
const sections = ["location", "car", "budget", "age", "specs"] as const;
type Section = typeof sections[number];
const defaultSections: Section[] = [...sections];
const sectionOf: Partial<Record<Field, Section>> = { postcode: "location", radius: "location", make: "car", model: "car", variant: "car", minPrice: "budget", maxPrice: "budget", minYear: "age", maxYear: "age", maxMiles: "age", fuel_type: "specs", transmission: "specs", body_type: "specs", base_ext_color: "specs", doors: "specs", seating_capacity: "specs" };
function parseSections(value: unknown): Section[] {
  if (typeof value !== "string" || !value) return [...defaultSections];
  const list = value.split(",");
  if (!list.every(v => (sections as readonly string[]).includes(v))) throw new SearchError("Unknown filter section.");
  return sections.filter(v => list.includes(v));
}
type FilterCounts = {
  total: number;
  sections: Section[];
  options: Partial<Record<Category, Option[]>>;
  price?: Record<string, number>;
  miles?: Record<string, number>;
  years?: Option[];
  nearest?: number;
};
const priceSteps = [500, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000, 12500, 15000, 17500, 20000, 25000, 30000, 35000, 40000, 50000, 60000, 75000, 100000, 150000, 250000];
const mileageSteps = [1000, 5000, 10000, 15000, 20000, 30000, 40000, 50000, 60000, 80000, 100000, 125000, 150000, 200000];
const radii = [10, 25, 50, 100, 200, 500];
const nationwideRadius = 1000;
// Range counts are stored as "cars at or above edge"; inclusive [min, max] needs edges at min and max + 1.
function rangeEdges(steps: number[], min?: string, max?: string) {
  const edges = new Set([0]);
  for (const step of steps) { edges.add(step); edges.add(step + 1); }
  if (min) edges.add(Number(min));
  if (max) edges.add(Number(max) + 1);
  return [...edges].sort((a, b) => a - b);
}
function countBetween(atOrAbove: Record<string, number>, min?: number, max?: number) {
  const low = atOrAbove[String(min ?? 0)];
  const high = max === undefined ? 0 : atOrAbove[String(max + 1)];
  return low === undefined || high === undefined ? undefined : Math.max(0, low - high);
}
function yearsBetween(years: Option[], min?: number, max?: number) {
  return years.reduce((sum, { value, count }) => Number(value) >= (min ?? 0) && Number(value) <= (max ?? Infinity) ? sum + count : sum, 0);
}
const labels: Partial<Record<Field, string>> = { postcode: "Postcode", radius: "Miles radius", make: "Make", model: "Model", variant: "Variant", minPrice: "Minimum price", maxPrice: "Maximum price", minYear: "From year", maxYear: "To year", maxMiles: "Maximum mileage", fuel_type: "Fuel", transmission: "Gearbox", body_type: "Body", base_ext_color: "Colour", doors: "Doors", seating_capacity: "Seats" };
class SearchError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
function parseFilters(input: Record<string, string | string[] | undefined>): Filters {
  const f: Filters = {};
  for (const key of fields) {
    const value = input[key];
    if (Array.isArray(value)) throw new SearchError("Please use one value for each filter.");
    if (value?.trim()) {
      if (value.length > 120 || /[<>\u0000-\u001f,]/.test(value)) throw new SearchError("A filter contains an invalid value.");
      f[key] = value.trim();
    }
  }
  if (f.postcode) {
    f.postcode = f.postcode.toUpperCase().replace(/\s/g, "");
    if (!/^(GIR0AA|[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2})$/.test(f.postcode)) throw new SearchError("Enter a full UK postcode, for example SW1A 1AA.");
    f.postcode = `${f.postcode.slice(0, -3)} ${f.postcode.slice(-3)}`;
  }
  const bounds: Partial<Record<Field, [number, number]>> = { radius: [1, 500], minPrice: [0, 10000000], maxPrice: [0, 10000000], minYear: [1900, new Date().getFullYear() + 1], maxYear: [1900, new Date().getFullYear() + 1], maxMiles: [0, 2000000], page: [1, Math.ceil(resultWindow / 24)], doors: [1, 9], seating_capacity: [1, 99] };
  for (const [k, [min, max]] of Object.entries(bounds)) {
    const value = f[k as Field];
    if (value && (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max)) throw new SearchError(`${labels[k as Field] ?? k} must be a whole number between ${min.toLocaleString("en-GB")} and ${max.toLocaleString("en-GB")}.`);
  }
  if (f.radius && !f.postcode) throw new SearchError("Add a postcode before choosing a distance.");
  for (const [min, max, name] of [["minPrice", "maxPrice", "price"], ["minYear", "maxYear", "year"]] as const) {
    if (f[min] && f[max] && Number(f[min]) > Number(f[max])) throw new SearchError(`Minimum ${name} cannot be greater than maximum ${name}.`);
  }
  if (f.model && !f.make || f.variant && !f.model) throw new SearchError("Choose a make and model before a variant.");
  if (f.sort && !sorts[f.sort]) throw new SearchError("Choose a supported sort order.");
  if (f.sort === "nearest" && !f.postcode) throw new SearchError("Add a postcode to sort by nearest.");
  return f;
}
function query(f: Filters) {
  const p = new URLSearchParams();
  for (const k of fields) if (f[k]) p.set(k, f[k]!);
  return p.toString();
}
function money(value?: number) { return value === undefined ? "Price on request" : new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 }).format(value); }
function safeUrl(value: unknown, domain = false): string {
  if (typeof value !== "string" || value.length > 4000) return "";
  try {
    const u = new URL(domain && !value.includes("://") ? `https://${value}` : value);
    if (u.protocol !== "https:" || u.username || u.password || /api[_-]?key|token|secret|mc_(?:test|live)_/i.test(u.href)) return "";
    return u.href;
  } catch { return ""; }
}
export { fields, sorts, resultWindow, categories, sections, defaultSections, sectionOf, parseSections, priceSteps, mileageSteps, radii, nationwideRadius, labels, SearchError, parseFilters, query, money, safeUrl, rangeEdges, countBetween, yearsBetween, type Field, type Filters, type Car, type Category, type Option, type FilterCounts, type Section };
