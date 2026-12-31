import Parser from 'rss-parser';
import {
  type IEASDatabase,
  type ImportanceLevel,
  type Innovation,
  type ResearchRunLog,
  type VerificationStatus,
} from '../src/types/ieas.ts';
import { normalizeUrl, saveDb } from './db.ts';

const rssParser = new Parser({
  timeout: 9000,
  headers: {
    'User-Agent': 'IEAS-Research-Collector/1.0 (+educational-open-source)',
    Accept: 'application/rss+xml, application/xml, text/xml, */*',
  },
});

const INDUSTRY_KEYWORDS: Array<{ industry: string; terms: string[] }> = [
  { industry: 'Artificial Intelligence and Machine Learning', terms: ['ai', 'llm', 'machine learning', 'neural', 'transformer', 'deep learning', 'model', 'diffusion', 'agent', 'inference', 'benchmark', 'gpt', 'reasoning'] },
  { industry: 'Semiconductor Technology', terms: ['chip', 'semiconductor', 'transistor', 'wafer', 'tsmc', 'lithography', 'silicon', 'processor', 'gpu', 'cpu', 'npu', 'nand', 'dram', 'asic', 'photonics'] },
  { industry: 'Robotics and Automation', terms: ['robot', 'humanoid', 'actuator', 'gripper', 'drone', 'autonomous', 'cobot', 'lidar', 'manipulation', 'automation'] },
  { industry: 'Renewable Energy', terms: ['solar', 'wind turbine', 'battery', 'solid-state', 'hydrogen', 'grid', 'fusion', 'photovoltaic', 'perovskite', 'energy storage', 'electrolyzer', 'geothermal'] },
  { industry: 'Agriculture and AgriTech', terms: ['agriculture', 'crop', 'soil', 'irrigation', 'farm', 'agritech', 'livestock', 'harvest', 'seed', 'fertilizer', 'fao', 'drought'] },
  { industry: 'Aerospace and Aviation', terms: ['nasa', 'esa', 'spacecraft', 'rocket', 'orbit', 'satellite', 'aviation', 'aircraft', 'lunar', 'mars', 'aerospace', 'propulsion', 'telescope', 'asteroid', 'exoplanet'] },
  { industry: 'Healthcare Technology', terms: ['hospital', 'diagnostic', 'patient', 'wearable', 'clinical', 'medical', 'imaging', 'mri', 'surgical', 'telehealth', 'therapy', 'heart', 'brain', 'cancer'] },
  { industry: 'Biotechnology', terms: ['crispr', 'gene', 'protein', 'dna', 'rna', 'vaccine', 'biotech', 'microbiome', 'enzyme', 'cell', 'synthetic biology', 'antibiotic', 'molecular'] },
  { industry: 'Cybersecurity', terms: ['security', 'cyber', 'vulnerability', 'encryption', 'cryptography', 'ransomware', 'zero-day', 'phishing', 'quantum-safe', 'malware', 'authentication', 'cve'] },
  { industry: 'Software Engineering', terms: ['open source', 'compiler', 'database', 'kubernetes', 'rust', 'python', 'typescript', 'git', 'linux', 'developer', 'framework', 'browser', 'api', 'software'] },
  { industry: 'Automotive Technology', terms: ['electric vehicle', 'ev ', 'tesla', 'charging', 'automotive', 'self-driving', 'vehicle', 'car ', 'lidar', 'powertrain'] },
  { industry: 'Electrical Engineering', terms: ['electrical', 'inverter', 'circuit', 'transformer', 'voltage', 'antenna', 'radar', 'superconductor', 'power electronics', 'sensor'] },
  { industry: 'Mechanical Engineering', terms: ['turbine', 'bearing', 'fluid', 'thermal', 'heat exchanger', 'engine', 'mechanical', 'aerodynamic', 'actuator', 'fatigue'] },
  { industry: 'Civil Engineering', terms: ['concrete', 'bridge', 'tunnel', 'seismic', 'infrastructure', 'structural', 'dam', 'pavement', 'cement', 'earthquake'] },
  { industry: 'Construction Technology', terms: ['construction', 'bim', 'prefab', '3d-printed house', 'modular building', 'masonry', 'building material', 'rebar'] },
  { industry: 'Environmental Technology', terms: ['carbon', 'climate', 'water purification', 'desalination', 'recycling', 'microplastic', 'emissions', 'waste', 'pollution', 'direct air capture', 'biodiversity'] },
  { industry: 'Manufacturing and Industrial Automation', terms: ['manufacturing', 'factory', 'additive manufacturing', '3d printing', 'cnc', 'welding', 'supply chain', 'industrial', 'machining'] },
  { industry: 'Telecommunications', terms: ['5g', '6g', 'telecom', 'fiber optic', 'spectrum', 'wireless', 'starlink', 'satellite internet', 'latency', 'modem'] },
  { industry: 'Internet of Things (IoT)', terms: ['iot', 'smart sensor', 'lorawan', 'edge device', 'microcontroller', 'embedded', 'esp32', 'zigbee', 'matter'] },
];

const HIGH_TRUST_SOURCES = new Set([
  'NASA',
  'ESA',
  'International Energy Agency',
  'FAO',
  'IEEE Spectrum',
  'MIT Technology Review',
  'arXiv (CS.AI)',
  'ScienceDaily',
  'Phys.org',
  'Hugging Face Blog',
]);

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyIndustry(text: string, fallbackIndustry: string): string {
  const lower = text.toLowerCase();
  let bestIndustry = fallbackIndustry;
  let bestHits = 0;

  for (const entry of INDUSTRY_KEYWORDS) {
    let hits = 0;
    for (const term of entry.terms) {
      if (lower.includes(term)) hits += 1;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestIndustry = entry.industry;
    }
  }
  return bestIndustry;
}

function tokenSet(title: string): Set<string> {
  const stop = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'new', 'how', 'why', 'using', 'based']);
  const tokens = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !stop.has(t));
  return new Set(tokens);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  return intersection / (a.size + b.size - intersection);
}

function assessVerification(sourceName: string, text: string, pubDateStr: string): { status: VerificationStatus; notes: string } {
  const lower = text.toLowerCase();
  const hasDate = Boolean(pubDateStr && !Number.isNaN(Date.parse(pubDateStr)));
  if (lower.includes('commercially available') || lower.includes('launches') || lower.includes('shipping now') || lower.includes('released v')) {
    return {
      status: 'Commercially Available',
      notes: `Source ${sourceName} indicates commercial availability or release. Verify pricing and deployment requirements independently.`,
    };
  }
  if (lower.includes('prototype') || lower.includes('pilot') || lower.includes('demonstrates') || lower.includes('proof of concept')) {
    return {
      status: 'Prototype Reported',
      notes: `Described as a prototype or pilot stage in ${sourceName}. Further longitudinal testing may be needed before wide adoption.`,
    };
  }
  if (HIGH_TRUST_SOURCES.has(sourceName) && hasDate) {
    return {
      status: 'Verified Research',
      notes: `Collected directly from primary public feed (${sourceName}) with verified publication timestamp.`,
    };
  }
  if (!hasDate) {
    return {
      status: 'Needs Review',
      notes: `Missing or unparsed publication date from ${sourceName}. Review original link before featuring.`,
    };
  }
  return {
    status: 'Published Announcement',
    notes: `Public announcement collected from ${sourceName}; cross-check technical claims against original documentation.`,
  };
}

function scoreInnovation(
  sourceName: string,
  title: string,
  desc: string,
  pubDateStr: string,
  verificationStatus: VerificationStatus
): { score: number; rationale: string; importance: ImportanceLevel } {
  const text = `${title} ${desc}`.toLowerCase();
  let recency = 10;
  const parsed = Date.parse(pubDateStr);
  if (!Number.isNaN(parsed)) {
    const daysOld = Math.max(0, (Date.now() - parsed) / (1000 * 60 * 60 * 24));
    if (daysOld <= 1) recency = 20;
    else if (daysOld <= 3) recency = 17;
    else if (daysOld <= 7) recency = 14;
    else if (daysOld <= 14) recency = 11;
    else recency = 7;
  }

  const credibility = HIGH_TRUST_SOURCES.has(sourceName) ? 19 : 13;
  const significanceTerms = ['breakthrough', 'novel', 'first', 'record', 'milestone', 'efficiency', 'open-source', 'framework', 'benchmark', 'discovery'];
  const sigHits = significanceTerms.filter((t) => text.includes(t)).length;
  const significance = Math.min(20, 10 + sigHits * 3);

  const impactTerms = ['grid', 'energy', 'water', 'climate', 'cost', 'security', 'medical', 'clinical', 'scalable', 'industrial', 'autonomous', 'global'];
  const impactHits = impactTerms.filter((t) => text.includes(t)).length;
  const impact = Math.min(20, 10 + impactHits * 3);

  const practicalBonus = verificationStatus === 'Commercially Available' ? 12 : verificationStatus === 'Verified Research' ? 10 : 8;
  const lengthBonus = desc.length > 140 ? 9 : desc.length > 60 ? 6 : 3;

  const score = Math.max(35, Math.min(98, recency + credibility + significance + impact + practicalBonus + lengthBonus - 8));
  let importance: ImportanceLevel = 'Emerging';
  if (score >= 86) importance = 'Critical';
  else if (score >= 76) importance = 'High';
  else if (score >= 65) importance = 'Moderate';

  const rationale = `Recency (+${recency}/20), source credibility (+${credibility}/20), significance cues (+${significance}/20), impact signals (+${impact}/20), verification posture (${verificationStatus}).`;
  return { score, rationale, importance };
}

function buildAnalysisFields(title: string, desc: string, industry: string, sourceName: string) {
  const cleanDesc = desc || `Reported development in ${industry} published by ${sourceName}.`;
  const shortSummary = cleanDesc.length > 360 ? `${cleanDesc.slice(0, 357).trim()}...` : cleanDesc;
  return {
    description: shortSummary,
    detailed_analysis: `${cleanDesc} Collected from ${sourceName} and mapped to ${industry} by the automated research pipeline. Treat external article claims as untrusted input until reviewed in the Verification stage.`,
    problem_solved: `Addresses operational, efficiency, or technical bottlenecks referenced in ${industry} developments ("${title.slice(0, 80)}").`,
    how_it_works: `High-level details are summarized from the public feed excerpt. Open the original ${sourceName} source link for methodology, schematics, or peer-reviewed parameters.`,
    applications: `Relevant to teams working in ${industry}, applied R&D evaluation, and adjacent engineering workflows.`,
    potential_impact: `May influence design practices, tooling adoption, or research priorities within ${industry} depending on validation maturity.`,
    advantages: `Surfaced directly from an official public feed with traceable publication metadata.`,
    limitations: `RSS feed excerpts omit full experimental constraints; administrator review is recommended before newsletter distribution.`,
  };
}

export interface RunResearchOptions {
  mode?: 'live_rss' | 'demo_seed';
  maxPerSource?: number;
  selectedSourceIds?: number[];
}

export async function runResearchPipeline(
  db: IEASDatabase,
  options: RunResearchOptions = {}
): Promise<{ run: ResearchRunLog; added: Innovation[]; sourceErrors: Array<{ source: string; error: string }> }> {
  const startedAt = new Date().toISOString();
  const mode = options.mode ?? (db.settings.demo_mode ? 'demo_seed' : 'live_rss');
  const maxPerSource = Math.min(20, Math.max(1, options.maxPerSource ?? db.settings.max_articles_per_source));
  const enabledIndustries = new Set(db.settings.enabled_industries);

  const existingUrls = new Set(db.innovations.map((i) => i.normalized_url));
  const existingTitles = db.innovations.map((i) => tokenSet(i.title));

  const added: Innovation[] = [];
  const sourceErrors: Array<{ source: string; error: string }> = [];
  let sourcesChecked = 0;
  let articlesFetched = 0;
  let duplicatesSkipped = 0;

  if (mode === 'live_rss') {
    const activeSources = db.research_sources.filter((s) => {
      if (!s.rss_url || s.feed_type === 'web_only') return false;
      if (options.selectedSourceIds && options.selectedSourceIds.length > 0) {
        return options.selectedSourceIds.includes(s.id);
      }
      return s.is_active;
    });

    for (const source of activeSources) {
      sourcesChecked += 1;
      source.last_checked = new Date().toISOString();
      try {
        const feed = await rssParser.parseURL(source.rss_url!);
        const items = (feed.items ?? []).slice(0, maxPerSource);
        source.last_status = `OK (${items.length} items read)`;
        articlesFetched += items.length;

        for (const item of items) {
          const title = stripHtml(item.title ?? '');
          const link = (item.link ?? source.source_url).trim();
          if (!title || !/^https?:\/\//i.test(link)) continue;

          const normUrl = normalizeUrl(link);
          const tokens = tokenSet(title);
          const isDupTitle = existingTitles.some((t) => jaccardSimilarity(t, tokens) >= 0.65);

          if (existingUrls.has(normUrl) || isDupTitle) {
            duplicatesSkipped += 1;
            continue;
          }

          const rawSummary = stripHtml(item.contentSnippet ?? item.content ?? item.summary ?? '');
          const industry = classifyIndustry(`${title} ${rawSummary}`, source.industry);
          if (enabledIndustries.size > 0 && !enabledIndustries.has(industry)) {
            continue;
          }

          const pubDate = item.isoDate
            ? item.isoDate.slice(0, 10)
            : item.pubDate && !Number.isNaN(Date.parse(item.pubDate))
              ? new Date(item.pubDate).toISOString().slice(0, 10)
              : new Date().toISOString().slice(0, 10);

          const ver = assessVerification(source.source_name, `${title} ${rawSummary}`, pubDate);
          const sc = scoreInnovation(source.source_name, title, rawSummary, pubDate, ver.status);
          const analysis = buildAnalysisFields(title, rawSummary, industry, source.source_name);

          db.counters.innovation += 1;
          const record: Innovation = {
            id: db.counters.innovation,
            title,
            industry,
            ...analysis,
            source_name: source.source_name,
            source_url: link,
            normalized_url: normUrl,
            publication_date: pubDate,
            collection_date: new Date().toISOString(),
            verification_status: ver.status,
            verification_notes: ver.notes,
            trend_score: sc.score,
            trend_rationale: sc.rationale,
            importance_level: sc.importance,
          };

          db.innovations.unshift(record);
          added.push(record);
          existingUrls.add(normUrl);
          existingTitles.push(tokens);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Feed unavailable';
        source.last_status = `Unavailable: ${message.slice(0, 80)}`;
        sourceErrors.push({ source: source.source_name, error: message });
      }
    }
  } else {
    // Demo mode sample refresh
    sourcesChecked = 3;
    const today = new Date().toISOString().slice(0, 10);
    const demoCandidates = [
      {
        title: 'Closed-Loop Industrial Heat Pump Reaching 160°C Steam Output',
        industry: 'Manufacturing and Industrial Automation',
        description: 'Demo record: High-temperature refrigerant cycles upgrade waste plant heat into process steam for food, paper, and textile lines.',
        source_name: 'International Energy Agency',
        source_url: 'https://www.iea.org/',
        slug: `demo-heatpump-${today}`,
      },
      {
        title: 'LoRaWAN Structural Vibration Node for Aging Rural Bridges',
        industry: 'Internet of Things (IoT)',
        description: 'Demo record: Ultra-low-power triaxial accelerometers transmit modal drift alerts every six hours over long-range sub-GHz radio.',
        source_name: 'IEEE Spectrum',
        source_url: 'https://spectrum.ieee.org/',
        slug: `demo-bridge-iot-${today}`,
      },
      {
        title: 'Open-Source Cell-Free Enzyme Synthesis Protocol for Rapid Assay Testing',
        industry: 'Biotechnology',
        description: 'Demo record: Lyophilized cell-free reagents operate at room temperature to shorten diagnostic prototyping cycles in regional labs.',
        source_name: 'ScienceDaily',
        source_url: 'https://www.sciencedaily.com/',
        slug: `demo-cellfree-${today}`,
      },
    ];
    articlesFetched = demoCandidates.length;

    for (const c of demoCandidates) {
      const normUrl = `${normalizeUrl(c.source_url)}#${c.slug}`;
      if (existingUrls.has(normUrl)) {
        duplicatesSkipped += 1;
        continue;
      }
      if (enabledIndustries.size > 0 && !enabledIndustries.has(c.industry)) {
        continue;
      }
      const ver = assessVerification(c.source_name, `${c.title} ${c.description}`, today);
      const sc = scoreInnovation(c.source_name, c.title, c.description, today, ver.status);
      const analysis = buildAnalysisFields(c.title, c.description, c.industry, c.source_name);

      db.counters.innovation += 1;
      const record: Innovation = {
        id: db.counters.innovation,
        title: c.title,
        industry: c.industry,
        ...analysis,
        source_name: c.source_name,
        source_url: c.source_url,
        normalized_url: normUrl,
        publication_date: today,
        collection_date: new Date().toISOString(),
        verification_status: ver.status,
        verification_notes: 'Demo Mode record. Disable Demo Mode in Automation Settings to collect live RSS feeds.',
        trend_score: sc.score,
        trend_rationale: sc.rationale,
        importance_level: sc.importance,
      };
      db.innovations.unshift(record);
      added.push(record);
      existingUrls.add(normUrl);
    }
  }

  const completedAt = new Date().toISOString();
  db.counters.research_run += 1;
  const run: ResearchRunLog = {
    id: db.counters.research_run,
    started_at: startedAt,
    completed_at: completedAt,
    mode,
    sources_checked: sourcesChecked,
    articles_fetched: articlesFetched,
    duplicates_skipped: duplicatesSkipped,
    innovations_added: added.length,
    notes:
      mode === 'demo_seed'
        ? `Demo run added ${added.length} sample innovations (${duplicatesSkipped} duplicates skipped).`
        : `Live RSS run checked ${sourcesChecked} sources, fetched ${articlesFetched} items, added ${added.length} new innovations (${duplicatesSkipped} duplicates skipped, ${sourceErrors.length} feeds unreachable).`,
  };

  db.research_runs.unshift(run);
  if (db.research_runs.length > 50) db.research_runs.length = 50;
  db.settings.last_successful_run = completedAt;
  saveDb(db);

  return { run, added, sourceErrors };
}
