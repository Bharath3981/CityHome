import { toBanner } from "./cms";

jest.mock("server-only", () => ({}));

const answer = (data: object) => ({ results: [{ data }] });

it("reads the banner", () => {
  expect(toBanner(answer({ eyebrow: "Sale", headline: "Winter deals", linkUrl: "/c/furniture", linkLabel: "Shop" }))).toEqual({
    eyebrow: "Sale",
    headline: "Winter deals",
    link: { href: "/c/furniture", label: "Shop" },
  });
});

it("is nothing without a headline or content", () => {
  for (const response of [null, {}, { results: [] }, answer({ eyebrow: "x" }), answer({ headline: 5 })]) expect(toBanner(response)).toBeNull();
});

it("drops a link that leaves the shop", () => {
  for (const linkUrl of ["https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)"]) {
    expect(toBanner(answer({ headline: "Hi", linkUrl, linkLabel: "Go" }))?.link).toBeNull();
  }
});
