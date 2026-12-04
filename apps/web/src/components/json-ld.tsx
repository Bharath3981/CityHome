// Structured data for search engines. "<" is escaped so that no text in the data can close the script tag.
export function JsonLd({ data }: Readonly<{ data: object }>) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
