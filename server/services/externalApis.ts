import { GoogleGenAI } from '@google/genai';
import type { ExternalReference, PyPiPackageInfo } from '../../src/types.ts';
import { LRUCache } from '../algorithms/dsa.ts';

const seCache = new LRUCache<string, ExternalReference[]>(64);
const pypiCache = new LRUCache<string, PyPiPackageInfo>(64);

const aiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && aiClient);
}

/**
 * Search Stack Exchange API (Stack Overflow python tag) with timeout & LRU cache.
 */
export async function searchStackExchange(query: string): Promise<ExternalReference[]> {
  const clean = query.trim().slice(0, 120);
  if (!clean) return [];
  const cacheKey = clean.toLowerCase();
  const cached = seCache.get(cacheKey);
  if (cached) return cached;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const url = new URL('https://api.stackexchange.com/2.3/search/advanced');
    url.searchParams.set('order', 'desc');
    url.searchParams.set('sort', 'relevance');
    url.searchParams.set('q', clean);
    url.searchParams.set('tagged', 'python');
    url.searchParams.set('accepted', 'True');
    url.searchParams.set('site', 'stackoverflow');
    url.searchParams.set('pagesize', '3');

    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'PYTHONMATE-App/1.0' },
    });
    clearTimeout(timer);
    if (!res.ok) return [];

    const data = (await res.json()) as {
      items?: Array<{
        title?: string;
        link?: string;
        score?: number;
        is_answered?: boolean;
        answer_count?: number;
        accepted_answer_id?: number;
      }>;
    };

    const refs: ExternalReference[] = (data.items ?? [])
      .filter((item) => item.link && item.link.startsWith('https://'))
      .slice(0, 3)
      .map((item) => ({
        source: 'Stack Exchange',
        title: decodeHtmlEntities(item.title ?? 'Python Discussion'),
        summary: `Score ${item.score ?? 0} · ${item.answer_count ?? 0} answers${
          item.accepted_answer_id ? ' · Accepted answer available' : ''
        }`,
        url: item.link!,
        score: item.score,
        isAccepted: Boolean(item.accepted_answer_id),
      }));

    seCache.set(cacheKey, refs);
    return refs;
  } catch {
    return [];
  }
}

/**
 * Fetch live Python package metadata from PyPI JSON API.
 */
export async function fetchPyPiPackage(pkgName: string): Promise<PyPiPackageInfo | null> {
  const sanitized = pkgName.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  if (!sanitized || sanitized.length > 80) return null;
  const cached = pypiCache.get(sanitized);
  if (cached) return cached;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`https://pypi.org/pypi/${encodeURIComponent(sanitized)}/json`, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'PYTHONMATE-App/1.0' },
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const json = (await res.json()) as {
      info?: {
        name?: string;
        version?: string;
        summary?: string;
        home_page?: string;
        project_url?: string;
        license?: string;
        requires_python?: string;
        author?: string;
        project_urls?: Record<string, string>;
      };
    };
    const info = json.info;
    if (!info?.name) return null;

    const urls = info.project_urls ?? {};
    const safeUrl = (candidate?: string) =>
      candidate && /^https?:\/\//i.test(candidate) ? candidate : '';

    const pkg: PyPiPackageInfo = {
      name: info.name,
      version: info.version ?? 'unknown',
      summary: info.summary ?? 'No summary provided on PyPI.',
      homePage: safeUrl(info.home_page) || safeUrl(urls.Homepage) || `https://pypi.org/project/${info.name}/`,
      projectUrl: safeUrl(info.project_url) || `https://pypi.org/project/${info.name}/`,
      license: (info.license ?? 'See project page').slice(0, 60),
      requiresPython: info.requires_python ?? 'Any',
      author: (info.author ?? 'Community maintainers').slice(0, 60),
      documentationUrl: safeUrl(urls.Documentation) || safeUrl(urls.Docs) || undefined,
    };
    pypiCache.set(sanitized, pkg);
    return pkg;
  } catch {
    return null;
  }
}

/**
 * Curated official Python docs links matched by topic/query.
 */
export function lookupOfficialDocs(query: string): ExternalReference[] {
  const q = query.toLowerCase();
  const catalog: Array<{ match: string[]; title: string; summary: string; url: string }> = [
    { match: ['list', 'tuple', 'dict', 'set', 'comprehension', 'pop', 'append'], title: 'Data Structures — Python 3 Documentation', summary: 'Official guide to lists, tuples, dictionaries, sets, and comprehensions.', url: 'https://docs.python.org/3/tutorial/datastructures.html' },
    { match: ['for', 'while', 'if', 'elif', 'loop', 'def', 'function', 'lambda'], title: 'More Control Flow Tools — Python 3 Documentation', summary: 'Authoritative docs for conditionals, loops, functions, arguments, and lambdas.', url: 'https://docs.python.org/3/tutorial/controlflow.html' },
    { match: ['class', 'oop', 'inherit', 'self', 'init', 'object', 'generator'], title: 'Classes & Generators — Python 3 Documentation', summary: 'Official reference for Python classes, inheritance, scopes, and generators.', url: 'https://docs.python.org/3/tutorial/classes.html' },
    { match: ['error', 'exception', 'try', 'except', 'indexerror', 'keyerror', 'typeerror', 'valueerror', 'nameerror'], title: 'Built-in Exceptions — Python 3 Documentation', summary: 'Complete hierarchy and causes for standard Python exceptions.', url: 'https://docs.python.org/3/library/exceptions.html' },
    { match: ['file', 'open', 'json', 'csv', 'path'], title: 'Input and Output — Python 3 Documentation', summary: 'Reading/writing files safely with context managers and formatting strings.', url: 'https://docs.python.org/3/tutorial/inputoutput.html' },
    { match: ['async', 'await', 'asyncio'], title: 'asyncio — Asynchronous I/O', summary: 'Coroutines, tasks, and concurrent I/O with Python’s event loop.', url: 'https://docs.python.org/3/library/asyncio.html' },
    { match: ['regex', 're'], title: 're — Regular expression operations', summary: 'Pattern matching, searching, and substitution with raw strings.', url: 'https://docs.python.org/3/library/re.html' },
    { match: ['venv', 'pip', 'install', 'virtual'], title: 'Installing Python Modules & venv', summary: 'Managing isolated environments and installing packages cleanly.', url: 'https://docs.python.org/3/installing/index.html' },
  ];

  const matched = catalog
    .filter((item) => item.match.some((kw) => q.includes(kw)))
    .slice(0, 2)
    .map((item) => ({
      source: 'Python Docs' as const,
      title: item.title,
      summary: item.summary,
      url: item.url,
    }));

  if (matched.length === 0) {
    matched.push({
      source: 'Python Docs',
      title: 'The Python Tutorial — Official Docs',
      summary: 'Authoritative Python 3 language reference and beginner-friendly guide.',
      url: 'https://docs.python.org/3/tutorial/index.html',
    });
  }
  return matched;
}

/**
 * Optional server-side Gemini synthesis using the modern Interactions API
 * (`gemini-helium`, `store: false`). Used strictly when requested or when local
 * KB confidence is low and GEMINI_API_KEY is available in the server environment.
 */
export async function synthesizeWithTutorModel(
  prompt: string,
  systemInstruction: string
): Promise<string | null> {
  if (!aiClient) return null;
  try {
    const interaction = await aiClient.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    return interaction.output_text?.trim() || null;
  } catch (err) {
    console.error('Optional tutor synthesis unavailable:', err instanceof Error ? err.message : err);
    return null;
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}
