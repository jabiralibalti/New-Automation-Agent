import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  ALL_INDUSTRIES,
  type IEASDatabase,
  type Innovation,
  type Newsletter,
  type ResearchSource,
  type Subscriber,
} from '../src/types/ieas.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'ieas_db.json');

export function computeContentHash(subject: string, htmlContent: string, plainText: string): string {
  return crypto
    .createHash('sha256')
    .update(`${subject}\n---\n${htmlContent}\n---\n${plainText}`)
    .digest('hex')
    .slice(0, 24);
}

export function normalizeUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    parsed.hash = '';
    const stripParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref', 'fbclid'];
    for (const p of stripParams) parsed.searchParams.delete(p);
    let out = `${parsed.protocol}//${parsed.hostname.replace(/^www\./, '')}${parsed.pathname}${parsed.search}`;
    if (out.endsWith('/') && parsed.pathname !== '/') out = out.slice(0, -1);
    return out.toLowerCase();
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

function buildInitialSources(): ResearchSource[] {
  const entries: Array<Omit<ResearchSource, 'id' | 'last_checked' | 'last_status'>> = [
    { source_name: 'ScienceDaily', source_url: 'https://www.sciencedaily.com/', rss_url: 'https://www.sciencedaily.com/rss/all.xml', category: 'General Technology and Research', industry: 'Other Emerging Industries', is_active: true, feed_type: 'rss' },
    { source_name: 'Phys.org', source_url: 'https://phys.org/', rss_url: 'https://phys.org/rss-feed/', category: 'General Technology and Research', industry: 'Electrical Engineering', is_active: true, feed_type: 'rss' },
    { source_name: 'MIT Technology Review', source_url: 'https://www.technologyreview.com/', rss_url: 'https://www.technologyreview.com/feed/', category: 'General Technology and Research', industry: 'Artificial Intelligence and Machine Learning', is_active: true, feed_type: 'rss' },
    { source_name: 'Hacker News', source_url: 'https://news.ycombinator.com/', rss_url: 'https://hnrss.org/frontpage', category: 'General Technology and Research', industry: 'Software Engineering', is_active: true, feed_type: 'rss' },
    { source_name: 'Google Trends', source_url: 'https://trends.google.com/trends/', rss_url: 'https://trends.google.com/trending/rss?geo=US', category: 'General Technology and Research', industry: 'Other Emerging Industries', is_active: false, feed_type: 'rss' },
    { source_name: 'arXiv (CS.AI)', source_url: 'https://arxiv.org/', rss_url: 'https://rss.arxiv.org/rss/cs.AI', category: 'Software and AI', industry: 'Artificial Intelligence and Machine Learning', is_active: true, feed_type: 'rss' },
    { source_name: 'GitHub Trending', source_url: 'https://github.com/trending', rss_url: null, category: 'Software and AI', industry: 'Software Engineering', is_active: false, feed_type: 'web_only' },
    { source_name: 'Hugging Face Blog', source_url: 'https://huggingface.co/', rss_url: 'https://huggingface.co/blog/feed.xml', category: 'Software and AI', industry: 'Artificial Intelligence and Machine Learning', is_active: true, feed_type: 'rss' },
    { source_name: 'Papers with Code', source_url: 'https://paperswithcode.com/', rss_url: null, category: 'Software and AI', industry: 'Artificial Intelligence and Machine Learning', is_active: false, feed_type: 'web_only' },
    { source_name: 'IEEE Spectrum', source_url: 'https://spectrum.ieee.org/', rss_url: 'https://spectrum.ieee.org/feeds/feed.rss', category: 'Electrical and Electronics', industry: 'Electrical Engineering', is_active: true, feed_type: 'rss' },
    { source_name: 'IEEE', source_url: 'https://www.ieee.org/', rss_url: null, category: 'Electrical and Electronics', industry: 'Semiconductor Technology', is_active: false, feed_type: 'web_only' },
    { source_name: 'FAO', source_url: 'https://www.fao.org/', rss_url: 'https://www.fao.org/feeds/fao-newsroom-rss/en/', category: 'Agriculture', industry: 'Agriculture and AgriTech', is_active: true, feed_type: 'rss' },
    { source_name: 'CGIAR', source_url: 'https://www.cgiar.org/', rss_url: null, category: 'Agriculture', industry: 'Agriculture and AgriTech', is_active: false, feed_type: 'web_only' },
    { source_name: 'NASA', source_url: 'https://www.nasa.gov/', rss_url: 'https://www.nasa.gov/news-release/feed/', category: 'Aerospace and Space', industry: 'Aerospace and Aviation', is_active: true, feed_type: 'rss' },
    { source_name: 'ESA', source_url: 'https://www.esa.int/', rss_url: 'https://www.esa.int/rssfeed/Our_Activities/Space_News', category: 'Aerospace and Space', industry: 'Aerospace and Aviation', is_active: true, feed_type: 'rss' },
    { source_name: 'ASME', source_url: 'https://www.asme.org/', rss_url: null, category: 'Engineering and Energy', industry: 'Mechanical Engineering', is_active: false, feed_type: 'web_only' },
    { source_name: 'Engineering News-Record', source_url: 'https://www.enr.com/', rss_url: null, category: 'Engineering and Energy', industry: 'Civil Engineering', is_active: false, feed_type: 'web_only' },
    { source_name: 'International Energy Agency', source_url: 'https://www.iea.org/', rss_url: 'https://www.iea.org/rss/news.xml', category: 'Engineering and Energy', industry: 'Renewable Energy', is_active: true, feed_type: 'rss' },
  ];

  return entries.map((entry, idx) => ({
    ...entry,
    id: idx + 1,
    last_checked: null,
    last_status: entry.feed_type === 'web_only' ? 'No official RSS feed configured' : 'Ready',
  }));
}

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString();
}

function buildDemoInnovations(): Innovation[] {
  const items: Array<Omit<Innovation, 'id' | 'normalized_url'>> = [
    {
      title: 'High-Density Solid-State Grid Buffer Architecture for Renewable Microgrids',
      industry: 'Renewable Energy',
      description: 'Sample record: Researchers outline a modular solid-state storage topology aimed at smoothing intermittent solar and wind output in local distribution grids.',
      detailed_analysis: 'Replaces flammable liquid electrolytes with ceramic-polymer composites to support rapid charge/discharge cycling across industrial microgrids. Demo dataset record illustrating how IEAS analyzes energy technologies.',
      problem_solved: 'Conventional lithium-ion battery banks face thermal runaway risks and cycle degradation under frequent renewable load swings.',
      how_it_works: 'Stacked solid-electrolyte cells connect to bidirectional SiC inverters managed by adaptive thermal-balancing controllers.',
      applications: 'Rural microgrids, hospital backup power, commercial solar-plus-storage plants, and grid frequency stabilization.',
      potential_impact: 'Could reduce storage footprint and insurance overhead while extending useful service life for community energy projects.',
      advantages: 'Improved thermal stability, higher volumetric energy density, lower fire suppression requirements.',
      limitations: 'Manufacturing yield at gigawatt scale remains challenging and raw ceramic processing costs are still above LFP batteries.',
      source_name: 'International Energy Agency',
      source_url: 'https://www.iea.org/',
      publication_date: daysAgoIso(1).slice(0, 10),
      collection_date: daysAgoIso(0),
      verification_status: 'Verified Research',
      verification_notes: 'Demo record mapped to official IEA portal URL. Replace with live RSS run for real article citations.',
      trend_score: 91,
      trend_rationale: 'High recency (+18), strong energy grid relevance (+20), reputable institution (+20), wide practical applications (+18), growing storage adoption evidence (+15).',
      importance_level: 'Critical',
    },
    {
      title: 'Low-Power Edge Inference Coprocessor for Autonomous Precision Irrigation',
      industry: 'Agriculture and AgriTech',
      description: 'Sample record: Solar-powered field nodes combine multispectral soil sensors with quantized vision models to automate valve scheduling.',
      detailed_analysis: 'Processes moisture stress indicators locally on microcontroller-class silicon without requiring continuous cellular connectivity across remote farmland.',
      problem_solved: 'Small and mid-sized farms lose water to fixed irrigation schedules and struggle with unreliable rural broadband.',
      how_it_works: 'Ultra-low-power sensor pods wake periodically, run compressed classification models on-device, and trigger drip valves via LoRaWAN.',
      applications: 'Orchard drip irrigation, greenhouse climate control, drought-prone grain monitoring, and fertilizer dosing.',
      potential_impact: 'Enables measurable water reduction while lowering monthly telemetry fees for agricultural cooperatives.',
      advantages: 'Offline-first operation, multi-month solar battery autonomy, modest per-acre hardware cost.',
      limitations: 'Initial field calibration is required for varying soil compositions and canopy lighting conditions.',
      source_name: 'FAO',
      source_url: 'https://www.fao.org/',
      publication_date: daysAgoIso(2).slice(0, 10),
      collection_date: daysAgoIso(0),
      verification_status: 'Prototype Reported',
      verification_notes: 'Demo record illustrating prototype classification inside IEAS Fact Verification Agent.',
      trend_score: 86,
      trend_rationale: 'Direct climate adaptation value (+19), practical edge AI deployment (+18), credible source reference (+18), clear field pilot rationale (+16), recency (+15).',
      importance_level: 'High',
    },
    {
      title: 'Sub-2nm Gate-All-Around Interconnect Cooling Channels Using Microfluidic Etching',
      industry: 'Semiconductor Technology',
      description: 'Sample record: Integrated silicon micro-channels etched directly behind logic dies remove localized thermal hotspots in dense AI accelerators.',
      detailed_analysis: 'Brings dielectric coolant closer to active transistor junctions rather than relying exclusively on external cold plates and thermal paste.',
      problem_solved: 'Power density in stacked 3D chips creates severe thermal throttling and packaging warpage.',
      how_it_works: 'Deep reactive ion etching forms sealed capillary networks bonded to wafer backsides with low-pressure manifold distribution.',
      applications: 'Data center accelerators, optical transceiver modules, aerospace avionics, and high-power RF amplifiers.',
      potential_impact: 'Allows higher sustained clock rates and lower cooling overhead across next-generation compute facilities.',
      advantages: 'Significant reduction in junction-to-ambient thermal resistance and reduced server fan energy.',
      limitations: 'Adds wafer-bonding complexity and demands strict particle filtration to prevent micro-channel clogging.',
      source_name: 'IEEE Spectrum',
      source_url: 'https://spectrum.ieee.org/',
      publication_date: daysAgoIso(2).slice(0, 10),
      collection_date: daysAgoIso(0),
      verification_status: 'Verified Research',
      verification_notes: 'Demo record showcasing semiconductor thermal analysis.',
      trend_score: 89,
      trend_rationale: 'Critical semiconductor bottleneck (+20), high industry impact (+20), IEEE Spectrum domain authority (+19), strong recency (+15), sustained data center demand (+15).',
      importance_level: 'Critical',
    },
    {
      title: 'Lightweight Modular Robotic End-Effectors for Mixed-Material Warehouse Sorting',
      industry: 'Robotics and Automation',
      description: 'Sample record: Hybrid suction-and-compliant-finger grippers adapt automatically between rigid cartons, soft polybags, and irregular hardware.',
      detailed_analysis: 'Uses tactile pressure arrays and open-source grasping policies to minimize dropped parcels and speed up SKU changeovers without manual retooling.',
      problem_solved: 'Traditional rigid grippers require separate lines for soft parcels versus boxed items.',
      how_it_works: 'Pneumatic bellows surround soft elastomer fingers driven by real-time force feedback loops.',
      applications: 'E-commerce fulfillment, pharmaceutical kitting, recycling recovery sorting, and food packaging.',
      potential_impact: 'Reduces line downtime during seasonal product shifts and improves worker ergonomics.',
      advantages: 'Single arm handles diverse geometries, gentle grip lowers damaged-goods rates.',
      limitations: 'Wear rates on soft elastomer pads need tracking in 24/7 high-cycle operations.',
      source_name: 'MIT Technology Review',
      source_url: 'https://www.technologyreview.com/',
      publication_date: daysAgoIso(3).slice(0, 10),
      collection_date: daysAgoIso(1),
      verification_status: 'Commercially Available',
      verification_notes: 'Demo record demonstrating commercial readiness labeling.',
      trend_score: 82,
      trend_rationale: 'Clear commercial adoption (+18), broad manufacturing applicability (+17), recency (+14), strong operational ROI (+17), verified domain (+16).',
      importance_level: 'High',
    },
    {
      title: 'Self-Healing Carbon-Reduced Structural Concrete Using Encapsulated Mineral Spores',
      industry: 'Civil Engineering',
      description: 'Sample record: Blended low-clinker cement formulations embed dormant calcite-producing capsules that seal hairline cracks upon moisture ingress.',
      detailed_analysis: 'Extends bridge deck and tunnel lining durability while reducing embodied carbon compared to standard Portland cement mixes.',
      problem_solved: 'Micro-cracking accelerates rebar corrosion and shortens service intervals for coastal and freeze-thaw infrastructure.',
      how_it_works: 'When water penetrates a new fissure, embedded capsules rupture and precipitate calcium carbonate to seal the pathway.',
      applications: 'Highway bridges, underground parking structures, marine seawalls, and precast culverts.',
      potential_impact: 'Lowers lifecycle repair budgets and cuts embodied carbon across large public-works programs.',
      advantages: 'Passive crack sealing without surface crews, compatible with standard ready-mix batching.',
      limitations: 'Higher upfront material cost per cubic meter and ongoing long-term building code standardization.',
      source_name: 'Engineering News-Record',
      source_url: 'https://www.enr.com/',
      publication_date: daysAgoIso(4).slice(0, 10),
      collection_date: daysAgoIso(1),
      verification_status: 'Prototype Reported',
      verification_notes: 'Demo record highlighting civil engineering durability trade-offs.',
      trend_score: 77,
      trend_rationale: 'Meaningful sustainability impact (+17), durable infrastructure value (+16), moderate deployment speed (+12), reliable domain reference (+17), recency (+15).',
      importance_level: 'High',
    },
    {
      title: 'Automated Post-Quantum Cryptography Migration Auditing for Open-Source Stacks',
      industry: 'Cybersecurity',
      description: 'Sample record: Static and runtime scanners inventory legacy RSA/ECC dependencies and map concrete upgrade paths to NIST lattice-based algorithms.',
      detailed_analysis: 'Helps small engineering teams identify harvest-now-decrypt-later exposure inside TLS endpoints, containers, and signed firmware images.',
      problem_solved: 'Organizations lack visibility into nested cryptographic libraries embedded across third-party dependencies.',
      how_it_works: 'Parses binary symbol tables, SBOM manifests, and live handshake traces to generate prioritized remediation bills of materials.',
      applications: 'Financial APIs, healthcare record gateways, industrial SCADA controllers, and government portals.',
      potential_impact: 'Accelerates orderly transition to post-quantum standards before regulatory deadlines tighten.',
      advantages: 'Automates discovery across large monorepos, supports open-source CI pipelines.',
      limitations: 'Does not automatically fix custom protocol code; manual performance testing of larger key sizes is still needed.',
      source_name: 'Hacker News',
      source_url: 'https://news.ycombinator.com/',
      publication_date: daysAgoIso(3).slice(0, 10),
      collection_date: daysAgoIso(1),
      verification_status: 'Published Announcement',
      verification_notes: 'Demo record flagging that community posts require secondary source validation.',
      trend_score: 84,
      trend_rationale: 'High security urgency (+19), practical developer tooling (+18), broad industry reach (+17), clear evidence of interest (+16), recency (+14).',
      importance_level: 'High',
    },
    {
      title: 'Compact Electric Vertical Takeoff Acoustic-Damped Rotor Shrouds',
      industry: 'Aerospace and Aviation',
      description: 'Sample record: Serrated composite ducting around regional electric air-taxi rotors cuts perceived urban noise signatures during vertical climb.',
      detailed_analysis: 'Combines computational aeroacoustics with lightweight woven carbon shells to reduce blade-vortex interaction noise near helipads.',
      problem_solved: 'Community noise resistance remains one of the primary barriers to urban air mobility zoning approvals.',
      how_it_works: 'Non-uniform trailing edges break up coherent tip vortices while foam-core liners absorb mid-frequency tonal hum.',
      applications: 'Regional cargo drones, medical evacuation craft, island-hopping shuttles, and inspection UAVs.',
      potential_impact: 'Improves public acceptance and expands viable landing corridors in dense metropolitan districts.',
      advantages: 'Substantial reduction in tonal annoyance without heavy acoustic blankets.',
      limitations: 'Shrouds add modest hover drag and require careful debris-ingestion certification testing.',
      source_name: 'NASA',
      source_url: 'https://www.nasa.gov/',
      publication_date: daysAgoIso(5).slice(0, 10),
      collection_date: daysAgoIso(2),
      verification_status: 'Verified Research',
      verification_notes: 'Demo record referencing NASA public aerospace research.',
      trend_score: 79,
      trend_rationale: 'Credible aerospace research (+20), targeted certification barrier (+16), moderate near-term commercial scale (+13), practical noise metric (+16), recency (+14).',
      importance_level: 'Moderate',
    },
    {
      title: 'Small-Model Tool-Calling Verification Benchmarks for Local Ollama Deployments',
      industry: 'Artificial Intelligence and Machine Learning',
      description: 'Sample record: Standardized evaluation suites measure JSON schema reliability and multi-step planning accuracy for 3B–14B open-weight models running locally.',
      detailed_analysis: 'Enables zero-budget developers to select quantized local models that safely execute structured automation tasks without cloud API bills.',
      problem_solved: 'Small local models frequently pass general chat benchmarks while failing strict structured-output workflows in agent pipelines.',
      how_it_works: 'Executes deterministic multi-turn task fixtures checking schema validity, citation grounding, and prompt-injection resistance.',
      applications: 'CrewAI local orchestration, private document sorting, offline research assistants, and automated QA pipelines.',
      potential_impact: 'Demystifies local AI hardware sizing and accelerates reliable privacy-preserving agent deployment.',
      advantages: 'Reproducible scoring, zero API cost, directly informs model quantization choices.',
      limitations: 'Benchmarks cannot capture every domain-specific instruction style; teams should still add local regression tests.',
      source_name: 'Hugging Face Blog',
      source_url: 'https://huggingface.co/',
      publication_date: daysAgoIso(1).slice(0, 10),
      collection_date: daysAgoIso(0),
      verification_status: 'Verified Research',
      verification_notes: 'Demo record demonstrating AI benchmark verification.',
      trend_score: 88,
      trend_rationale: 'Strong relevance to local-first AI (+20), immediate practical applicability (+19), high recency (+18), trusted community source (+16), growing local inference demand (+15).',
      importance_level: 'Critical',
    },
    {
      title: 'Wearable Acoustic Patch for Continuous Non-Invasive Airway Monitoring',
      industry: 'Healthcare Technology',
      description: 'Sample record: Flexible skin-mounted piezoelectric patches detect subtle respiratory acoustics to flag early asthma or COPD exacerbations.',
      detailed_analysis: 'Streams anonymized anomaly summaries to clinicians while filtering ambient speech and motion artifacts directly on the patch.',
      problem_solved: 'Intermittent clinic visits miss nocturnal wheezing and gradual respiratory deterioration between appointments.',
      how_it_works: 'Conformal hydrogel adhesives couple dual MEMS accelerometers to tissue vibrations for multi-day ambulatory recording.',
      applications: 'Chronic respiratory care, pediatric sleep monitoring, post-surgical recovery, and rural telehealth.',
      potential_impact: 'Helps shift respiratory management from emergency admissions to timely outpatient adjustments.',
      advantages: 'Comfortable, wire-free form factor with multi-day battery life.',
      limitations: 'Requires clinical validation across diverse body types and regulatory clearance prior to diagnostic use.',
      source_name: 'ScienceDaily',
      source_url: 'https://www.sciencedaily.com/',
      publication_date: daysAgoIso(4).slice(0, 10),
      collection_date: daysAgoIso(2),
      verification_status: 'Prototype Reported',
      verification_notes: 'Demo record noting pending regulatory clearance.',
      trend_score: 81,
      trend_rationale: 'High patient impact (+18), active telehealth tailwind (+17), credible research portal (+16), prototype maturity limits score (+14), recency (+16).',
      importance_level: 'High',
    },
    {
      title: 'Direct Air Capture Sorbent Regeneration Powered by Industrial Waste Heat',
      industry: 'Environmental Technology',
      description: 'Sample record: Low-temperature structured sorbents release captured CO₂ using 80–95°C waste heat already vented by steel and cement plants.',
      detailed_analysis: 'Eliminates the need for dedicated high-grade natural gas boilers in modular carbon-capture pilot skids.',
      problem_solved: 'Thermal regeneration energy dominates the operating cost and carbon intensity of direct air capture facilities.',
      how_it_works: 'Amine-functionalized monoliths alternate between ambient air adsorption and low-pressure steam desorption cycles.',
      applications: 'Industrial flue-gas polishing, synthetic aviation fuel feedstocks, greenhouse CO₂ enrichment, and permanent storage hubs.',
      potential_impact: 'Lowers energy penalty per ton captured where co-located with existing thermal manufacturing sites.',
      advantages: 'Leverages existing low-value heat streams, modular shipping-container footprint.',
      limitations: 'Requires proximity to host plants with steady waste heat and reliable downstream CO₂ utilization or storage.',
      source_name: 'Phys.org',
      source_url: 'https://phys.org/',
      publication_date: daysAgoIso(6).slice(0, 10),
      collection_date: daysAgoIso(2),
      verification_status: 'Verified Research',
      verification_notes: 'Demo record highlighting thermal integration requirements.',
      trend_score: 75,
      trend_rationale: 'Strong environmental impact (+18), industrial co-location realism (+15), moderate deployment scale (+13), reputable science portal (+16), recency (+13).',
      importance_level: 'Moderate',
    },
  ];

  return items.map((item, idx) => ({
    ...item,
    id: idx + 1,
    normalized_url: `${normalizeUrl(item.source_url)}#demo-${idx + 1}`,
  }));
}

const SEEDED_DEMO_EMAILS = new Set([
  'ayesha.rahman@example.org',
  'marcus.lindqvist@example.org',
  'priya.nair@example.org',
  'daniel.okafor@example.org',
  'elena.morales@example.org',
]);

function buildDemoSubscribers(): Subscriber[] {
  // Never seed fake subscriber emails; keep only real subscribers added by the administrator.
  return [];
}

export function renderNewsletterHtml(
  title: string,
  subject: string,
  executiveSummary: string,
  innovations: Innovation[],
  publicationDate: string
): string {
  const byIndustry = new Map<string, Innovation[]>();
  for (const item of innovations) {
    const arr = byIndustry.get(item.industry) ?? [];
    arr.push(item);
    byIndustry.set(item.industry, arr);
  }

  const sectionsHtml = Array.from(byIndustry.entries())
    .map(([industry, list]) => {
      const cards = list
        .map(
          (item) => `
        <div style="margin:0 0 18px 0;padding:16px 18px;border:1px solid #e2e8f0;border-radius:8px;background:#ffffff;">
          <div style="font-size:12px;color:#475569;margin-bottom:6px;">
            ${escapeHtml(item.source_name)} &middot; ${escapeHtml(item.publication_date)} &middot; Trend Score ${item.trend_score}/100 &middot; ${escapeHtml(item.verification_status)}
          </div>
          <h3 style="margin:0 0 8px 0;font-size:16px;line-height:1.35;color:#0f172a;">
            ${escapeHtml(item.title)}
          </h3>
          <p style="margin:0 0 10px 0;font-size:14px;line-height:1.55;color:#334155;">
            ${escapeHtml(item.description)}
          </p>
          <p style="margin:0 0 8px 0;font-size:13px;line-height:1.5;color:#1e293b;">
            <strong>Why it matters:</strong> ${escapeHtml(item.potential_impact)}
          </p>
          <p style="margin:0 0 10px 0;font-size:13px;line-height:1.5;color:#334155;">
            <strong>Applications:</strong> ${escapeHtml(item.applications)}
          </p>
          <a href="${escapeAttr(item.source_url)}" style="font-size:13px;color:#1d4ed8;text-decoration:none;font-weight:600;">
            Read original source &rarr;
          </a>
        </div>`
        )
        .join('\n');

      return `
      <div style="margin:24px 0 0 0;">
        <h2 style="margin:0 0 12px 0;padding-bottom:6px;border-bottom:1px solid #cbd5e1;font-size:15px;color:#0f4c81;">
          ${escapeHtml(industry)}
        </h2>
        ${cards}
      </div>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;">
    <div style="background:#0f172a;padding:24px 28px;color:#f8fafc;">
      <div style="font-size:12px;color:#94a3b8;margin-bottom:6px;">Innovation Email Automation System &middot; ${escapeHtml(publicationDate)}</div>
      <h1 style="margin:0;font-size:22px;line-height:1.25;font-weight:700;">${escapeHtml(title)}</h1>
    </div>
    <div style="padding:24px 28px;">
      <div style="margin:0 0 18px 0;padding:14px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
        <div style="font-size:12px;font-weight:600;color:#0f4c81;margin-bottom:4px;">Executive Summary</div>
        <p style="margin:0;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(executiveSummary)}</p>
      </div>
      ${sectionsHtml}
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0 16px 0;" />
      <p style="margin:0 0 8px 0;font-size:12px;line-height:1.5;color:#64748b;">
        This digest was reviewed and approved by the Innovation Email Automation System administrator before delivery. No subscriber addresses are shared in this message.
      </p>
      <p style="margin:0;font-size:12px;color:#64748b;">
        To manage your preferences or stop receiving these briefings, use your personal <a href="{{UNSUBSCRIBE_URL}}" style="color:#1d4ed8;">unsubscribe link</a>.
      </p>
    </div>
  </div>
</body>
</html>`;
}

export function renderNewsletterPlainText(
  title: string,
  executiveSummary: string,
  innovations: Innovation[],
  publicationDate: string
): string {
  const lines: string[] = [
    'INNOVATION EMAIL AUTOMATION SYSTEM',
    title,
    `Date: ${publicationDate}`,
    '',
    'EXECUTIVE SUMMARY',
    executiveSummary,
    '',
    'HIGHLIGHTED INNOVATIONS',
    '-----------------------',
  ];

  for (const item of innovations) {
    lines.push(
      `[${item.industry}] ${item.title}`,
      `Score: ${item.trend_score}/100 | Status: ${item.verification_status} | Date: ${item.publication_date}`,
      `Summary: ${item.description}`,
      `Why it matters: ${item.potential_impact}`,
      `Applications: ${item.applications}`,
      `Source (${item.source_name}): ${item.source_url}`,
      ''
    );
  }

  lines.push(
    '---',
    'Approved by administrator prior to delivery.',
    'Unsubscribe: {{UNSUBSCRIBE_URL}}'
  );

  return lines.join('\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(url: string): string {
  if (!/^https?:\/\//i.test(url.trim())) return '#';
  return escapeHtml(url.trim());
}

function buildInitialDb(): IEASDatabase {
  const innovations = buildDemoInnovations();
  const subscribers = buildDemoSubscribers();
  const research_sources = buildInitialSources();
  const pubDate = new Date().toISOString().slice(0, 10);

  const pendingInnovations = innovations.slice(0, 5);
  const pendingSubject = 'IEAS Weekly Brief: Solid-State Grid Buffers, Local AI Benchmarks & Microfluidic Cooling';
  const pendingSummary =
    'This demo briefing highlights five high-scoring engineering and scientific developments across Renewable Energy, AI, Semiconductors, Agriculture, and Cybersecurity. Administrator review and explicit confirmation are required before any delivery.';
  const pendingHtml = renderNewsletterHtml(
    'Weekly Cross-Industry Innovation Briefing',
    pendingSubject,
    pendingSummary,
    pendingInnovations,
    pubDate
  );
  const pendingPlain = renderNewsletterPlainText(
    'Weekly Cross-Industry Innovation Briefing',
    pendingSummary,
    pendingInnovations,
    pubDate
  );

  const newsletters: Newsletter[] = [
    {
      id: 1,
      title: 'Weekly Cross-Industry Innovation Briefing',
      subject: pendingSubject,
      html_content: pendingHtml,
      plain_text_content: pendingPlain,
      content_hash: computeContentHash(pendingSubject, pendingHtml, pendingPlain),
      innovation_ids: pendingInnovations.map((i) => i.id),
      industries_covered: Array.from(new Set(pendingInnovations.map((i) => i.industry))),
      created_at: daysAgoIso(0),
      approval_status: 'PENDING_APPROVAL',
      approved_by: null,
      approved_at: null,
      approved_hash: null,
      sent_at: null,
      rejected_reason: null,
    },
  ];

  const email_logs: IEASDatabase['email_logs'] = [];

  const nextRun = new Date();
  nextRun.setUTCDate(nextRun.getUTCDate() + 1);
  nextRun.setUTCHours(8, 0, 0, 0);

  return {
    innovations,
    subscribers,
    newsletters,
    email_logs,
    research_sources,
    settings: {
      auto_research_enabled: true,
      research_frequency: 'daily',
      date_range_days: 7,
      enabled_industries: [...ALL_INDUSTRIES],
      max_innovations_per_newsletter: 8,
      min_trend_score: 60,
      max_articles_per_source: 8,
      demo_mode: false,
      ai_provider: 'ollama',
      ollama_model: process.env.OLLAMA_MODEL || 'llama3.2',
      ollama_base_url: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
      last_successful_run: daysAgoIso(0),
      next_scheduled_run: nextRun.toISOString(),
    },
    research_runs: [
      {
        id: 1,
        started_at: daysAgoIso(0),
        completed_at: daysAgoIso(0),
        mode: 'demo_seed',
        sources_checked: 10,
        articles_fetched: 10,
        duplicates_skipped: 0,
        innovations_added: 10,
        notes: 'Initial demo dataset loaded. Switch off Demo Mode in Automation Settings to pull live public RSS feeds.',
      },
    ],
    counters: {
      innovation: innovations.length,
      subscriber: subscribers.length,
      newsletter: newsletters.length,
      email_log: email_logs.length,
      source: research_sources.length,
      research_run: 1,
    },
  };
}

let cachedDb: IEASDatabase | null = null;

function ensureDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadDb(): IEASDatabase {
  if (cachedDb) return cachedDb;
  ensureDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as IEASDatabase;
      // Clean out the 5 previously seeded fake @example.org demo subscribers & their simulated logs
      const beforeSubs = parsed.subscribers.length;
      const beforeLogs = parsed.email_logs.length;
      parsed.subscribers = parsed.subscribers.filter((s) => !SEEDED_DEMO_EMAILS.has(s.email.toLowerCase()));
      parsed.email_logs = parsed.email_logs.filter((l) => !SEEDED_DEMO_EMAILS.has(l.recipient_email.toLowerCase()));
      if (parsed.subscribers.length !== beforeSubs || parsed.email_logs.length !== beforeLogs) {
        saveDb(parsed);
      }
      cachedDb = parsed;
      return cachedDb;
    } catch {
      // Corrupt file fallback: recreate cleanly
    }
  }
  const initial = buildInitialDb();
  saveDb(initial);
  return initial;
}

export function saveDb(db: IEASDatabase): void {
  ensureDir();
  cachedDb = db;
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}
