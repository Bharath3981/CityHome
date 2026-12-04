import { apiQuery, pageHref, readFilters } from "./filters";

describe("filters in the address", () => {
  it("turns any address into valid filters", () => {
    expect(readFilters({ sort: "hack", page: "-3", max: "abc" })).toEqual({ colors: [], brands: [], maxDollars: null, inStock: false, sort: "featured", page: 1 });
  });

  it("asks the API in cents, with every chosen color", () => {
    const query = apiQuery("sofas", readFilters({ color: ["Navy", "Oat"], max: "800", stock: "1" }));
    expect(query.getAll("color")).toEqual(["Navy", "Oat"]);
    expect(query.get("maxPrice")).toBe("80000");
    expect(query.get("inStock")).toBe("true");
  });

  it("keeps the filters in page links, and leaves out defaults", () => {
    const filters = readFilters({ color: "Navy" });
    expect(pageHref("/c/sofas", filters, 2)).toBe("/c/sofas?color=Navy&page=2");
    expect(pageHref("/c/sofas", readFilters({}), 1)).toBe("/c/sofas");
  });
});
