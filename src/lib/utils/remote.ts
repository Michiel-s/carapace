import { toast } from "svelte-sonner";

import { BUILTIN_PREFIX_TO_NS } from "$lib/constants/namespaces";
import { createLogger } from "$lib/logger";
import { tabsStore } from "$lib/stores/tabs.svelte";
import { rdfXmlToTurtle } from "$lib/utils/rdfxml";

const logger = createLogger("remote");

export type RemoteFormat = "turtle" | "rdfxml";

export interface RemoteOntology {
	name: string;
	turtle: string;
}

const TURTLE_MIME_TYPES = ["text/turtle", "application/x-turtle"];
const RDFXML_MIME_TYPES = ["application/rdf+xml", "application/owl+xml", "application/xml", "text/xml"];

/** Content-Type first, then file extension, then sniff the content. */
export function detectFormat(contentType: string | null, url: string, content: string): RemoteFormat {
	const mime = contentType?.split(";")[0].trim().toLowerCase() ?? "";
	if (TURTLE_MIME_TYPES.includes(mime)) return "turtle";
	if (RDFXML_MIME_TYPES.includes(mime)) return "rdfxml";

	const path = new URL(url).pathname.toLowerCase();
	if (path.endsWith(".ttl")) return "turtle";
	if (/\.(rdf|owl|xml)$/.test(path)) return "rdfxml";

	const head = content.trimStart();
	if (head.startsWith("<?xml") || /^<rdf:RDF[\s>]/.test(head)) return "rdfxml";

	return "turtle";
}

/** Last path segment without extension, falling back to the hostname. */
export function nameFromUrl(url: string): string {
	const parsed = new URL(url);
	const segment = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).pop() ?? "");
	return segment.replace(/\.(ttl|rdf|owl|xml)$/i, "") || parsed.hostname;
}

export function parseRemoteUrl(input: string): URL {
	let url: URL;
	try {
		url = new URL(input.trim());
	} catch {
		throw new Error(`Invalid URL: ${input}`);
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") {
		throw new Error(`Unsupported URL protocol: ${url.protocol}`);
	}
	return url;
}

export async function fetchOntology(input: string): Promise<RemoteOntology> {
	const url = parseRemoteUrl(input);

	let response: Response;
	try {
		response = await fetch(url, {
			headers: { Accept: "text/turtle, application/rdf+xml;q=0.9, */*;q=0.1" }
		});
	} catch (error) {
		// Browsers surface CORS rejections as a generic network TypeError.
		throw new Error(`Could not fetch ${url.href} (network error or blocked by CORS)`, { cause: error });
	}
	if (!response.ok) {
		throw new Error(`Could not fetch ${url.href} (HTTP ${response.status})`);
	}

	const content = await response.text();
	if (!content.trim()) {
		throw new Error(`Empty response from ${url.href}`);
	}

	const finalUrl = response.url || url.href;
	const format = detectFormat(response.headers.get("Content-Type"), finalUrl, content);
	const turtle = format === "rdfxml" ? await rdfXmlToTurtle(content, finalUrl, BUILTIN_PREFIX_TO_NS) : content;

	logger.debug("Remote Ontology Fetched", { url: finalUrl, format });
	return { name: nameFromUrl(finalUrl), turtle };
}

/** Fetches the ontology at `url` and opens it in a new tab. Returns whether it succeeded. */
export async function importOntologyFromUrl(url: string): Promise<boolean> {
	const toastId = toast.loading(`Loading ${url}`);
	try {
		const { name, turtle } = await fetchOntology(url);
		tabsStore.addTab(name, turtle);
		toast.success(`Loaded ${name}`, { id: toastId });
		return true;
	} catch (error) {
		toast.error(error instanceof Error ? error.message : "Failed to load ontology from URL", { id: toastId });
		logger.error("Import From URL Failed", error);
		return false;
	}
}
