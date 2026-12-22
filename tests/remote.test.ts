import { describe, expect, it } from "vitest";

import { detectFormat, nameFromUrl, parseRemoteUrl } from "$lib/utils/remote";

describe("detectFormat", () => {
	it("prefers Content-Type over extension", () => {
		expect(detectFormat("text/turtle; charset=utf-8", "https://x.org/a.owl", "")).toBe("turtle");
		expect(detectFormat("application/rdf+xml", "https://x.org/a.ttl", "")).toBe("rdfxml");
	});

	it("falls back to file extension for generic Content-Type", () => {
		expect(detectFormat("text/plain", "https://x.org/onto.ttl", "")).toBe("turtle");
		expect(detectFormat("application/octet-stream", "https://x.org/onto.OWL", "")).toBe("rdfxml");
		expect(detectFormat(null, "https://x.org/onto.rdf", "")).toBe("rdfxml");
	});

	it("sniffs content when neither header nor extension decide", () => {
		expect(detectFormat("text/plain", "https://x.org/onto", '  <?xml version="1.0"?>')).toBe("rdfxml");
		expect(detectFormat(null, "https://x.org/onto", "<rdf:RDF xmlns:rdf=...>")).toBe("rdfxml");
		expect(detectFormat(null, "https://x.org/onto", "@prefix ex: <http://ex.org/> .")).toBe("turtle");
		expect(detectFormat(null, "https://x.org/onto", "<http://ex.org/a> a <http://ex.org/B> .")).toBe("turtle");
	});
});

describe("nameFromUrl", () => {
	it("uses the last path segment without extension", () => {
		expect(nameFromUrl("https://x.org/path/my%20onto.ttl?v=1")).toBe("my onto");
		expect(nameFromUrl("https://x.org/ns/pizza/")).toBe("pizza");
	});

	it("falls back to the hostname", () => {
		expect(nameFromUrl("https://x.org/")).toBe("x.org");
	});
});

describe("parseRemoteUrl", () => {
	it("accepts http(s) and rejects other protocols or invalid input", () => {
		expect(parseRemoteUrl(" https://x.org/a.ttl ").href).toBe("https://x.org/a.ttl");
		expect(() => parseRemoteUrl("file:///etc/passwd")).toThrow("Unsupported URL protocol");
		expect(() => parseRemoteUrl("javascript:alert(1)")).toThrow("Unsupported URL protocol");
		expect(() => parseRemoteUrl("not a url")).toThrow("Invalid URL");
	});
});
