export type VerificationStatus =
  | 'Verified Research'
  | 'Published Announcement'
  | 'Prototype Reported'
  | 'Commercially Available'
  | 'Needs Review';

export type ImportanceLevel = 'Critical' | 'High' | 'Moderate' | 'Emerging';

export type NewsletterStatus =
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'SENDING'
  | 'SENT'
  | 'REJECTED'
  | 'FAILED'
  | 'DRAFT';

export type DeliveryStatus = 'SENT' | 'SIMULATED' | 'FAILED';

export interface Innovation {
  id: number;
  title: string;
  industry: string;
  description: string;
  detailed_analysis: string;
  problem_solved: string;
  how_it_works: string;
  applications: string;
  potential_impact: string;
  advantages: string;
  limitations: string;
  source_name: string;
  source_url: string;
  normalized_url: string;
  publication_date: string;
  collection_date: string;
  verification_status: VerificationStatus;
  verification_notes: string;
  trend_score: number;
  trend_rationale: string;
  importance_level: ImportanceLevel;
}

export interface Subscriber {
  id: number;
  name: string;
  email: string;
  subscription_status: 'active' | 'inactive' | 'unsubscribed';
  consent_timestamp: string;
  subscription_date: string;
  preferred_industries: string[];
}

export interface Newsletter {
  id: number;
  title: string;
  subject: string;
  html_content: string;
  plain_text_content: string;
  content_hash: string;
  innovation_ids: number[];
  industries_covered: string[];
  created_at: string;
  approval_status: NewsletterStatus;
  approved_by: string | null;
  approved_at: string | null;
  approved_hash: string | null;
  sent_at: string | null;
  rejected_reason: string | null;
  delivery_summary?: {
    total: number;
    sent: number;
    simulated: number;
    failed: number;
  };
}

export interface EmailLog {
  id: number;
  newsletter_id: number;
  subscriber_id: number;
  recipient_email: string;
  delivery_status: DeliveryStatus;
  error_message: string | null;
  sent_at: string;
}

export interface ResearchSource {
  id: number;
  source_name: string;
  source_url: string;
  rss_url: string | null;
  category: string;
  industry: string;
  is_active: boolean;
  feed_type: 'rss' | 'api' | 'web_only';
  last_checked: string | null;
  last_status: string | null;
}

export interface AutomationSettings {
  auto_research_enabled: boolean;
  research_frequency: 'daily' | 'weekly' | 'twice_daily' | 'manual';
  date_range_days: number;
  enabled_industries: string[];
  max_innovations_per_newsletter: number;
  min_trend_score: number;
  max_articles_per_source: number;
  demo_mode: boolean;
  ai_provider: 'ollama' | 'gemini_optional';
  ollama_model: string;
  ollama_base_url: string;
  last_successful_run: string | null;
  next_scheduled_run: string | null;
}

export interface ResearchRunLog {
  id: number;
  started_at: string;
  completed_at: string;
  mode: 'live_rss' | 'demo_seed';
  sources_checked: number;
  articles_fetched: number;
  duplicates_skipped: number;
  innovations_added: number;
  notes: string;
}

export interface IEASDatabase {
  innovations: Innovation[];
  subscribers: Subscriber[];
  newsletters: Newsletter[];
  email_logs: EmailLog[];
  research_sources: ResearchSource[];
  settings: AutomationSettings;
  research_runs: ResearchRunLog[];
  counters: {
    innovation: number;
    subscriber: number;
    newsletter: number;
    email_log: number;
    source: number;
    research_run: number;
  };
}

export interface DashboardSummary {
  total_innovations: number;
  collected_today: number;
  industries_covered: number;
  verified_innovations: number;
  pending_newsletters: number;
  active_subscribers: number;
  total_emails_sent: number;
  avg_trend_score: number;
  smtp_configured: boolean;
  recent_runs: ResearchRunLog[];
  recent_innovations: Innovation[];
  pending_queue: Newsletter[];
}

export interface PythonFileNode {
  path: string;
  folder: string;
  name: string;
  size: number;
  description: string;
}

export const ALL_INDUSTRIES: string[] = [
  'Electrical Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Software Engineering',
  'Artificial Intelligence and Machine Learning',
  'Agriculture and AgriTech',
  'Robotics and Automation',
  'Renewable Energy',
  'Healthcare Technology',
  'Biotechnology',
  'Aerospace and Aviation',
  'Automotive Technology',
  'Construction Technology',
  'Environmental Technology',
  'Manufacturing and Industrial Automation',
  'Telecommunications',
  'Cybersecurity',
  'Internet of Things (IoT)',
  'Semiconductor Technology',
  'Other Emerging Industries',
];
