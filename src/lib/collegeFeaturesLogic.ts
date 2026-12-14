import type {
  AlumniEndowmentPledge,
  BlockedIpEntry,
  CmsCategory,
  CmsDatabase,
  CmsDocument,
  CmsPage,
  CmsUser,
  Conference,
  ConferenceRegistration,
  ConferenceSubmission,
  ContributorMember,
  CreditsPageConfig,
  Department,
  DepartmentSubPage,
  DocumentCategoryItem,
  DocumentSectionType,
  EmailDispatchLogEntry,
  EmailPushConfig,
  FeedbackEntry,
  FeedbackSectionConfig,
  FooterConfig,
  GrievancePortalConfig,
  GrievanceTicket,
  HeaderConfig,
  HeaderPortalMenuItem,
  HeroSlide,
  HitCounterStats,
  NewsArticleItem,
  NewsArticlesData,
  NewsArticlesPortalConfig,
  NewspaperCutoutItem,
  PendingContentRevision,
  PlacementsData,
  PlacementNotice,
  PlacementStory,
  PlacementYearStat,
  PressCoverageData,
  PressCoveragePortalConfig,
  ResearchPatentItem,
  ResearchPortfolioData,
  ResearchProjectItem,
  SanctionedIntakeProgram,
  SecurityConfig,
  SeoSettings,
  SiteSettings,
  SocialMediaLink,
  SocialSharingConfig,
  SportsData,
  FacilitiesData,
  TenderNotice,
  TenderPortalConfig,
  TendersData,
  UserRole,
  VisitorLogEntry,
  EurekaCommentItem,
  EurekaData,
  EurekaPortalConfig,
  EurekaPostItem,
} from '../types/cms';
import {
  DEFAULT_SECURITY_CONFIG,
  DEFAULT_SEO_SETTINGS,
  createSeedHitCounter,
  createSeedVisitorLogs,
} from './securityAndSeoLogic';
import { normalizeLanguages } from './translatorLogic';
import { DEFAULT_TTS_CONFIG, normalizeTtsConfig } from './ttsReaderLogic';
import {
  LOCKED_CREATOR_NAME,
  LOCKED_CREATOR_PREFIX,
} from './creatorCreditLock';

export const CURRENT_SCHEMA_VERSION = 20;

export const CONTRIBUTOR_ROLE_PRESETS = [
  'Creator',
  'Lead Developer',
  'Core Contributor',
  'UI/UX Designer',
  'Content Maintainer',
  'Faculty Advisor',
] as const;

export const DEFAULT_HEADER_CONFIG: HeaderConfig = {
  showTopUtilityBar: true,
  utilityTagline: 'Autonomous Engineering Campus',
  showRegulatoryCodes: true,
  showAdminButton: true,
  showInstituteCodeBadge: true,
  showSearchBar: true,
  showStatutoryBar: true,
  statutoryBarLabel: 'Statutory & Quick Access:',
};

export const DEFAULT_FOOTER_CONFIG: FooterConfig = {
  showContactBlock: true,
  copyrightText: '',
  complianceNote: 'Compliant with UGC Guidelines on Public Self-Disclosure (NEP 2020).',
  showBottomLinks: true,
  bottomBarLinks: [
    { label: 'Campus Facilities', url: '/facilities' },
    { label: 'Tenders & Notices', url: '/tenders' },
    { label: 'News Articles', url: '/news-articles' },
    { label: 'Eureka Practices', url: '/eureka' },
    { label: 'Press & Newspaper Cutouts', url: '/press-coverage' },
    { label: 'Sports & Gymkhana', url: '/sports' },
    { label: 'Conferences & Events', url: '/conferences' },
    { label: 'Training & Placements', url: '/placements' },
    { label: 'Alumni Network', url: '/alumni' },
    { label: 'RTI Cell', url: '/page/rti-disclosure' },
    { label: 'Grievance Redressal', url: '/grievance' },
    { label: 'Developers & Contributors', url: '/credits' },
    { label: 'Staff CMS Login', url: '/admin' },
  ],
  showCreatorCreditBar: true,
  creatorCreditLabel: LOCKED_CREATOR_PREFIX,
  creatorCreditName: LOCKED_CREATOR_NAME,
  creatorCreditUrl: '/credits',
};

export const DEFAULT_CREDITS_PAGE_CONFIG: CreditsPageConfig = {
  eyebrow: 'Portal Architecture & Attribution',
  pageTitle: 'Platform Creators, Developers & Contributors',
  pageSubtitle:
    'Meet the system architects, full-stack engineers, institutional coordinators, and content contributors who designed, built, and maintain the official web portal.',
  projectVersion: '2026 Enterprise Release',
  releaseYear: '2026',
  organizationCredit: 'Institutional Web & Digital Systems Cell',
  licenseNote: 'Built for UGC Public Self-Disclosure, Autonomous Governance & Security Compliance.',
  acknowledgementsHtml:
    '<p>This institutional digital portal was engineered to deliver transparent UGC NEP 2020 self-disclosure, departmental microsites, examination updates, research &amp; placement portals, and hardened RBAC administration. Every contributor, developer, faculty coordinator, and department administrator listed here plays an ongoing role in keeping public academic information accurate, accessible, and secure.</p>',
  isShareable: true,
  showContributorsSection: true,
  showTechStackSection: true,
  contributors: [
    {
      id: 1,
      name: 'Institutional Web & ERP Engineering Team',
      role: 'Platform Creator & Systems Architect',
      category: 'Creator',
      affiliation: 'Centre for Digital Governance & Campus IT',
      email: 'webmaster@coe.sveri.ac.in',
      websiteUrl: '',
      githubUrl: '',
      linkedinUrl: '',
      photoUrl: '',
      bio: 'Conceptualized the modular UGC-compliant architecture, RBAC governance workflow, Super Admin content moderation queue, and full-stack backup/security stack.',
      contributions: 'System Architecture · Security Shield · Dual-Stack React & PHP/MySQL Engine',
      isActive: true,
      sortOrder: 1,
    },
    {
      id: 2,
      name: 'Departmental CMS & IQAC Content Cell',
      role: 'Editorial Coordinators & Disclosure Leads',
      category: 'Core Contributor',
      affiliation: 'Internal Quality Assurance Cell (IQAC) & HOD Desk',
      email: 'iqac@coe.sveri.ac.in',
      websiteUrl: '',
      githubUrl: '',
      linkedinUrl: '',
      photoUrl: '',
      bio: 'Curates statutory documentation, NAAC/NBA/NIRF disclosures, academic syllabi, and verified departmental micro-pages.',
      contributions: 'Academic Governance · Statutory Disclosures · Accessibility Audits',
      isActive: true,
      sortOrder: 2,
    },
    {
      id: 3,
      name: 'Accessibility, SEO & Visual Experience Guild',
      role: 'UI/UX & WCAG Compliance Contributors',
      category: 'UI/UX Designer',
      affiliation: 'Digital Media & Student Portal Group',
      email: '',
      websiteUrl: '',
      githubUrl: '',
      linkedinUrl: '',
      photoUrl: '',
      bio: 'Designed bilingual support, dyslexia-friendly reading controls, screen-reader landmarks, OpenGraph cards, and responsive mobile-first layouts.',
      contributions: 'Design System · WCAG AA Contrast · Multi-Language & TTS Controls',
      isActive: true,
      sortOrder: 3,
    },
  ],
  techStack: [
    {
      name: 'Apache 2.4 + PHP 8.x PDO',
      category: 'Deployment Runtime',
      description: 'Webmin/Virtualmin-ready server runtime with prepared SQL statements, single-use SVG CAPTCHA, and clean .htaccess routing.',
    },
    {
      name: 'MySQL 8.0 / MariaDB',
      category: 'Relational Storage',
      description: 'ACID-compliant storage for UGC pages, departments, conferences, alumni, logs, and the Super Admin approval revision queue.',
    },
    {
      name: 'React + TypeScript + Vite',
      category: 'Interactive Preview',
      description: 'Real-time modular workspace and instant preview parity paired with Tailwind typography and accessible controls.',
    },
    {
      name: 'Security Shield & Audit Trail',
      category: 'AppSec & Monitoring',
      description: 'WAF threat inspection, CSRF tokens, IP blocklisting, rate limiting, GeoIP analytics, and Super Admin revision diffs.',
    },
  ],
};

export function normalizeHeaderConfig(raw?: Partial<HeaderConfig> | null): HeaderConfig {
  return {
    ...DEFAULT_HEADER_CONFIG,
    ...(raw || {}),
    showTopUtilityBar: raw?.showTopUtilityBar !== false,
    showRegulatoryCodes: raw?.showRegulatoryCodes !== false,
    showAdminButton: raw?.showAdminButton !== false,
    showInstituteCodeBadge: raw?.showInstituteCodeBadge !== false,
    showSearchBar: raw?.showSearchBar !== false,
    showStatutoryBar: raw?.showStatutoryBar !== false,
  };
}

export function normalizeFooterConfig(raw?: Partial<FooterConfig> | null): FooterConfig {
  const baseLinks = Array.isArray(raw?.bottomBarLinks)
    ? raw.bottomBarLinks
        .filter((lk) => lk && (String(lk.label || '').trim() || String(lk.url || '').trim()))
        .map((lk) => ({ label: String(lk.label || '').trim(), url: String(lk.url || '').trim() }))
    : structuredClone(DEFAULT_FOOTER_CONFIG.bottomBarLinks);
  return {
    ...DEFAULT_FOOTER_CONFIG,
    ...(raw || {}),
    showContactBlock: raw?.showContactBlock !== false,
    showBottomLinks: raw?.showBottomLinks !== false,
    showCreatorCreditBar: true,
    creatorCreditLabel: LOCKED_CREATOR_PREFIX,
    creatorCreditName: LOCKED_CREATOR_NAME,
    bottomBarLinks: baseLinks,
  };
}

export function normalizeCreditsPageConfig(raw?: Partial<CreditsPageConfig> | null): CreditsPageConfig {
  return {
    ...DEFAULT_CREDITS_PAGE_CONFIG,
    ...(raw || {}),
    isShareable: raw?.isShareable !== false,
    showContributorsSection: raw?.showContributorsSection !== false,
    showTechStackSection: raw?.showTechStackSection !== false,
    contributors: Array.isArray(raw?.contributors)
      ? raw.contributors.map((c, idx) => ({
          ...c,
          id: Number(c.id || idx + 1),
          isActive: c.isActive !== false,
          sortOrder: Number(c.sortOrder ?? idx + 1),
        }))
      : structuredClone(DEFAULT_CREDITS_PAGE_CONFIG.contributors),
    techStack: Array.isArray(raw?.techStack)
      ? raw.techStack
      : structuredClone(DEFAULT_CREDITS_PAGE_CONFIG.techStack),
  };
}

export const SOCIAL_PLATFORM_PRESETS: { value: string; label: string }[] = [
  { value: 'facebook', label: 'Facebook' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'twitter', label: 'X (Twitter)' },
  { value: 'whatsapp', label: 'WhatsApp Channel' },
  { value: 'telegram', label: 'Telegram' },
  { value: 'github', label: 'GitHub' },
  { value: 'custom', label: 'Custom Platform' },
];

export const DEFAULT_SOCIAL_MEDIA_LINKS: SocialMediaLink[] = [
  { id: 1, platform: 'facebook', label: 'Facebook', url: 'https://facebook.com', handle: '@svcoer', isActive: true, sortOrder: 1 },
  { id: 2, platform: 'linkedin', label: 'LinkedIn', url: 'https://linkedin.com', handle: 'svcoer-pandharpur', isActive: true, sortOrder: 2 },
  { id: 3, platform: 'instagram', label: 'Instagram', url: 'https://instagram.com', handle: '@svcoer_official', isActive: true, sortOrder: 3 },
  { id: 4, platform: 'youtube', label: 'YouTube', url: 'https://youtube.com', handle: '@svcoer_edu', isActive: true, sortOrder: 4 },
  { id: 5, platform: 'twitter', label: 'X (Twitter)', url: 'https://x.com', handle: '@svcoer_edu', isActive: true, sortOrder: 5 },
];

export const DEFAULT_SOCIAL_SHARING_CONFIG: SocialSharingConfig = {
  enabled: true,
  showIconsInHeader: true,
  showIconsInFooter: true,
  showOnPages: true,
  showOnResearch: true,
  showOnConferences: true,
  showOnPortals: true,
  shareHeading: 'Share this update',
  defaultHashtags: 'SVCOER,SVERI,Engineering,NEP2020,Pandharpur',
  twitterHandle: 'svcoer_edu',
  platforms: {
    whatsapp: true,
    linkedin: true,
    twitter: true,
    facebook: true,
    telegram: true,
    email: true,
    copyLink: true,
    nativeShare: true,
  },
};

export const RESEARCH_AGENCY_PRESETS = [
  'DST-SERB (Govt. of India)',
  'AICTE-MODROBS / RPS',
  'MSME Design Clinic',
  'DRDO / ISRO Extramural',
  'RGSTC Maharashtra',
  'AICTE IDEA Lab Grant',
  'Industry Sponsored R&D',
] as const;

export const RESEARCH_PATENT_TYPE_PRESETS = [
  'Journal / Conference Publication',
  'Patent Granted',
  'Patent Published',
  'Patent Filed',
  'Copyright / Design',
  'Industry / Academic MoU',
  'Incubated Start-up',
  'Industry Consultancy',
] as const;

export const PLACEMENT_NOTICE_CATEGORY_PRESETS = [
  'Campus Drive Notice',
  'Interview Shortlist',
  'Pre-Placement Talk',
  'Training Schedule',
  'Internship Circular',
  'Student Circular',
] as const;

export const PLACEMENT_CONGRATULATION_TYPE_PRESETS = [
  'Campus Placement',
  'Dream / Super-Dream Offer',
  'National Hackathon / Award',
  'GATE / GRE / CAT Ranker',
  'Core Industry Offer',
  'Paid Internship Conversion',
] as const;

export const CONFERENCE_SUBMISSION_PLATFORM_PRESETS = [
  'Microsoft CMT',
  'EasyChair',
  'EDAS Conference System',
  'IEEE Conference Portal',
  'OpenConf',
  'Google Form',
] as const;

export const TENDER_CATEGORY_PRESETS = [
  'Lab Equipment & Machinery',
  'IT Hardware, Networking & Software',
  'Civil & Electrical Works',
  'AMC & Campus Services',
  'Furniture & Fixtures',
  'Stationery, Books & Consumables',
] as const;

export const TENDER_MODE_PRESETS = [
  'Open Tender (Two-Bid System)',
  'Limited Tender Enquiry',
  'GeM Portal Bid',
  'Sealed Quotation Invite',
  'Annual Rate Contract',
] as const;

export const TENDER_STATUS_PRESETS = [
  'Open',
  'Corrigendum Issued',
  'Under Evaluation',
  'Awarded',
  'Closed',
] as const;

export const DEFAULT_TENDER_PORTAL_CONFIG: TenderPortalConfig = {
  heroBadge: 'Central Purchase & Procurement Cell · Store & Finance Division',
  heroTitle: 'Tenders, Quotations & Purchase Notices',
  heroSubtitle:
    'Official invitations to bid (NITs), Bill of Quantities (BOQ), corrigenda, vendor eligibility criteria, pre-bid schedules, and contract award disclosures for laboratory, IT, civil, and campus services.',
  officerName: 'Prof. A. B. Deshpande',
  officerTitle: 'Purchase Officer & Convenor, Central Purchase Committee',
  officerEmail: 'purchase@coe.sveri.ac.in',
  officerPhone: '+91-02186-216063',
  officeAddress: 'Central Store & Purchase Office, Administrative Block, Gopalpur, Pandharpur - 413304',
  eProcurementPortalUrl: 'https://gem.gov.in/',
  eProcurementPortalLabel: 'GeM / e-Tendering Portal',
  generalTermsHtml:
    '<ul><li>All sealed quotations / technical &amp; financial bids must quote the exact <strong>NIT Reference Number</strong> on the envelope and reach the Central Purchase Office before the notified deadline.</li><li>GST registration, PAN copy, OEM authorization (for IT/Lab equipment), and Earnest Money Deposit (EMD) DD drawn in favour of the Principal are mandatory unless exempted under MSME/NSIC norms.</li><li>The Central Purchase Committee reserves the right to accept, split, or reject any tender without assigning reasons.</li></ul>',
  customFieldPresets: ['Technical Specifications', 'Delivery Period', 'Warranty / DLP', 'Bid Validity', 'Payment Terms'],
};

export const PRESS_CUTOUT_CATEGORY_PRESETS = [
  'Academic Excellence',
  'Placements & Campus Drives',
  'Research & Patents',
  'Accreditation & Rankings',
  'Student Achievements',
  'Institutional Events',
  'Sports & Cultural',
  'Community Outreach & NSS',
] as const;

export const PRESS_PUBLICATION_PRESETS = [
  'Sakal',
  'Lokmat',
  'Times of India',
  'Indian Express',
  'Maharashtra Times',
  'Pudhari',
  'Divya Marathi',
  'Sanchar Daily',
] as const;

export const DEFAULT_PRESS_COVERAGE_PORTAL_CONFIG: PressCoveragePortalConfig = {
  heroBadge: 'Media & Public Relations Cell · Newspaper Clippings Archive',
  heroTitle: 'Press Releases & Newspaper Cutouts',
  heroSubtitle:
    'Verified regional and national print media coverage featuring academic milestones, campus placement drives, funded research patents, student awards, and institutional recognitions.',
  coordinatorName: 'Prof. S. S. Kulkarni',
  coordinatorTitle: 'Public Relations Officer (PRO) & Media Coordinator',
  coordinatorEmail: 'pro@coe.sveri.ac.in',
  coordinatorPhone: '+91-02186-216063',
  officeAddress: 'Public Relations & Media Documentation Desk, Administrative Wing, Pandharpur - 413304',
  submissionGuidelines:
    'Assigned media coordinators may upload scanned newspaper cutouts (JPG/PNG/PDF) with a clear preview thumbnail or attach a verified Google Drive / download link. Submissions by non-Super Admin users remain queued until approved by the Super Admin.',
  customFieldPresets: ['Circulation Edition', 'Headline Language', 'Event Tie-in', 'Archive Box / Ref'],
};

export const NEWS_ARTICLE_CATEGORY_PRESETS = [
  'Academic & Research',
  'Campus Initiatives',
  'Student Achievements',
  'Industry & MoUs',
  'Examinations & Policy',
  'Events & Symposia',
  'Alumni & Placements',
  'Accreditation & Governance',
] as const;

export const DEFAULT_NEWS_ARTICLES_PORTAL_CONFIG: NewsArticlesPortalConfig = {
  heroBadge: 'Institutional Editorial Desk · Verified Campus Journalism',
  heroTitle: 'News & Editorial Articles',
  heroSubtitle:
    'In-depth institutional reports, academic milestones, research breakthroughs, autonomous policy announcements, and student accomplishment stories approved by the Editorial Desk.',
  editorialDeskName: 'Office of Institutional Communications & Editorial Board',
  editorialEmail: 'editorial@coe.sveri.ac.in',
  editorialPhone: '+91-02186-216063',
  officeAddress: 'Editorial & Media Cell, Administrative Block, Gopalpur, Pandharpur - 413304',
  submissionGuidelines:
    'Authorized editors and coordinators may author full-length institutional articles with cover photography, bylines, and reference attachments. All non-Super Admin submissions enter Pending Approvals before publishing live.',
  customFieldPresets: ['Academic Year', 'Lead Department / Cell', 'Report Reference', 'Series / Volume'],
};

export const EUREKA_PRACTICE_CATEGORY_PRESETS = [
  'Pedagogy & Teaching-Learning',
  'Project-Based Learning (PBL)',
  'AI & Digital Assessment Tools',
  'Lab & Research Innovation',
  'Industry & Community Extension',
  'Student Mentoring & Inclusion',
  'Green Campus & Sustainability',
] as const;

export const DEFAULT_EUREKA_PORTAL_CONFIG: EurekaPortalConfig = {
  heroBadge: 'Departmental Innovation Journal · Peer & Stakeholder Exchange',
  heroTitle: 'Eureka — Departmental Innovative Practices',
  heroSubtitle:
    'A collaborative campus publication where each academic department shares reproducible teaching methodologies, lab innovations, student mentoring models, and community extensions—complete with moderated reader commentary.',
  editorialDeskName: 'IQAC & Center for Teaching-Learning Innovation',
  editorialEmail: 'eureka@coe.sveri.ac.in',
  submissionGuidelines:
    'Department coordinators and authorized faculty publish innovative practices under their assigned department with problem context, methodology, outcomes, and supporting media. Every practice post and every viewer comment requires Admin verification before publishing publicly.',
  commentModerationNotice:
    'Viewer comments are protected by single-use security verification, automated spam filtering, and mandatory Admin approval prior to appearing publicly.',
  requireCaptchaOnComments: true,
  allowPublicComments: true,
};

export const DEFAULT_PORTAL_MENU_ITEMS: HeaderPortalMenuItem[] = [
  { id: 1, label: 'Conferences', url: '/conferences', menuLocation: 'main', sortOrder: 1 },
  { id: 8, label: 'Facilities', url: '/facilities', menuLocation: 'main', sortOrder: 2 },
  { id: 2, label: 'Placements', url: '/placements', menuLocation: 'main', sortOrder: 3 },
  { id: 3, label: 'Grievance & Anti-Ragging', url: '/grievance', menuLocation: 'main', sortOrder: 4 },
  { id: 4, label: 'Alumni', url: '/alumni', menuLocation: 'main', sortOrder: 5 },
  { id: 12, label: 'News Articles', url: '/news-articles', menuLocation: 'more', sortOrder: 6 },
  { id: 13, label: 'Eureka', url: '/eureka', menuLocation: 'more', sortOrder: 7 },
  { id: 10, label: 'Tenders & Notices', url: '/tenders', menuLocation: 'more', sortOrder: 8 },
  { id: 11, label: 'Newspaper Cutouts & Media', url: '/press-coverage', menuLocation: 'more', sortOrder: 9 },
  { id: 5, label: 'Picture & Video Gallery', url: '/gallery', menuLocation: 'more', sortOrder: 10 },
  { id: 6, label: 'Contact Us', url: '/contact', menuLocation: 'more', sortOrder: 11 },
  { id: 7, label: 'Quick Links & Disclosures', url: '/quick-links', menuLocation: 'more', sortOrder: 12 },
  { id: 9, label: 'Complaint & Feedback', url: '/feedback', menuLocation: 'more', sortOrder: 13 },
];

export const FEEDBACK_SUBMISSION_TYPE_PRESETS = [
  'Complaint',
  'Feedback',
  'Suggestion',
  'Appreciation',
] as const;

export const DEFAULT_FEEDBACK_SECTIONS: FeedbackSectionConfig[] = [
  {
    id: 1,
    slug: 'academics',
    sectionName: 'Academics & Classroom Teaching',
    subsections: ['Curriculum & OBE Syllabus', 'Faculty Teaching & Mentoring', 'Laboratory Equipment & Practicals', 'Academic Timetable & Workload'],
    recipientEmails: 'dean.academics@coe.sveri.ac.in, principal@coe.sveri.ac.in',
    ccEmails: 'iqac@coe.sveri.ac.in',
    inchargeName: 'Dr. S. B. Kulkarni (Dean Academics)',
    inchargeDesignation: 'Dean Academics & IQAC',
    slaDays: 5,
    autoEmailEnabled: true,
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 2,
    slug: 'examination',
    sectionName: 'Examination & Evaluation Cell',
    subsections: ['Exam Form & Hall Ticket', 'Result & Grade Card Verification', 'Photocopy / Revaluation', 'Transcripts & Migration'],
    recipientEmails: 'coe@coe.sveri.ac.in',
    ccEmails: 'principal@coe.sveri.ac.in',
    inchargeName: 'Dr. R. B. Patwardhan (Controller of Examinations)',
    inchargeDesignation: 'Autonomous Examination Cell',
    slaDays: 4,
    autoEmailEnabled: true,
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 3,
    slug: 'infrastructure',
    sectionName: 'Infrastructure & Campus Maintenance',
    subsections: ['Classroom & Auditorium Facilities', 'Power Supply, AC & Lighting', 'Cleanliness & Restrooms', 'Campus Security & Parking'],
    recipientEmails: 'estate@coe.sveri.ac.in',
    ccEmails: 'registrar@coe.sveri.ac.in',
    inchargeName: 'Prof. S. D. Jadhav (Estate Officer)',
    inchargeDesignation: 'Campus Estate & Works',
    slaDays: 3,
    autoEmailEnabled: true,
    isActive: true,
    sortOrder: 3,
  },
  {
    id: 4,
    slug: 'hostel-mess',
    sectionName: 'Hostel, Mess & Health Centre',
    subsections: ['Boys / Girls Hostel Allotment & Rooms', 'Dining Mess Hygiene & Menu', 'Drinking Water & Solar Hot Water', 'Medical & Ambulance Support'],
    recipientEmails: 'hostel@coe.sveri.ac.in',
    ccEmails: 'antiragging@coe.sveri.ac.in',
    inchargeName: 'Dr. M. S. Kulkarni (Chief Rector)',
    inchargeDesignation: 'Hostel & Residential Care',
    slaDays: 2,
    autoEmailEnabled: true,
    isActive: true,
    sortOrder: 4,
  },
  {
    id: 5,
    slug: 'library-it',
    sectionName: 'Library, Wi-Fi & IT Services',
    subsections: ['Central Library & E-Journals', 'Campus Wi-Fi & Network Speed', 'ERP / LMS Account Access', 'Central Computing Lab'],
    recipientEmails: 'library@coe.sveri.ac.in, itadmin@coe.sveri.ac.in',
    ccEmails: '',
    inchargeName: 'Mrs. S. P. Joshi & Mr. R. K. Pawar',
    inchargeDesignation: 'Library & IT Systems',
    slaDays: 3,
    autoEmailEnabled: true,
    isActive: true,
    sortOrder: 5,
  },
  {
    id: 6,
    slug: 'transport-canteen',
    sectionName: 'Transport & Campus Canteen',
    subsections: ['Bus Routes & Timings', 'Bus Pass & Safety', 'Canteen Food Quality & Pricing', 'On-Campus Stationery & Store'],
    recipientEmails: 'transport@coe.sveri.ac.in, estate@coe.sveri.ac.in',
    ccEmails: '',
    inchargeName: 'Mr. V. S. More (Transport Officer)',
    inchargeDesignation: 'Campus Transport & Hospitality',
    slaDays: 3,
    autoEmailEnabled: true,
    isActive: true,
    sortOrder: 6,
  },
  {
    id: 7,
    slug: 'accounts-scholarship',
    sectionName: 'Accounts, Fees & Scholarships',
    subsections: ['Tuition Fee Receipt & Ledger', 'MahaDBT / EBC / Minority Scholarship', 'Caution Money Refund', 'Education Loan Bonafide Letter'],
    recipientEmails: 'accounts@coe.sveri.ac.in, registrar@coe.sveri.ac.in',
    ccEmails: '',
    inchargeName: 'Mr. A. P. Deshmukh (Accounts Officer)',
    inchargeDesignation: 'Finance & Scholarship Cell',
    slaDays: 5,
    autoEmailEnabled: true,
    isActive: true,
    sortOrder: 7,
  },
  {
    id: 8,
    slug: 'placement-alumni',
    sectionName: 'Training, Placement & Alumni Relations',
    subsections: ['Campus Recruitment Drives', 'Aptitude & Soft Skills Training', 'Industry Internship NOC', 'Alumni Networking & Mentorship'],
    recipientEmails: 'tnp@coe.sveri.ac.in, alumni@coe.sveri.ac.in',
    ccEmails: '',
    inchargeName: 'Dr. S. B. Kulkarni (Dean T&P)',
    inchargeDesignation: 'Training & Placement Cell',
    slaDays: 4,
    autoEmailEnabled: true,
    isActive: true,
    sortOrder: 8,
  },
];

export const DEFAULT_EMAIL_PUSH_CONFIG: EmailPushConfig = {
  enabled: true,
  transportMode: 'php_mail',
  fromName: "SVCOER Pandharpur (Autonomous) Portal",
  fromEmail: 'noreply@coe.sveri.ac.in',
  replyToEmail: 'principal@coe.sveri.ac.in',
  smtpHost: 'smtp.gmail.com',
  smtpPort: 587,
  smtpEncryption: 'tls',
  smtpUsername: '',
  smtpPassword: '',
  webhookRelayUrl: '',
  alertRecipientEmails: 'principal@coe.sveri.ac.in, itadmin@coe.sveri.ac.in',
  reportRecipientEmails: 'principal@coe.sveri.ac.in, iqac@coe.sveri.ac.in, itadmin@coe.sveri.ac.in',
  pushOnNewFeedback: true,
  pushOnNewGrievance: true,
  pushOnSecurityAlert: true,
  enableScheduledVisitorDigest: false,
  digestFrequency: 'daily',
  lastDigestSentAt: '',
};

export const DEFAULT_GRIEVANCE_PORTAL_CONFIG: GrievancePortalConfig = {
  heroTitle: 'Online Student Grievance Redressal (SGRC) & Anti-Ragging Helpdesk',
  heroSubtitle:
    'AICTE & UGC Statutory 2023 Compliant Mechanism — Lodge confidential academic, examination, scholarship, hostel, ICC, or anti-ragging complaints and track committee action online.',
  ombudspersonName: 'Hon. Dr. S. R. Chougule (Retd. Vice-Chancellor)',
  ombudspersonDesignation: 'Appointed Institutional Ombudsperson (UGC SGRC Regulations 2023)',
  ombudspersonEmail: 'ombudsperson@coe.sveri.ac.in',
  ombudspersonPhone: '+91-02186-216063',
  ombudspersonPhotoUrl: '/src/assets/images/leadership_principal_1794512597061.jpg',
  antiRaggingSquadPhone: '+91-94220-88100 (24x7 Squad)',
  iccCoordinatorName: 'Dr. M. S. Kulkarni',
  iccCoordinatorEmail: 'icc@coe.sveri.ac.in',
  ugcAffidavitUrl: 'https://www.antiragging.in/',
  slaAcknowledgementHours: '24 Hours',
  slaResolutionDays: '15 Working Days',
  charterHtml:
    '<h3>Statutory Escalation &amp; Redressal SLA</h3><table class="cms-table cms-table-navy"><thead><tr><th>Stage</th><th>Authority / Committee</th><th>Turnaround Timeline</th><th>Action Protocol</th></tr></thead><tbody><tr><td>Level 1</td><td>Departmental / Hostel Nodal Officer</td><td>Within 48 Hours</td><td>Ticket acknowledgement &amp; preliminary inquiry</td></tr><tr><td>Level 2</td><td>Institutional Student Grievance Redressal Committee (SGRC)</td><td>Within 15 Working Days</td><td>Formal hearing, documentary review &amp; written order</td></tr><tr><td>Level 3</td><td>Institutional Ombudsperson</td><td>Appeal within 15 Days</td><td>Independent appellate adjudication (UGC Guidelines)</td></tr><tr><td>Emergency</td><td>Anti-Ragging Squad / ICC Cell</td><td>Immediate (Zero Tolerance)</td><td>24x7 campus intervention, interim protection &amp; FIR protocol if warranted</td></tr></tbody></table>',
  committeeMembers: [
    {
      id: 1,
      name: 'Dr. Prashant M. Pawar',
      roleTitle: 'Chairperson, SGRC',
      designation: 'Principal & Professor',
      committeeName: 'Student Grievance Redressal Committee',
      email: 'principal@coe.sveri.ac.in',
      phone: '+91-02186-216063',
      photoUrl: '/src/assets/images/leadership_principal_1794512597061.jpg',
      sortOrder: 1,
    },
    {
      id: 2,
      name: 'Prof. S. S. Deshmukh',
      roleTitle: 'Convener, Anti-Ragging Squad',
      designation: 'Dean Student Affairs',
      committeeName: '24x7 Anti-Ragging Flying Squad',
      email: 'antiragging@coe.sveri.ac.in',
      phone: '+91-94220-88100',
      photoUrl: '/src/assets/images/leadership_principal_1794512597061.jpg',
      sortOrder: 2,
    },
    {
      id: 3,
      name: 'Dr. M. S. Kulkarni',
      roleTitle: 'Presiding Officer, ICC',
      designation: 'Professor, Electronics & Telecom',
      committeeName: 'Internal Complaint Committee (Women Safety)',
      email: 'icc@coe.sveri.ac.in',
      phone: '+91-02186-216065',
      photoUrl: '/src/assets/images/leadership_principal_1794512597061.jpg',
      sortOrder: 3,
    },
  ],
};

export const DEFAULT_INTAKE_PROGRAMS: SanctionedIntakeProgram[] = [
  { id: 1, code: '622024510', programName: 'B.Tech in Computer Science & Engineering', level: 'UG (4 Years)', sanctionedIntake: 180, accreditationStatus: 'NBA Accredited · Autonomous', annualFee: '₹1,14,500', sortOrder: 1 },
  { id: 2, code: '622037210', programName: 'B.Tech in Electronics & Telecommunication Engg.', level: 'UG (4 Years)', sanctionedIntake: 120, accreditationStatus: 'NBA Accredited · Autonomous', annualFee: '₹1,14,500', sortOrder: 2 },
  { id: 3, code: '622061210', programName: 'B.Tech in Mechanical Engineering', level: 'UG (4 Years)', sanctionedIntake: 120, accreditationStatus: 'NBA Accredited · Autonomous', annualFee: '₹1,14,500', sortOrder: 3 },
  { id: 4, code: '622019110', programName: 'B.Tech in Civil Engineering', level: 'UG (4 Years)', sanctionedIntake: 120, accreditationStatus: 'NBA Accredited · Autonomous', annualFee: '₹1,14,500', sortOrder: 4 },
  { id: 5, code: '622029310', programName: 'B.Tech in Electrical Engineering', level: 'UG (4 Years)', sanctionedIntake: 60, accreditationStatus: 'AICTE Approved · Autonomous', annualFee: '₹1,14,500', sortOrder: 5 },
  { id: 6, code: '622091110', programName: 'B.Tech in Electronics & Computer Engineering', level: 'UG (4 Years)', sanctionedIntake: 60, accreditationStatus: 'AICTE Approved · Autonomous', annualFee: '₹1,14,500', sortOrder: 6 },
  { id: 7, code: '622024511', programName: 'M.Tech (CSE / E&TC / Design / Structural / Electrical / ECS)', level: 'PG · M.Tech (2 Years)', sanctionedIntake: 108, accreditationStatus: 'AICTE Approved (18 Intake × 6 Branches)', annualFee: '₹92,000', sortOrder: 7 },
  { id: 8, code: '622010110', programName: 'Master of Business Administration (MBA)', level: 'PG · Management (2 Years)', sanctionedIntake: 60, accreditationStatus: 'AICTE & PAHSUS Approved', annualFee: '₹88,000', sortOrder: 8 },
  { id: 9, code: '622024110', programName: 'Master of Computer Applications (MCA)', level: 'PG · Computing (2 Years)', sanctionedIntake: 60, accreditationStatus: 'AICTE & PAHSUS Approved', annualFee: '₹88,000', sortOrder: 9 },
  { id: 10, code: 'PAHSUS-PHD', programName: 'Ph.D. Research Centres (CSE, E&TC, Mech Design, Civil, Electrical, ECS)', level: 'Doctoral (Ph.D.)', sanctionedIntake: 24, accreditationStatus: 'Recognized PAHSUS Research Centres', annualFee: 'As per PAHSUS', sortOrder: 10 },
];

export const DOCUMENT_CATEGORY_PRESETS = [
  'Fee Structure',
  'Academic Calendar',
  'Syllabus',
  'UGC & AICTE Approvals',
  'NAAC / NBA / NIRF',
  'Annual Reports & Audits',
  'Circulars & Forms',
  'Conference Proceedings',
  'Placement Brochures',
  'Admissions & Prospectus',
  'NAAC / AQAR / IQAC',
] as const;

export const DEFAULT_DOCUMENT_CATEGORIES: DocumentCategoryItem[] = [
  { id: 1, name: 'Fee Structure', section: 'quick_links', isActive: true, sortOrder: 1 },
  { id: 2, name: 'Academic Calendar', section: 'quick_links', isActive: true, sortOrder: 2 },
  { id: 3, name: 'Syllabus', section: 'quick_links', isActive: true, sortOrder: 3 },
  { id: 4, name: 'UGC & AICTE Approvals', section: 'quick_links', isActive: true, sortOrder: 4 },
  { id: 5, name: 'NAAC / NBA / NIRF', section: 'quick_links', isActive: true, sortOrder: 5 },
  { id: 6, name: 'Annual Reports & Audits', section: 'quick_links', isActive: true, sortOrder: 6 },
  { id: 7, name: 'Circulars & Forms', section: 'quick_links', isActive: true, sortOrder: 7 },
  { id: 8, name: 'Conference Proceedings', section: 'quick_links', isActive: true, sortOrder: 8 },
  { id: 9, name: 'Placement Brochures', section: 'quick_links', isActive: true, sortOrder: 9 },
  { id: 10, name: 'Admissions & Prospectus', section: 'quick_links', isActive: true, sortOrder: 10 },
  { id: 11, name: 'NAAC / AQAR / IQAC', section: 'quick_links', isActive: true, sortOrder: 11 },
  { id: 12, name: 'B.Tech Autonomous Question Papers', section: 'question_papers', isActive: true, sortOrder: 12 },
  { id: 13, name: 'M.Tech Question Papers', section: 'question_papers', isActive: true, sortOrder: 13 },
  { id: 14, name: 'MBA & MCA Question Papers', section: 'question_papers', isActive: true, sortOrder: 14 },
  { id: 15, name: 'Supplementary / Backlog Question Papers', section: 'question_papers', isActive: true, sortOrder: 15 },
  { id: 16, name: 'Model & Sample Question Banks', section: 'question_papers', isActive: true, sortOrder: 16 },
  { id: 17, name: 'B.Tech End-Semester Results', section: 'results', isActive: true, sortOrder: 17 },
  { id: 18, name: 'M.Tech Examination Results', section: 'results', isActive: true, sortOrder: 18 },
  { id: 19, name: 'MBA & MCA Results', section: 'results', isActive: true, sortOrder: 19 },
  { id: 20, name: 'Supplementary & Revaluation Results', section: 'results', isActive: true, sortOrder: 20 },
  { id: 21, name: 'Grade Cards, Toppers & Merit Lists', section: 'results', isActive: true, sortOrder: 21 },
];

export function normalizeDocumentCategories(input?: DocumentCategoryItem[] | null): DocumentCategoryItem[] {
  const source = Array.isArray(input) && input.length > 0 ? input : DEFAULT_DOCUMENT_CATEGORIES;
  const seen = new Set<string>();
  const out: DocumentCategoryItem[] = [];
  let maxId = 0;

  for (let i = 0; i < source.length; i++) {
    const raw = source[i];
    if (!raw) continue;
    const name = String(raw.name || '').trim();
    if (!name) continue;
    const section: DocumentSectionType =
      raw.section === 'question_papers' || raw.section === 'results' ? raw.section : 'quick_links';
    const key = `${section}::${name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const id = Number.isFinite(Number(raw.id)) && Number(raw.id) > 0 ? Number(raw.id) : ++maxId;
    if (id > maxId) maxId = id;
    out.push({
      id,
      name,
      section,
      isActive: raw.isActive !== false,
      sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Number(raw.sortOrder) : i + 1,
    });
  }

  return out
    .sort((a, b) => (a.sortOrder ?? a.id) - (b.sortOrder ?? b.id))
    .map((item, idx) => ({ ...item, sortOrder: idx + 1 }));
}

export function getDocumentCategoriesForSection(
  categories: DocumentCategoryItem[] | undefined,
  section: DocumentSectionType,
  activeOnly = true,
): DocumentCategoryItem[] {
  const list = normalizeDocumentCategories(categories);
  return list.filter((c) => c.section === section && (!activeOnly || c.isActive));
}

export function resolveDocumentSection(
  categoryName: string,
  categories?: DocumentCategoryItem[],
): DocumentSectionType {
  const clean = String(categoryName || '').trim().toLowerCase();
  const list = normalizeDocumentCategories(categories);
  const exact = list.find((c) => c.name.trim().toLowerCase() === clean);
  if (exact) return exact.section;
  if (/question\s*paper|question\s*bank|model\s*paper|pyq|previous\s*year/i.test(clean)) {
    return 'question_papers';
  }
  if (/result|merit\s*list|grade\s*card|revaluation\s*result|gazette/i.test(clean)) {
    return 'results';
  }
  return 'quick_links';
}

export function isExamRestrictedDocUser(
  user?: Pick<CmsUser, 'role' | 'allowedModules'> | null,
): boolean {
  if (!user) return false;
  if (user.role === 'super_admin') return false;
  if (user.role !== 'exam_controller') return false;
  const mods = Array.isArray(user.allowedModules) ? user.allowedModules : [];
  if (mods.includes('settings') || mods.includes('categories')) return false;
  return true;
}

export function canUserManageDocumentCategory(
  user: Pick<CmsUser, 'role' | 'allowedModules' | 'isActive'> | null | undefined,
  categoryOrSection: string,
  categories?: DocumentCategoryItem[],
): boolean {
  if (!user || !user.isActive) return false;
  if (user.role === 'super_admin') return true;
  if (!isExamRestrictedDocUser(user)) return true;
  if (categoryOrSection === 'question_papers' || categoryOrSection === 'results') return true;
  if (categoryOrSection === 'quick_links') return false;
  const sec = resolveDocumentSection(categoryOrSection, categories);
  return sec === 'question_papers' || sec === 'results';
}

export function filterSectionDocuments(
  docs: CmsDocument[],
  section: DocumentSectionType,
  categories: DocumentCategoryItem[] | undefined,
  selectedCategory = 'All',
  query = '',
): CmsDocument[] {
  const q = query.trim().toLowerCase();
  const activeCatNames = new Set(
    getDocumentCategoriesForSection(categories, section, true).map((c) => c.name.toLowerCase()),
  );
  const inactiveCatNames = new Set(
    normalizeDocumentCategories(categories)
      .filter((c) => c.section === section && !c.isActive)
      .map((c) => c.name.toLowerCase()),
  );

  return (docs || []).filter((doc) => {
    const docSection = resolveDocumentSection(doc.category, categories);
    if (docSection !== section) return false;
    const catLower = (doc.category || '').trim().toLowerCase();
    // If an admin explicitly hid this category, respect visibility when browsing section
    if (inactiveCatNames.has(catLower) && !activeCatNames.has(catLower)) return false;
    if (selectedCategory && selectedCategory !== 'All' && doc.category !== selectedCategory) return false;
    if (!q) return true;
    return (
      doc.title.toLowerCase().includes(q) ||
      doc.category.toLowerCase().includes(q) ||
      doc.fileName.toLowerCase().includes(q)
    );
  });
}

export const EVENT_CATEGORY_PRESETS = [
  'Event',
  'Notice',
  'Achievement',
  'Circular',
  'Placement',
  'Conference',
  'Workshop / FDP',
] as const;

export const DEPT_SUBPAGE_TYPE_PRESETS: { value: string; label: string }[] = [
  { value: 'general', label: 'General Editorial / Rich Page' },
  { value: 'pg_programme', label: 'PG Programme (M.Tech / MBA / MCA) & Faculty' },
  { value: 'phd_programme', label: 'Ph.D. Research Centre & Guides' },
  { value: 'gallery', label: 'Department Photo Gallery' },
  { value: 'library', label: 'Department Library & Books' },
  { value: 'notice_board', label: 'Department Notice Board' },
  { value: 'events', label: 'Workshops & Technical Events' },
  { value: 'notes_syllabus', label: 'Notes, Syllabus & Question Banks' },
  { value: 'achievements_students', label: 'Student Achievements & Hackathons' },
  { value: 'achievements_faculty', label: 'Faculty Research & Grants' },
  { value: 'celebrations', label: 'Department Days & Celebrations' },
];

export const TELEPHONE_SECTION_PRESETS = [
  'Principal & Administration',
  'Examination Cell',
  'Academic Departments',
  'Training & Placement',
  'Library & Hostels',
  'Student Grievance & Anti-Ragging',
  'Conference & R&D Cell',
] as const;

export const ALUMNI_DEGREE_PRESETS = [
  'B.Tech',
  'B.E.',
  'M.Tech',
  'M.E.',
  'MBA',
  'MCA',
  'Ph.D.',
  'Diploma in Engineering',
] as const;

export const ALUMNI_JOB_TYPE_PRESETS = [
  'Full-Time',
  'Internship',
  'Referral',
  'Consultancy',
  'Part-Time / Visiting Faculty',
] as const;

export const ALUMNI_CHAPTER_PRESETS = [
  'Pandharpur Home Chapter',
  'Pune Chapter',
  'Bengaluru Chapter',
  'Mumbai Chapter',
  'Hyderabad Chapter',
  'Delhi NCR Chapter',
  'North America Chapter',
  'Europe & UK Chapter',
] as const;

export const ALUMNI_PLEDGE_TYPE_PRESETS = [
  'Laboratory / Equipment Sponsorship',
  'Merit-cum-Means Student Scholarship',
  'Campus Expert Talk / Workshop',
  'Industrial Visit / Internship Host',
  'Library Book & Digital Archive Grant',
] as const;

export const CONFERENCE_SCOPE_PRESETS = [
  'International Conference',
  'National Conference',
  'Research Workshop',
  'Technical Event / Symposium',
  'Faculty Development Program (FDP)',
  'Short-Term Training Program (STTP)',
  'Poster Presentation',
  'Poster Presentation & Technical Expo',
  'Patent & IPR Clinic',
] as const;

export const CONFERENCE_PRESENTATION_TYPE_PRESETS = [
  'Oral Paper Presentation',
  'Poster Presentation',
  'Hardware / Prototype Demo',
] as const;

export const SPORTS_FACILITY_TYPE_PRESETS = [
  'Outdoor Ground / Track',
  'Indoor Court / Hall',
  'Fitness & Gymnasium',
  'Aquatic / Synthetic Court',
  'Yoga & Wellness Studio',
] as const;

export const SPORTS_EVENT_TYPE_PRESETS = [
  'Annual Sports Meet',
  'Intercollegiate Tournament',
  'University Zonal Trials',
  'Fitness & Marathon Drive',
  'Coaching Camp / Clinic',
] as const;

export const SPORTS_ACHIEVEMENT_LEVEL_PRESETS = [
  'University',
  'State',
  'National',
  'International',
  'Zonal / Intercollegiate',
] as const;

export const SPORTS_NOTICE_CATEGORY_PRESETS = [
  'Trials & Selection',
  'Tournament Schedule',
  'Fitness Schedule',
  'Gymkhana Circular',
  'Achievement Announcement',
] as const;

export const FACILITY_CATEGORY_PRESETS = [
  'Infrastructural Facilities',
  'IT & Computing Facilities',
  'Student Facilities',
  'Research & Central Labs',
  'Library & Digital Resources',
  'Green & Barrier-Free Campus',
] as const;

export const CONFERENCE_MODE_PRESETS = [
  'Hybrid (On-Campus + Online)',
  'On-Campus (In-Person)',
  'Online Virtual Conference',
] as const;

export const CONFERENCE_ROLE_PRESETS = [
  'Keynote Speaker',
  'Chief Patron',
  'General Chair',
  'Program Chair',
  'Convener',
  'Technical Program Committee (TPC)',
  'Organizing Secretary',
  'Advisory Board Member',
] as const;

export const GRIEVANCE_CATEGORY_PRESETS = [
  'Academic & Examination',
  'Scholarship & Fee Matters',
  'Anti-Ragging & Campus Safety',
  'Hostel, Transport & Canteen',
  'Library, Lab & Infrastructure',
  'Equal Opportunity / SC-ST Cell',
  'Internal Complaint Committee (ICC)',
] as const;

export const GRIEVANCE_ROLE_PRESETS = [
  'Student (UG / PG / Ph.D.)',
  'Parent / Guardian',
  'Faculty / Staff Member',
  'Alumni / Visitor',
] as const;

export const DESIGN_PRESETS: {
  id: 'heritage-navy' | 'modern-slate' | 'emerald-campus' | 'crimson-scholar';
  label: string;
  primary: string;
  secondary: string;
  fontHeading: string;
  fontBody: string;
}[] = [
  {
    id: 'heritage-navy',
    label: 'Heritage Navy & Saffron Gold',
    primary: '#0F294A',
    secondary: '#B45309',
    fontHeading: "'Playfair Display', Georgia, serif",
    fontBody: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
  {
    id: 'modern-slate',
    label: 'Executive Slate & Indigo',
    primary: '#1E293B',
    secondary: '#2563EB',
    fontHeading: "'Plus Jakarta Sans', system-ui, sans-serif",
    fontBody: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
  {
    id: 'emerald-campus',
    label: 'Emerald Green & Teal',
    primary: '#064E3B',
    secondary: '#0F766E',
    fontHeading: "'Playfair Display', Georgia, serif",
    fontBody: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
  {
    id: 'crimson-scholar',
    label: 'Academic Crimson & Bronze',
    primary: '#7F1D1D',
    secondary: '#B45309',
    fontHeading: "'Playfair Display', Georgia, serif",
    fontBody: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
];

export function normalizeCustomOption(val: string | undefined, fallback: string): string {
  const cleaned = (val || '').trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

export function generateReferenceCode(prefix: string, seqNum: number, year = new Date().getFullYear()): string {
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6) || 'REF';
  const padded = String(Math.max(1, Math.floor(seqNum))).padStart(4, '0');
  return `${cleanPrefix}-${year}-${padded}`;
}

export function validateConferenceSubmissionInput(input: {
  conferenceId?: number;
  paperTitle?: string;
  trackTitle?: string;
  authorName?: string;
  authorEmail?: string;
  affiliation?: string;
  abstractText?: string;
}): { valid: boolean; reason?: string } {
  if (!Number.isInteger(Number(input.conferenceId)) || Number(input.conferenceId) <= 0) {
    return { valid: false, reason: 'Valid target conference is required.' };
  }
  if ((input.paperTitle || '').trim().length < 5) {
    return { valid: false, reason: 'Paper title must be at least 5 characters.' };
  }
  if (!(input.trackTitle || '').trim()) {
    return { valid: false, reason: 'Please select or enter a technical track.' };
  }
  if ((input.authorName || '').trim().length < 2) {
    return { valid: false, reason: 'Corresponding author full name is required.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((input.authorEmail || '').trim())) {
    return { valid: false, reason: 'Valid author email address is required.' };
  }
  if (!(input.affiliation || '').trim()) {
    return { valid: false, reason: 'Author institution / organization affiliation is required.' };
  }
  if ((input.abstractText || '').trim().length < 25) {
    return { valid: false, reason: 'Abstract must be at least 25 characters.' };
  }
  return { valid: true };
}

export function validateConferenceRegistrationInput(input: {
  conferenceId?: number;
  attendeeName?: string;
  email?: string;
  affiliation?: string;
  feeCategory?: string;
}): { valid: boolean; reason?: string } {
  if (!Number.isInteger(Number(input.conferenceId)) || Number(input.conferenceId) <= 0) {
    return { valid: false, reason: 'Valid conference selection is required.' };
  }
  if ((input.attendeeName || '').trim().length < 2) {
    return { valid: false, reason: 'Delegate full name is required.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((input.email || '').trim())) {
    return { valid: false, reason: 'Valid delegate email address is required.' };
  }
  if (!(input.affiliation || '').trim()) {
    return { valid: false, reason: 'Institution / Industry affiliation is required.' };
  }
  if (!(input.feeCategory || '').trim()) {
    return { valid: false, reason: 'Please select or specify a registration category.' };
  }
  return { valid: true };
}

export function validateGrievanceInput(input: {
  complainantName?: string;
  email?: string;
  category?: string;
  subject?: string;
  description?: string;
}): { valid: boolean; reason?: string } {
  if ((input.complainantName || '').trim().length < 2) {
    return { valid: false, reason: 'Complainant full name is required.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((input.email || '').trim())) {
    return { valid: false, reason: 'Valid contact email is required for ticket updates.' };
  }
  if (!(input.category || '').trim()) {
    return { valid: false, reason: 'Please select or enter a grievance category.' };
  }
  if ((input.subject || '').trim().length < 4) {
    return { valid: false, reason: 'Grievance subject must be at least 4 characters.' };
  }
  if ((input.description || '').trim().length < 15) {
    return { valid: false, reason: 'Please describe your concern in at least 15 characters.' };
  }
  return { valid: true };
}

export function validateAlumniPledgeInput(input: {
  fullName?: string;
  email?: string;
  pledgeType?: string;
  amountOrSupport?: string;
}): { valid: boolean; reason?: string } {
  if ((input.fullName || '').trim().length < 2) {
    return { valid: false, reason: 'Alumni full name is required.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((input.email || '').trim())) {
    return { valid: false, reason: 'Valid email address is required.' };
  }
  if (!(input.pledgeType || '').trim()) {
    return { valid: false, reason: 'Please select or specify a contribution/support area.' };
  }
  if (!(input.amountOrSupport || '').trim()) {
    return { valid: false, reason: 'Please describe the support or commitment.' };
  }
  return { valid: true };
}

export function partitionHeaderMenus(
  categories: CmsCategory[],
  portalMenuItems?: HeaderPortalMenuItem[],
): {
  mainCategories: CmsCategory[];
  moreCategories: CmsCategory[];
  mainPortalLinks: HeaderPortalMenuItem[];
  morePortalLinks: HeaderPortalMenuItem[];
} {
  const orderedCats = [...(categories || [])]
    .filter((c) => c.showInMenu !== false && c.menuLocation !== 'hidden')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const mainCategories: CmsCategory[] = [];
  const moreCategories: CmsCategory[] = [];

  orderedCats.forEach((cat, idx) => {
    const loc = cat.menuLocation || (idx < 6 ? 'main' : 'more');
    if (loc === 'main') {
      mainCategories.push(cat);
    } else if (loc === 'more') {
      moreCategories.push(cat);
    }
  });

  const orderedPortals = [...(portalMenuItems && portalMenuItems.length > 0 ? portalMenuItems : DEFAULT_PORTAL_MENU_ITEMS)]
    .filter((item) => item.menuLocation !== 'hidden')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    mainCategories,
    moreCategories,
    mainPortalLinks: orderedPortals.filter((item) => item.menuLocation === 'main'),
    morePortalLinks: orderedPortals.filter((item) => item.menuLocation === 'more'),
  };
}

export function isExternalPaperSubmissionActive(conf?: Pick<Conference, 'submissionMode' | 'externalSubmissionUrl'> | null): boolean {
  if (!conf) return false;
  if (conf.submissionMode === 'closed') return false;
  const rawUrl = (conf.externalSubmissionUrl || '').trim();
  return /^https?:\/\//i.test(rawUrl);
}

export function computePlacementMetrics(stats: PlacementYearStat[]) {
  const eligible = stats.reduce((sum, s) => sum + Number(s.eligibleStudents || 0), 0);
  const placed = stats.reduce((sum, s) => sum + Number(s.placedStudents || 0), 0);
  const highest = Math.max(0, ...stats.map((s) => Number(s.highestPackageLpa || 0)));
  const avg =
    stats.length > 0
      ? stats.reduce((sum, s) => sum + Number(s.averagePackageLpa || 0), 0) / stats.length
      : 0;
  const overallRate = eligible > 0 ? ((placed / eligible) * 100).toFixed(1) : '0.0';
  const rowsWithPct = stats.map((row) => ({
    ...row,
    placementRatePct:
      row.eligibleStudents > 0
        ? Number(((Number(row.placedStudents) / Number(row.eligibleStudents)) * 100).toFixed(1))
        : 0,
  }));
  return { eligible, placed, highest, avg: avg.toFixed(2), overallRate, rowsWithPct };
}

export function filterPlacementNotices(
  notices: PlacementNotice[] | undefined,
  category = 'All',
  query = '',
): PlacementNotice[] {
  const list = [...(notices || [])];
  const catNorm = category.trim().toLowerCase();
  const qNorm = query.trim().toLowerCase();
  return list
    .filter((n) => {
      if (catNorm && catNorm !== 'all' && (n.category || '').trim().toLowerCase() !== catNorm) {
        return false;
      }
      if (qNorm) {
        const hay = `${n.title} ${n.category} ${n.summary} ${n.noticeDate}`.toLowerCase();
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
      if (pinDiff !== 0) return pinDiff;
      return (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
    });
}

export function filterCongratulationsStories(
  stories: PlacementStory[] | undefined,
  entryType = 'All',
  query = '',
): PlacementStory[] {
  const list = [...(stories || [])];
  const typeNorm = entryType.trim().toLowerCase();
  const qNorm = query.trim().toLowerCase();
  return list
    .filter((s) => {
      const itemType = (s.entryType || 'Campus Placement').trim().toLowerCase();
      if (typeNorm && typeNorm !== 'all' && itemType !== typeNorm) {
        return false;
      }
      if (qNorm) {
        const hay = `${s.studentName} ${s.company} ${s.branch} ${s.packageLpa} ${s.roleOrAward || ''} ${s.headline || ''}`.toLowerCase();
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const featDiff = Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));
      if (featDiff !== 0) return featDiff;
      return (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
    });
}

/**
 * Non-destructive forward-compatible database schema upgrader.
 * Guarantees ZERO data loss on code updates, design changes, feature additions,
 * or older backup restores: preserves all user records, pages, uploads, and credentials
 * while backfilling only missing collections or newly introduced settings defaults.
 */
export function migrateDatabaseInPlace(
  existing: Partial<CmsDatabase>,
  seed: CmsDatabase,
): { db: CmsDatabase; upgraded: boolean } {
  let upgraded = false;
  const currentVersion = typeof existing.schemaVersion === 'number' ? existing.schemaVersion : 1;
  if (currentVersion < CURRENT_SCHEMA_VERSION) {
    upgraded = true;
  }

  const rawConferences: Conference[] = Array.isArray(existing.conferences)
    ? existing.conferences
    : ((upgraded = true), structuredClone(seed.conferences || []));

  const conferences: Conference[] = rawConferences.map((conf) => {
    const seedMatch = (seed.conferences || []).find((sc) => sc.id === conf.id || sc.slug === conf.slug);
    let nextConf = conf;
    if (!Array.isArray(conf.heroSlides) || conf.heroSlides.length === 0) {
      upgraded = true;
      nextConf = {
        ...nextConf,
        heroSlides: seedMatch?.heroSlides
          ? structuredClone(seedMatch.heroSlides)
          : [
              {
                id: 1,
                title: `${conf.shortName}: ${conf.title}`,
                caption: conf.theme || `${conf.scope} · ${conf.venue}`,
                imageUrl: conf.bannerUrl || '/src/assets/images/hero_campus_aerial_1794512596442.jpg',
                ctaLabel: 'Explore Tracks & Submit Paper',
                ctaLink: `/conference/${conf.slug}`,
              },
            ],
      };
    }
    if (
      nextConf.enablePosterPresentation === undefined ||
      (!Array.isArray(nextConf.posterItems) && seedMatch?.posterItems)
    ) {
      upgraded = true;
      nextConf = {
        ...nextConf,
        enablePosterPresentation: nextConf.enablePosterPresentation ?? seedMatch?.enablePosterPresentation ?? true,
        posterDimensions: nextConf.posterDimensions || seedMatch?.posterDimensions || 'A0 Portrait (841 x 1189 mm)',
        posterGuidelinesHtml:
          nextConf.posterGuidelinesHtml ??
          seedMatch?.posterGuidelinesHtml ??
          '<p>Authors presenting in the Poster Presentation track should prepare an A0 vertical poster (841 &times; 1189 mm) covering problem statement, methodology, experimental results, and key takeaways.</p>',
        posterTemplateUrl: nextConf.posterTemplateUrl ?? seedMatch?.posterTemplateUrl ?? '',
        posterPrizesText:
          nextConf.posterPrizesText ??
          seedMatch?.posterPrizesText ??
          'Best Poster Awards & Certificates per Track',
        posterItems: Array.isArray(nextConf.posterItems)
          ? nextConf.posterItems
          : structuredClone(seedMatch?.posterItems || []),
      };
    }
    return nextConf;
  });

  const conferenceSubmissions: ConferenceSubmission[] = Array.isArray(existing.conferenceSubmissions)
    ? existing.conferenceSubmissions
    : ((upgraded = true), structuredClone(seed.conferenceSubmissions || []));

  const conferenceRegistrations: ConferenceRegistration[] = Array.isArray(existing.conferenceRegistrations)
    ? existing.conferenceRegistrations
    : ((upgraded = true), structuredClone(seed.conferenceRegistrations || []));

  const placements: PlacementsData =
    existing.placements && Array.isArray(existing.placements.stats)
      ? existing.placements
      : ((upgraded = true), structuredClone(seed.placements || {
          summaryNote: '',
          coordinatorName: 'Dr. S. B. Kulkarni',
          coordinatorEmail: 'tnp@coe.sveri.ac.in',
          coordinatorPhone: '+91-02186-216063',
          stats: [],
          stories: [],
        }));

  const grievances: GrievanceTicket[] = Array.isArray(existing.grievances)
    ? existing.grievances
    : ((upgraded = true), structuredClone(seed.grievances || []));

  const existingAlumni = existing.alumni || seed.alumni;
  const alumniAchievers = existingAlumni && Array.isArray(existingAlumni.achievers)
    ? existingAlumni.achievers
    : ((upgraded = true), structuredClone(seed.alumni?.achievers || []));
  const alumniPledges: AlumniEndowmentPledge[] = existingAlumni && Array.isArray(existingAlumni.pledges)
    ? existingAlumni.pledges
    : ((upgraded = true), structuredClone(seed.alumni?.pledges || []));

  const rawCategories = Array.isArray(existing.categories) ? existing.categories : seed.categories;
  const categories = rawCategories.map((cat, idx) => ({
    ...cat,
    menuLocation:
      cat.menuLocation ||
      (cat.showInMenu === false ? 'hidden' : idx < 6 ? 'main' : 'more'),
  }));
  if (currentVersion < 14 && !categories.some((c) => c.slug === 'iqac-naac')) {
    const seedIqacCat = seed.categories.find((c) => c.slug === 'iqac-naac');
    if (seedIqacCat) {
      categories.push({
        ...structuredClone(seedIqacCat),
        id: Math.max(10, ...categories.map((c) => c.id)) + 1,
        menuLocation: seedIqacCat.menuLocation || 'main',
      });
      upgraded = true;
    }
  }

  const basePortalItems =
    Array.isArray(existing.settings?.portalMenuItems) && existing.settings.portalMenuItems.length > 0
      ? [...existing.settings.portalMenuItems]
      : structuredClone(seed.settings.portalMenuItems || DEFAULT_PORTAL_MENU_ITEMS);
  const existingPortalUrls = new Set(basePortalItems.map((p) => (p.url || '').trim().toLowerCase()));
  for (const defItem of DEFAULT_PORTAL_MENU_ITEMS) {
    if (!existingPortalUrls.has(defItem.url.trim().toLowerCase())) {
      basePortalItems.push(structuredClone(defItem));
      upgraded = true;
    }
  }
  const mergedPortalMenuItems = basePortalItems.map((item) => {
    if (
      currentVersion < 18 &&
      (item.url || '').trim().toLowerCase() === '/gallery' &&
      (item.label === 'Gallery' || item.label === 'Picture Gallery')
    ) {
      upgraded = true;
      return { ...item, label: 'Picture & Video Gallery' };
    }
    return item;
  });

  const mergedGrievancePortal: GrievancePortalConfig = {
    ...DEFAULT_GRIEVANCE_PORTAL_CONFIG,
    ...(seed.settings.grievancePortal || {}),
    ...(existing.settings?.grievancePortal || {}),
    committeeMembers:
      Array.isArray(existing.settings?.grievancePortal?.committeeMembers) &&
      existing.settings.grievancePortal.committeeMembers.length > 0
        ? existing.settings.grievancePortal.committeeMembers
        : structuredClone(
            seed.settings.grievancePortal?.committeeMembers ||
              DEFAULT_GRIEVANCE_PORTAL_CONFIG.committeeMembers,
          ),
  };

  const mergedIntakePrograms =
    Array.isArray(existing.settings?.intakePrograms) && existing.settings.intakePrograms.length > 0
      ? existing.settings.intakePrograms
      : structuredClone(seed.settings.intakePrograms || DEFAULT_INTAKE_PROGRAMS);

  const rawStories = Array.isArray(placements.stories)
    ? placements.stories
    : ((upgraded = true), structuredClone(seed.placements?.stories || []));
  const normalizedStories = rawStories.map((st) => {
    if (st.entryType && st.headline !== undefined && st.roleOrAward !== undefined) {
      return st;
    }
    upgraded = true;
    return {
      ...st,
      entryType: st.entryType || 'Campus Placement',
      headline: st.headline ?? `${st.company} — ${st.packageLpa}`,
      roleOrAward: st.roleOrAward || 'Selected Scholar',
      isFeatured: st.isFeatured ?? true,
    };
  });

  const mergedPlacements: PlacementsData = {
    ...placements,
    stories: normalizedStories,
    brochureUrl: placements.brochureUrl ?? seed.placements?.brochureUrl ?? '',
    brochureLabel: placements.brochureLabel ?? seed.placements?.brochureLabel ?? 'Download Placement Brochure & Profile',
    upcomingDrives: Array.isArray(placements.upcomingDrives)
      ? placements.upcomingDrives
      : ((upgraded = true), structuredClone(seed.placements?.upcomingDrives || [])),
    notices: Array.isArray(placements.notices)
      ? placements.notices
      : ((upgraded = true), structuredClone(seed.placements?.notices || [])),
    customSections: Array.isArray(placements.customSections)
      ? placements.customSections
      : ((upgraded = true), structuredClone(seed.placements?.customSections || [])),
  };

  const mergedSettings = {
    ...seed.settings,
    ...(existing.settings || {}),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    designPreset: existing.settings?.designPreset || seed.settings.designPreset || 'heritage-navy',
    fontHeading: existing.settings?.fontHeading || seed.settings.fontHeading || "'Playfair Display', Georgia, serif",
    fontBody: existing.settings?.fontBody || seed.settings.fontBody || "'Plus Jakarta Sans', system-ui, sans-serif",
    cardRadius: existing.settings?.cardRadius || seed.settings.cardRadius || 'rounded',
    headerStyle: existing.settings?.headerStyle || seed.settings.headerStyle || 'classic',
    researchSliderSlides:
      Array.isArray(existing.settings?.researchSliderSlides) && existing.settings.researchSliderSlides.length > 0
        ? existing.settings.researchSliderSlides
        : structuredClone(seed.settings.researchSliderSlides || []),
    portalMenuItems: mergedPortalMenuItems,
    grievancePortal: mergedGrievancePortal,
    intakePrograms: mergedIntakePrograms,
    socialMediaLinks:
      Array.isArray(existing.settings?.socialMediaLinks)
        ? existing.settings.socialMediaLinks
        : structuredClone(seed.settings.socialMediaLinks || DEFAULT_SOCIAL_MEDIA_LINKS),
    socialSharing: normalizeSocialSharingConfig(existing.settings?.socialSharing || seed.settings.socialSharing),
    homeSections: {
      showTicker: true,
      showSlider: true,
      showStatsAndRecognitions: true,
      showAboutAndDownloads: true,
      showApprovedAndVision: true,
      showLeadershipDesk: true,
      showExaminationSpotlight: true,
      showDepartments: true,
      showCategoriesDirectory: true,
      showEventsAndRecruiters: true,
      ...(seed.settings.homeSections || {}),
      ...(existing.settings?.homeSections || {}),
    },
    customHomeComponents:
      existing.settings?.customHomeComponents ?? seed.settings.customHomeComponents ?? [],
    headerConfig: normalizeHeaderConfig(existing.settings?.headerConfig || seed.settings.headerConfig),
    footerConfig: normalizeFooterConfig(existing.settings?.footerConfig || seed.settings.footerConfig),
    creditsPage: normalizeCreditsPageConfig(existing.settings?.creditsPage || seed.settings.creditsPage),
    languages: normalizeLanguages(existing.settings?.languages || seed.settings.languages),
    ttsConfig: normalizeTtsConfig(existing.settings?.ttsConfig || seed.settings.ttsConfig || DEFAULT_TTS_CONFIG),
      maxVideoUploadMb: existing.settings?.maxVideoUploadMb ?? seed.settings.maxVideoUploadMb ?? 50,
      documentCategories: (() => {
        const base = normalizeDocumentCategories(
          existing.settings?.documentCategories || seed.settings.documentCategories,
        );
        if (currentVersion < 15) {
          const keys = new Set(base.map((c) => `${c.section}::${c.name.toLowerCase()}`));
          let nextId = Math.max(0, ...base.map((c) => c.id)) + 1;
          for (const def of DEFAULT_DOCUMENT_CATEGORIES) {
            if (def.section === 'question_papers' || def.section === 'results') {
              const k = `${def.section}::${def.name.toLowerCase()}`;
              if (!keys.has(k)) {
                base.push({ ...def, id: nextId++, sortOrder: base.length + 1 });
                keys.add(k);
                upgraded = true;
              }
            }
          }
        }
        return base;
      })(),
  };
  if (
    !existing.settings?.socialMediaLinks ||
    !existing.settings?.socialSharing ||
    !existing.settings?.headerConfig ||
    !existing.settings?.footerConfig ||
    existing.settings?.footerConfig?.creatorCreditName !== LOCKED_CREATOR_NAME ||
    existing.settings?.footerConfig?.creatorCreditLabel !== LOCKED_CREATOR_PREFIX ||
    existing.settings?.footerConfig?.showCreatorCreditBar === false ||
    !existing.settings?.creditsPage ||
    !existing.settings?.languages ||
    !existing.settings?.ttsConfig ||
    !existing.settings?.documentCategories
  ) {
    upgraded = true;
  }

  const mergedSeo: SeoSettings = {
    ...DEFAULT_SEO_SETTINGS,
    ...(seed.seo || {}),
    ...(existing.seo || {}),
    pageOverrides: Array.isArray(existing.seo?.pageOverrides)
      ? existing.seo.pageOverrides
      : structuredClone(seed.seo?.pageOverrides || DEFAULT_SEO_SETTINGS.pageOverrides),
  };
  if (!existing.seo) upgraded = true;

  const mergedHitCounter: HitCounterStats =
    existing.hitCounter && typeof existing.hitCounter.totalHits === 'number'
      ? {
          ...createSeedHitCounter(),
          ...existing.hitCounter,
          uniqueTodayHashes: Array.isArray(existing.hitCounter.uniqueTodayHashes)
            ? existing.hitCounter.uniqueTodayHashes
            : [],
        }
      : ((upgraded = true), structuredClone(seed.hitCounter || createSeedHitCounter()));

  const visitorLogs: VisitorLogEntry[] = Array.isArray(existing.visitorLogs)
    ? existing.visitorLogs
    : ((upgraded = true), structuredClone(seed.visitorLogs || createSeedVisitorLogs()));

  const blockedIps: BlockedIpEntry[] = Array.isArray(existing.blockedIps)
    ? existing.blockedIps
    : ((upgraded = true), structuredClone(seed.blockedIps || []));

  const mergedSecurityConfig: SecurityConfig = {
    ...DEFAULT_SECURITY_CONFIG,
    ...(seed.securityConfig || {}),
    ...(existing.securityConfig || {}),
  };
  if (!existing.securityConfig) upgraded = true;

  const mergedSports: SportsData =
    existing.sports && Array.isArray(existing.sports.facilities)
      ? {
          config: existing.sports.config || structuredClone(seed.sports!.config),
          facilities: existing.sports.facilities,
          events: Array.isArray(existing.sports.events) ? existing.sports.events : [],
          achievements: Array.isArray(existing.sports.achievements) ? existing.sports.achievements : [],
          gallery: Array.isArray(existing.sports.gallery) ? existing.sports.gallery : [],
          notices: Array.isArray(existing.sports.notices) ? existing.sports.notices : [],
        }
      : ((upgraded = true), structuredClone(seed.sports!));

  const mergedFacilities: FacilitiesData =
    existing.facilities && Array.isArray(existing.facilities.items)
      ? {
          config: existing.facilities.config || structuredClone(seed.facilities!.config),
          items: existing.facilities.items,
        }
      : ((upgraded = true), structuredClone(seed.facilities!));

  const mergedTenders: TendersData =
    existing.tenders && Array.isArray(existing.tenders.items)
      ? {
          config: { ...DEFAULT_TENDER_PORTAL_CONFIG, ...(seed.tenders?.config || {}), ...(existing.tenders.config || {}) },
          items: existing.tenders.items.map((item) => ({
            ...item,
            isShareable: item.isShareable ?? true,
            moderationStatus: item.moderationStatus || 'published',
            customFields: Array.isArray(item.customFields) ? item.customFields : [],
          })),
        }
      : ((upgraded = true), structuredClone(seed.tenders || { config: DEFAULT_TENDER_PORTAL_CONFIG, items: [] }));

  const mergedPressCoverage: PressCoverageData =
    existing.pressCoverage && Array.isArray(existing.pressCoverage.items)
      ? {
          config: {
            ...DEFAULT_PRESS_COVERAGE_PORTAL_CONFIG,
            ...(seed.pressCoverage?.config || {}),
            ...(existing.pressCoverage.config || {}),
          },
          items: existing.pressCoverage.items.map((item) => ({
            ...item,
            cutoutSourceType: item.cutoutSourceType === 'external' ? 'external' : 'upload',
            isShareable: item.isShareable ?? true,
            moderationStatus: item.moderationStatus || 'published',
            customFields: Array.isArray(item.customFields) ? item.customFields : [],
          })),
        }
      : ((upgraded = true),
        structuredClone(seed.pressCoverage || { config: DEFAULT_PRESS_COVERAGE_PORTAL_CONFIG, items: [] }));

  const mergedNewsArticles: NewsArticlesData =
    existing.newsArticles && Array.isArray(existing.newsArticles.items)
      ? {
          config: {
            ...DEFAULT_NEWS_ARTICLES_PORTAL_CONFIG,
            ...(seed.newsArticles?.config || {}),
            ...(existing.newsArticles.config || {}),
          },
          items: existing.newsArticles.items.map((item) => ({
            ...item,
            tags: Array.isArray(item.tags) ? item.tags : [],
            customFields: Array.isArray(item.customFields) ? item.customFields : [],
            isShareable: item.isShareable ?? true,
            moderationStatus: item.moderationStatus || 'published',
          })),
        }
      : ((upgraded = true),
        structuredClone(seed.newsArticles || { config: DEFAULT_NEWS_ARTICLES_PORTAL_CONFIG, items: [] }));

  const mergedEureka: EurekaData =
    existing.eureka && Array.isArray(existing.eureka.posts)
      ? {
          config: {
            ...DEFAULT_EUREKA_PORTAL_CONFIG,
            ...(seed.eureka?.config || {}),
            ...(existing.eureka.config || {}),
          },
          posts: existing.eureka.posts.map((post) => ({
            ...post,
            tags: Array.isArray(post.tags) ? post.tags : [],
            allowComments: post.allowComments !== false,
            isShareable: post.isShareable ?? true,
            moderationStatus: post.moderationStatus || 'published',
          })),
          comments: Array.isArray(existing.eureka.comments) ? existing.eureka.comments : [],
        }
      : ((upgraded = true),
        structuredClone(seed.eureka || { config: DEFAULT_EUREKA_PORTAL_CONFIG, posts: [], comments: [] }));

  const mergedResearchPortfolio: ResearchPortfolioData =
    existing.researchPortfolio && Array.isArray(existing.researchPortfolio.projects)
      ? {
          config: existing.researchPortfolio.config || structuredClone(seed.researchPortfolio!.config),
          projects: existing.researchPortfolio.projects,
          patents: Array.isArray(existing.researchPortfolio.patents)
            ? existing.researchPortfolio.patents
            : structuredClone(seed.researchPortfolio!.patents),
        }
      : ((upgraded = true), structuredClone(seed.researchPortfolio!));

  const feedbackSections: FeedbackSectionConfig[] = Array.isArray(existing.feedbackSections)
    ? existing.feedbackSections
    : ((upgraded = true), structuredClone(seed.feedbackSections || DEFAULT_FEEDBACK_SECTIONS));

  const feedbackEntries: FeedbackEntry[] = Array.isArray(existing.feedbackEntries)
    ? existing.feedbackEntries
    : ((upgraded = true), structuredClone(seed.feedbackEntries || []));

  const emailPushConfig: EmailPushConfig = existing.emailPushConfig
    ? {
        ...DEFAULT_EMAIL_PUSH_CONFIG,
        ...(seed.emailPushConfig || {}),
        ...existing.emailPushConfig,
      }
    : ((upgraded = true), structuredClone(seed.emailPushConfig || DEFAULT_EMAIL_PUSH_CONFIG));

  const emailDispatchLogs: EmailDispatchLogEntry[] = Array.isArray(existing.emailDispatchLogs)
    ? existing.emailDispatchLogs
    : ((upgraded = true), structuredClone(seed.emailDispatchLogs || []));

  const pendingContentRevisions: PendingContentRevision[] = Array.isArray(existing.pendingContentRevisions)
    ? existing.pendingContentRevisions
    : ((upgraded = true), []);

  let normalizedPages: CmsPage[] = (Array.isArray(existing.pages) ? existing.pages : seed.pages).map((p) => {
    const shareable = p.isShareable ?? p.showShareBar ?? true;
    return {
      ...p,
      showShareBar: p.showShareBar ?? shareable,
      isShareable: shareable,
      status: p.status || 'published',
    };
  });

  if (currentVersion < 13) {
    // Non-destructively upgrade Academics standalone PG/Ph.D. pages
    const existingSlugs = new Set(normalizedPages.map((p) => p.slug));
    for (const seedPg of seed.pages.filter(
      (p) => p.slug === 'postgraduate-programs' || p.slug === 'phd-research-programs',
    )) {
      if (!existingSlugs.has(seedPg.slug)) {
        const pgShareable = seedPg.isShareable ?? seedPg.showShareBar ?? true;
        normalizedPages.push({
          ...structuredClone(seedPg),
          showShareBar: seedPg.showShareBar ?? pgShareable,
          isShareable: pgShareable,
          status: seedPg.status || 'published',
        });
        upgraded = true;
      }
    }
    const seedAcad = seed.pages.find((p) => p.slug === 'academic-programs');
    if (seedAcad) {
      normalizedPages = normalizedPages.map((p) => {
        if (
          p.slug === 'academic-programs' &&
          !p.contentHtml.includes('M.Tech in Design Engineering') &&
          (p.updatedAt || '') <= '2026-10-08'
        ) {
          upgraded = true;
          return { ...p, title: seedAcad.title, subtitle: seedAcad.subtitle, contentHtml: seedAcad.contentHtml, updatedAt: seedAcad.updatedAt };
        }
        return p;
      });
    }
  }

  if (currentVersion < 14) {
    const existingSlugsV14 = new Set(normalizedPages.map((p) => p.slug));
    let nextPageIdV14 = Math.max(1000, ...normalizedPages.map((p) => p.id)) + 1;
    for (const seedPg of seed.pages.filter(
      (p) => p.categorySlug === 'iqac-naac' || (p.categorySlug === 'admissions-fee' && p.id >= 404),
    )) {
      if (!existingSlugsV14.has(seedPg.slug)) {
        const pgShareable = seedPg.isShareable ?? seedPg.showShareBar ?? true;
        normalizedPages.push({
          ...structuredClone(seedPg),
          id: existingSlugsV14.size > 0 && normalizedPages.some((p) => p.id === seedPg.id) ? nextPageIdV14++ : seedPg.id,
          showShareBar: seedPg.showShareBar ?? pgShareable,
          isShareable: pgShareable,
          status: seedPg.status || 'published',
        });
        existingSlugsV14.add(seedPg.slug);
        upgraded = true;
      }
    }
  }

  if (currentVersion < 15) {
    const existingSlugsV15 = new Set(normalizedPages.map((p) => p.slug));
    let nextPageIdV15 = Math.max(1000, ...normalizedPages.map((p) => p.id)) + 1;
    for (const seedPg of seed.pages.filter(
      (p) => p.slug === 'question-papers-download' || p.slug === 'examination-results',
    )) {
      if (!existingSlugsV15.has(seedPg.slug)) {
        const pgShareable = seedPg.isShareable ?? seedPg.showShareBar ?? true;
        normalizedPages.push({
          ...structuredClone(seedPg),
          id: normalizedPages.some((p) => p.id === seedPg.id) ? nextPageIdV15++ : seedPg.id,
          showShareBar: seedPg.showShareBar ?? pgShareable,
          isShareable: pgShareable,
          status: seedPg.status || 'published',
        });
        existingSlugsV15.add(seedPg.slug);
        upgraded = true;
      }
    }
  }

  let normalizedDepts: Department[] = (Array.isArray(existing.departments) ? existing.departments : seed.departments).map((d, idx) => ({
    ...d,
    isPublished: d.isPublished ?? true,
    sortOrder: d.sortOrder ?? idx + 1,
    isShareable: d.isShareable ?? true,
    status: d.status || 'published',
    subPages: (d.subPages || []).map((sp) => ({
      ...sp,
      isShareable: sp.isShareable ?? true,
      status: sp.status || 'published',
    })),
  }));

  if (currentVersion < 13) {
    // Non-destructively add missing standard, PG & Ph.D. subpages on existing departments + MBA/MCA departments
    const seedBySlug = new Map(seed.departments.map((sd) => [sd.slug, sd]));
    normalizedDepts = normalizedDepts.map((dept) => {
      const seedMatch = seedBySlug.get(dept.slug);
      if (!seedMatch) return dept;
      const nextDept: Department = { ...dept };
      const existingSubSlugs = new Set((dept.subPages || []).map((sp) => sp.slug));
      const nextSubPages: DepartmentSubPage[] = [...(dept.subPages || [])];
      let nextMaxSubId = Math.max(dept.id * 100, ...nextSubPages.map((s) => s.id), 100);
      for (const seedSp of seedMatch.subPages) {
        if (!existingSubSlugs.has(seedSp.slug)) {
          nextMaxSubId += 1;
          nextSubPages.push({
            ...structuredClone(seedSp),
            id: nextMaxSubId,
            departmentId: dept.id,
            isShareable: seedSp.isShareable ?? true,
            status: seedSp.status || 'published',
          });
          upgraded = true;
        }
      }
      nextDept.subPages = nextSubPages.sort((a, b) => a.sortOrder - b.sortOrder);
      if (!nextDept.library && seedMatch.library) {
        nextDept.library = structuredClone(seedMatch.library);
        upgraded = true;
      }
      if ((!nextDept.facultyFieldSchema || nextDept.facultyFieldSchema.length === 0) && seedMatch.facultyFieldSchema) {
        nextDept.facultyFieldSchema = structuredClone(seedMatch.facultyFieldSchema);
      }
      if (nextDept.faculty.length <= 1 && seedMatch.faculty.length > 1) {
        const existingEmails = new Set(nextDept.faculty.map((f) => f.email.toLowerCase()));
        let nextFacId = Math.max(1000, ...nextDept.faculty.map((f) => f.id));
        const extraFac = seedMatch.faculty
          .filter((sf) => !existingEmails.has(sf.email.toLowerCase()))
          .map((sf) => {
            nextFacId += 1;
            return { ...structuredClone(sf), id: nextFacId, departmentId: dept.id };
          });
        if (extraFac.length > 0) {
          nextDept.faculty = [...nextDept.faculty, ...extraFac];
          upgraded = true;
        }
      }
      if (nextDept.labs.length <= 1 && seedMatch.labs.length > 1) {
        const existingLabNames = new Set(nextDept.labs.map((l) => l.name.toLowerCase()));
        let nextLabId = Math.max(2000, ...nextDept.labs.map((l) => l.id));
        const extraLabs = seedMatch.labs
          .filter((sl) => !existingLabNames.has(sl.name.toLowerCase()))
          .map((sl) => {
            nextLabId += 1;
            return { ...structuredClone(sl), id: nextLabId, departmentId: dept.id };
          });
        if (extraLabs.length > 0) {
          nextDept.labs = [...nextDept.labs, ...extraLabs];
          upgraded = true;
        }
      }
      return nextDept;
    });

    const existingDeptSlugs = new Set(normalizedDepts.map((d) => d.slug));
    let nextDeptId = Math.max(1, ...normalizedDepts.map((d) => d.id));
    for (const seedDept of seed.departments) {
      if (!existingDeptSlugs.has(seedDept.slug)) {
        nextDeptId += 1;
        const cloned: Department = {
          ...structuredClone(seedDept),
          id: nextDeptId,
          isPublished: seedDept.isPublished ?? true,
          isShareable: seedDept.isShareable ?? true,
          status: seedDept.status || 'published',
        };
        cloned.subPages = cloned.subPages.map((sp) => ({
          ...sp,
          departmentId: nextDeptId,
          isShareable: sp.isShareable ?? true,
          status: sp.status || 'published',
        }));
        cloned.faculty = cloned.faculty.map((f) => ({ ...f, departmentId: nextDeptId }));
        cloned.labs = cloned.labs.map((l) => ({ ...l, departmentId: nextDeptId }));
        normalizedDepts.push(cloned);
        upgraded = true;
      }
    }
    normalizedDepts.sort((a, b) => (a.sortOrder ?? a.id) - (b.sortOrder ?? b.id));
  }

  const normalizedConferences = conferences.map((c) => ({
    ...c,
    isShareable: c.isShareable ?? true,
    status: c.status || 'published',
  }));

  const mergedEvents = Array.isArray(existing.events) ? [...existing.events] : structuredClone(seed.events);
  const mergedDocuments = Array.isArray(existing.documents) ? [...existing.documents] : structuredClone(seed.documents);
  if (currentVersion < 14) {
    const existingEvTitles = new Set(mergedEvents.map((e) => e.title.toLowerCase()));
    let nextEvId = Math.max(1, ...mergedEvents.map((e) => e.id), 0) + 1;
    for (const se of seed.events.filter((e) => e.category === 'Admission Notice' || e.category === 'IQAC / NAAC')) {
      if (!existingEvTitles.has(se.title.toLowerCase())) {
        mergedEvents.push({ ...structuredClone(se), id: nextEvId++ });
        upgraded = true;
      }
    }
    const existingDocNames = new Set(mergedDocuments.map((d) => d.fileName.toLowerCase()));
    let nextDocId = Math.max(1, ...mergedDocuments.map((d) => d.id), 0) + 1;
    for (const sd of seed.documents.filter((d) => d.category === 'Admissions & Prospectus' || d.category === 'NAAC / AQAR / IQAC')) {
      if (!existingDocNames.has(sd.fileName.toLowerCase())) {
        mergedDocuments.push({ ...structuredClone(sd), id: nextDocId++ });
        upgraded = true;
      }
    }
  }

  if (currentVersion < 15) {
    const existingDocNames = new Set(mergedDocuments.map((d) => `${d.title.toLowerCase()}::${d.fileName.toLowerCase()}`));
    let nextDocId = Math.max(1, ...mergedDocuments.map((d) => d.id), 0) + 1;
    for (const sd of seed.documents.filter((d) => {
      const sec = resolveDocumentSection(d.category, mergedSettings.documentCategories);
      return sec === 'question_papers' || sec === 'results';
    })) {
      const k = `${sd.title.toLowerCase()}::${sd.fileName.toLowerCase()}`;
      if (!existingDocNames.has(k)) {
        mergedDocuments.push({ ...structuredClone(sd), id: nextDocId++ });
        existingDocNames.add(k);
        upgraded = true;
      }
    }
  }

  const rawGallery = Array.isArray(existing.gallery) ? existing.gallery : structuredClone(seed.gallery);
  let normalizedGallery: CmsDatabase['gallery'] = rawGallery.map((alb) => ({
    ...alb,
    isShareable: alb.isShareable ?? true,
    status: alb.status || 'published',
    photos: (Array.isArray(alb.photos) ? alb.photos : []).map((ph, idx) => ({
      ...ph,
      mediaType: ph.mediaType === 'video' ? ('video' as const) : ('photo' as const),
      sortOrder: ph.sortOrder ?? idx + 1,
    })),
  }));
  if (currentVersion < 18) {
    const hasAnyVideo = normalizedGallery.some((alb) =>
      alb.photos.some((ph) => ph.mediaType === 'video'),
    );
    if (!hasAnyVideo) {
      normalizedGallery = normalizedGallery.map((alb) => {
        const seedMatch = seed.gallery.find((sg) => sg.id === alb.id);
        const seedVideos = (seedMatch?.photos || []).filter((sp) => sp.mediaType === 'video');
        if (seedVideos.length > 0) {
          upgraded = true;
          return {
            ...alb,
            description: alb.description ?? seedMatch?.description,
            photos: [...alb.photos, ...structuredClone(seedVideos)],
          };
        }
        return alb;
      });
    }
  }

  const mergedDb: CmsDatabase = {
    ...seed,
    ...existing,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    categories,
    pages: normalizedPages,
    events: mergedEvents,
    documents: mergedDocuments,
    gallery: normalizedGallery,
    departments: normalizedDepts,
    conferences: normalizedConferences,
    conferenceSubmissions,
    conferenceRegistrations,
    placements: mergedPlacements,
    sports: mergedSports,
    facilities: mergedFacilities,
    tenders: mergedTenders,
    pressCoverage: mergedPressCoverage,
    newsArticles: mergedNewsArticles,
    eureka: mergedEureka,
    researchPortfolio: mergedResearchPortfolio,
    grievances,
    feedbackSections,
    feedbackEntries,
    emailPushConfig,
    emailDispatchLogs,
    pendingContentRevisions,
    alumni: existingAlumni
      ? {
          ...existingAlumni,
          achievers: alumniAchievers,
          pledges: alumniPledges,
        }
      : seed.alumni,
    settings: mergedSettings,
    seo: mergedSeo,
    hitCounter: mergedHitCounter,
    visitorLogs,
    blockedIps,
    securityConfig: mergedSecurityConfig,
  };

  return { db: mergedDb, upgraded };
}

export function normalizeSocialSharingConfig(cfg?: Partial<SocialSharingConfig>): SocialSharingConfig {
  return {
    ...DEFAULT_SOCIAL_SHARING_CONFIG,
    ...(cfg || {}),
    platforms: {
      ...DEFAULT_SOCIAL_SHARING_CONFIG.platforms,
      ...(cfg?.platforms || {}),
    },
  };
}

export function getActiveSocialLinks(settings?: Partial<SiteSettings>): SocialMediaLink[] {
  if (Array.isArray(settings?.socialMediaLinks)) {
    return [...settings.socialMediaLinks]
      .filter((item) => item.isActive !== false && Boolean(String(item.url || '').trim()))
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  }
  const legacy = settings?.socialLinks;
  if (!legacy) return DEFAULT_SOCIAL_MEDIA_LINKS.filter((item) => item.isActive);
  const mapped: SocialMediaLink[] = [
    { id: 1, platform: 'facebook', label: 'Facebook', url: legacy.facebook || '', isActive: Boolean(legacy.facebook), sortOrder: 1 },
    { id: 2, platform: 'linkedin', label: 'LinkedIn', url: legacy.linkedin || '', isActive: Boolean(legacy.linkedin), sortOrder: 2 },
    { id: 3, platform: 'youtube', label: 'YouTube', url: legacy.youtube || '', isActive: Boolean(legacy.youtube), sortOrder: 3 },
    { id: 4, platform: 'twitter', label: 'X (Twitter)', url: legacy.twitter || '', isActive: Boolean(legacy.twitter), sortOrder: 4 },
  ];
  return mapped.filter((item) => item.isActive);
}

export function syncLegacySocialLinks(links: SocialMediaLink[]): SiteSettings['socialLinks'] {
  const findUrl = (platform: string) =>
    links.find((l) => l.platform === platform && l.isActive !== false && l.url.trim())?.url.trim() || '';
  return {
    facebook: findUrl('facebook'),
    linkedin: findUrl('linkedin'),
    youtube: findUrl('youtube'),
    twitter: findUrl('twitter'),
  };
}

export function buildSocialShareUrls(params: {
  url: string;
  title: string;
  summary?: string;
  hashtags?: string;
  via?: string;
}) {
  const cleanUrl = (params.url || '').trim();
  const cleanTitle = (params.title || '').trim();
  const cleanSummary = (params.summary || '').trim();
  const tagList = (params.hashtags || '')
    .split(',')
    .map((t) => t.trim().replace(/^#+/, '').replace(/\s+/g, ''))
    .filter(Boolean);
  const hashLine = tagList.map((t) => `#${t}`).join(' ');
  const combinedText = [cleanTitle, cleanSummary].filter(Boolean).join(' — ');
  const encodedUrl = encodeURIComponent(cleanUrl);
  const encodedTitle = encodeURIComponent(cleanTitle);
  const encodedWhatsapp = encodeURIComponent([combinedText, cleanUrl, hashLine].filter(Boolean).join('\n\n'));
  const encodedTweet = encodeURIComponent(cleanTitle + (cleanSummary ? `: ${cleanSummary.slice(0, 120)}` : ''));
  const xParams = new URLSearchParams({ text: cleanTitle + (cleanSummary ? ` — ${cleanSummary.slice(0, 120)}` : ''), url: cleanUrl });
  if (tagList.length > 0) xParams.set('hashtags', tagList.slice(0, 5).join(','));
  if (params.via && params.via.trim()) xParams.set('via', params.via.trim().replace(/^@/, ''));

  const mailSubject = encodeURIComponent(cleanTitle);
  const mailBody = encodeURIComponent([cleanTitle, cleanSummary, cleanUrl].filter(Boolean).join('\n\n'));

  return {
    whatsapp: `https://wa.me/?text=${encodedWhatsapp}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    twitter: `https://twitter.com/intent/tweet?${xParams.toString()}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodedTweet}`,
    email: `mailto:?subject=${mailSubject}&body=${mailBody}`,
    formattedPost: [cleanTitle, cleanSummary, cleanUrl, hashLine].filter(Boolean).join('\n\n'),
    encodedTitle,
  };
}

export function filterResearchProjects(
  projects: ResearchProjectItem[],
  statusFilter: string,
  agencyFilter: string,
  query: string,
): ResearchProjectItem[] {
  const q = query.trim().toLowerCase();
  return [...projects]
    .filter((p) => {
      if (statusFilter && statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (agencyFilter && agencyFilter !== 'All' && p.fundingAgency !== agencyFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.fundingAgency.toLowerCase().includes(q) ||
        p.principalInvestigator.toLowerCase().includes(q) ||
        (p.coInvestigator || '').toLowerCase().includes(q) ||
        p.departmentCode.toLowerCase().includes(q) ||
        (p.projectCode || '').toLowerCase().includes(q) ||
        (p.summary || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}

export function filterResearchPatents(
  patents: ResearchPatentItem[],
  typeFilter: string,
  query: string,
  yearFilter = 'All',
): ResearchPatentItem[] {
  const q = query.trim().toLowerCase();
  const yr = (yearFilter || 'All').trim();
  return [...patents]
    .filter((item) => {
      if (typeFilter && typeFilter !== 'All' && item.itemType !== typeFilter) return false;
      if (yr && yr !== 'All' && !(item.filingOrGrantDate || '').startsWith(yr)) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.itemType.toLowerCase().includes(q) ||
        item.inventorsOrLead.toLowerCase().includes(q) ||
        item.departmentCode.toLowerCase().includes(q) ||
        item.referenceNumber.toLowerCase().includes(q) ||
        (item.partnerOrAgency || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}

export function filterTenderNotices(
  tenders: TenderNotice[],
  categoryFilter = 'All',
  statusFilter = 'All',
  query = '',
): TenderNotice[] {
  const q = query.trim().toLowerCase();
  return [...(tenders || [])]
    .filter((t) => {
      if (categoryFilter && categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      if (statusFilter && statusFilter !== 'All' && t.lifecycleStatus !== statusFilter) return false;
      if (!q) return true;
      const cfText = (t.customFields || []).map((cf) => `${cf.label} ${cf.value}`).join(' ').toLowerCase();
      return (
        t.title.toLowerCase().includes(q) ||
        t.referenceNumber.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.departmentName.toLowerCase().includes(q) ||
        t.procurementMode.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        cfText.includes(q)
      );
    })
    .sort((a, b) => {
      const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
      if (pinDiff !== 0) return pinDiff;
      return (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
    });
}

export function validateFeedbackInput(input: {
  senderName?: string;
  senderEmail?: string;
  sectionSlug?: string;
  subsection?: string;
  subject?: string;
  message?: string;
  rating?: number;
}): { valid: boolean; reason?: string } {
  if ((input.senderName || '').trim().length < 2) {
    return { valid: false, reason: 'Sender full name is required (min 2 characters).' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((input.senderEmail || '').trim())) {
    return { valid: false, reason: 'A valid contact email address is required.' };
  }
  if (!(input.sectionSlug || '').trim()) {
    return { valid: false, reason: 'Please select a campus section or department.' };
  }
  if (!(input.subsection || '').trim()) {
    return { valid: false, reason: 'Please select or enter a specific subsection.' };
  }
  if ((input.subject || '').trim().length < 4) {
    return { valid: false, reason: 'Feedback subject must be at least 4 characters.' };
  }
  if ((input.message || '').trim().length < 15) {
    return { valid: false, reason: 'Detailed remarks must be at least 15 characters.' };
  }
  const rating = Number(input.rating ?? 5);
  if (Number.isNaN(rating) || rating < 1 || rating > 5) {
    return { valid: false, reason: 'Rating must be between 1 and 5 stars.' };
  }
  return { valid: true };
}

export function filterFeedbackEntries(
  entries: FeedbackEntry[],
  sectionFilter = 'All',
  typeFilter = 'All',
  statusFilter = 'All',
  query = '',
): FeedbackEntry[] {
  const q = query.trim().toLowerCase();
  return [...entries].filter((e) => {
    if (sectionFilter !== 'All' && e.sectionSlug !== sectionFilter) return false;
    if (typeFilter !== 'All' && e.submissionType !== typeFilter) return false;
    if (statusFilter !== 'All' && e.status !== statusFilter) return false;
    if (!q) return true;
    const hay = `${e.ticketCode} ${e.subject} ${e.message} ${e.senderName} ${e.senderEmail} ${e.sectionName} ${e.subsection}`.toLowerCase();
    return hay.includes(q);
  });
}

export function computeFeedbackMetrics(entries: FeedbackEntry[]) {
  const total = entries.length;
  const resolved = entries.filter((e) => e.status === 'resolved' || e.status === 'closed').length;
  const complaints = entries.filter((e) => e.submissionType === 'Complaint').length;
  const avgRating =
    total > 0
      ? Number((entries.reduce((sum, e) => sum + Number(e.rating || 0), 0) / total).toFixed(1))
      : 5.0;
  return {
    total,
    resolved,
    open: total - resolved,
    complaints,
    avgRating,
    resolutionRatePct: total > 0 ? Math.round((resolved / total) * 100) : 100,
  };
}

export function canPublishDirectly(role?: UserRole | string | null): boolean {
  return role === 'super_admin';
}

export function isRecordPublished(
  item?: { status?: string; moderationStatus?: string } | null,
  statusField: 'status' | 'moderationStatus' = 'status',
): boolean {
  if (!item) return false;
  const val = statusField === 'moderationStatus' ? item.moderationStatus : item.status;
  return !val || val === 'published';
}

export function isEntityShareable(
  item?: { isShareable?: boolean; showShareBar?: boolean } | null,
): boolean {
  if (!item) return true;
  if (item.isShareable === false) return false;
  if (item.showShareBar === false) return false;
  return true;
}

export function nextRevisionId(revisions?: PendingContentRevision[]): number {
  if (!revisions || revisions.length === 0) return 1;
  return Math.max(...revisions.map((r) => r.id)) + 1;
}

export function queuePendingRevision(
  revisions: PendingContentRevision[] | undefined,
  entry: Omit<PendingContentRevision, 'id' | 'status' | 'submittedAt'>,
): { revisions: PendingContentRevision[]; created: PendingContentRevision } {
  const list = [...(revisions || [])];
  const created: PendingContentRevision = {
    ...entry,
    id: nextRevisionId(list),
    status: 'pending_approval',
    submittedAt: new Date().toISOString(),
  };
  list.unshift(created);
  return { revisions: list, created };
}

export function buildRevisionDiffRows(
  rev: Pick<PendingContentRevision, 'actionType' | 'currentSnapshot' | 'proposedPayload'>,
): { field: string; before: string; after: string; changed: boolean }[] {
  const curr = (rev.currentSnapshot || {}) as Record<string, unknown>;
  const prop = (rev.proposedPayload || {}) as Record<string, unknown>;
  const keys = Array.from(new Set([...Object.keys(curr), ...Object.keys(prop)])).filter(
    (k) =>
      ![
        'id',
        'sortOrder',
        'updatedAt',
        'updatedBy',
        '_configKey',
        '_target',
        '_oldName',
        '_starterPage',
        'passwordHash',
      ].includes(k),
  );
  const fmt = (val: unknown): string => {
    if (val === undefined || val === null) return '—';
    if (typeof val === 'boolean') return val ? 'Yes' : 'No';
    if (typeof val === 'string') return val.length > 260 ? `${val.slice(0, 260)}…` : val;
    try {
      const s = JSON.stringify(val);
      return s.length > 260 ? `${s.slice(0, 260)}…` : s;
    } catch {
      return String(val);
    }
  };
  return keys.map((field) => {
    const before = rev.actionType === 'create' ? '— (New)' : fmt(curr[field]);
    const after = rev.actionType === 'delete' ? '— (Delete)' : fmt(prop[field]);
    return {
      field,
      before,
      after,
      changed: rev.actionType !== 'update' || before !== after,
    };
  });
}

export function filterPressCutouts(
  items: NewspaperCutoutItem[] | undefined,
  category = 'All',
  publication = 'All',
  query = '',
  sortBy: 'latest' | 'order' | 'publication' = 'latest',
): NewspaperCutoutItem[] {
  const catNorm = category.trim().toLowerCase();
  const pubNorm = publication.trim().toLowerCase();
  const qNorm = query.trim().toLowerCase();
  const filtered = [...(items || [])].filter((item) => {
    if (catNorm && catNorm !== 'all' && (item.category || '').trim().toLowerCase() !== catNorm) {
      return false;
    }
    if (pubNorm && pubNorm !== 'all' && (item.publicationName || '').trim().toLowerCase() !== pubNorm) {
      return false;
    }
    if (qNorm) {
      const cfText = (item.customFields || []).map((f) => `${f.label} ${f.value}`).join(' ');
      const hay = `${item.title} ${item.publicationName} ${item.editionOrLocation} ${item.publicationDate} ${item.category} ${item.description} ${item.journalistOrByline || ''} ${cfText}`.toLowerCase();
      if (!hay.includes(qNorm)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
    if (pinDiff !== 0) return pinDiff;
    if (sortBy === 'publication') {
      const pCmp = (a.publicationName || '').localeCompare(b.publicationName || '');
      if (pCmp !== 0) return pCmp;
    }
    if (sortBy === 'latest') {
      const dCmp = (b.publicationDate || '').localeCompare(a.publicationDate || '');
      if (dCmp !== 0) return dCmp;
    }
    return (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
  });
}

export function filterNewsArticles(
  items: NewsArticleItem[] | undefined,
  category = 'All',
  departmentCode = 'All',
  query = '',
  sortBy: 'latest' | 'featured' | 'order' = 'latest',
): NewsArticleItem[] {
  const catNorm = category.trim().toLowerCase();
  const deptNorm = departmentCode.trim().toLowerCase();
  const qNorm = query.trim().toLowerCase();
  const filtered = [...(items || [])].filter((item) => {
    if (catNorm && catNorm !== 'all' && (item.category || '').trim().toLowerCase() !== catNorm) {
      return false;
    }
    if (deptNorm && deptNorm !== 'all' && (item.authorDepartmentCode || '').trim().toLowerCase() !== deptNorm) {
      return false;
    }
    if (qNorm) {
      const plain = (item.contentHtml || '').replace(/<[^>]+>/g, ' ');
      const tags = (item.tags || []).join(' ');
      const hay = `${item.title} ${item.subtitle || ''} ${item.category} ${item.authorName} ${item.summary} ${plain} ${tags}`.toLowerCase();
      if (!hay.includes(qNorm)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    const brkDiff = Number(Boolean(b.isBreaking)) - Number(Boolean(a.isBreaking));
    if (brkDiff !== 0) return brkDiff;
    const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
    if (pinDiff !== 0) return pinDiff;
    if (sortBy === 'featured') {
      const featDiff = Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));
      if (featDiff !== 0) return featDiff;
    }
    if (sortBy === 'latest') {
      const dCmp = (b.publishedDate || '').localeCompare(a.publishedDate || '');
      if (dCmp !== 0) return dCmp;
    }
    return (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
  });
}

export function filterEurekaPosts(
  posts: EurekaPostItem[] | undefined,
  departmentCode = 'All',
  practiceCategory = 'All',
  query = '',
  sortBy: 'latest' | 'featured' | 'order' = 'latest',
): EurekaPostItem[] {
  const deptNorm = departmentCode.trim().toLowerCase();
  const catNorm = practiceCategory.trim().toLowerCase();
  const qNorm = query.trim().toLowerCase();
  const filtered = [...(posts || [])].filter((post) => {
    if (deptNorm && deptNorm !== 'all' && (post.departmentCode || '').trim().toLowerCase() !== deptNorm) {
      return false;
    }
    if (catNorm && catNorm !== 'all' && (post.practiceCategory || '').trim().toLowerCase() !== catNorm) {
      return false;
    }
    if (qNorm) {
      const plain = (post.contentHtml || '').replace(/<[^>]+>/g, ' ');
      const tags = (post.tags || []).join(' ');
      const hay = `${post.title} ${post.departmentName} ${post.departmentCode} ${post.practiceCategory} ${post.authorName} ${post.summary} ${post.outcomesAndImpact || ''} ${plain} ${tags}`.toLowerCase();
      if (!hay.includes(qNorm)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
    if (pinDiff !== 0) return pinDiff;
    if (sortBy === 'featured') {
      const featDiff = Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));
      if (featDiff !== 0) return featDiff;
    }
    if (sortBy === 'latest') {
      const dCmp = (b.publishedDate || '').localeCompare(a.publishedDate || '');
      if (dCmp !== 0) return dCmp;
    }
    return (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
  });
}

const EUREKA_SPAM_PATTERNS: RegExp[] = [
  /<script|<iframe|javascript:|on\w+\s*=|vbscript:/i,
  /\b(casino|viagra|cialis|porn|xxx|Escort|Crypto\s*Giveaway|binary\s*options|buy\s*followers|payday\s*loan|seo\s*backlinks|whatsapp\s*hacker)\b/i,
  /bit\.ly\/|tinyurl\.com\/|t\.me\//i,
];

export interface EurekaCommentSpamResult {
  allowed: boolean;
  isSpam: boolean;
  reason?: string;
}

export function evaluateEurekaCommentSpam(input: {
  authorName?: string;
  authorEmail?: string;
  commentBody?: string;
  honeypot?: string;
  elapsedMs?: number;
  recentBodies?: string[];
}): EurekaCommentSpamResult {
  if ((input.honeypot || '').trim().length > 0) {
    return { allowed: false, isSpam: true, reason: 'Automated spam trap triggered.' };
  }
  if (typeof input.elapsedMs === 'number' && Number.isFinite(input.elapsedMs) && input.elapsedMs < 2000) {
    return { allowed: false, isSpam: true, reason: 'Submission occurred too rapidly. Please review and try again.' };
  }

  const name = (input.authorName || '').trim();
  const email = (input.authorEmail || '').trim();
  const body = (input.commentBody || '').trim();

  if (name.length < 2 || name.length > 100) {
    return { allowed: false, isSpam: false, reason: 'Please enter your full name (2–100 characters).' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { allowed: false, isSpam: false, reason: 'Please enter a valid email address for moderation verification.' };
  }
  if (body.length < 8 || body.length > 1500) {
    return { allowed: false, isSpam: false, reason: 'Comment must be between 8 and 1500 characters.' };
  }
  if (/<[^>]+>/.test(body)) {
    return { allowed: false, isSpam: true, reason: 'HTML tags or markup are not allowed inside reader comments.' };
  }
  const urlMatches = body.match(/https?:\/\/|www\./gi) || [];
  if (urlMatches.length > 1) {
    return { allowed: false, isSpam: true, reason: 'Multiple external links detected. Promotional links are blocked.' };
  }
  for (const pat of EUREKA_SPAM_PATTERNS) {
    if (pat.test(body) || pat.test(name)) {
      return { allowed: false, isSpam: true, reason: 'Your comment contains prohibited promotional or unsafe content.' };
    }
  }
  // Repetition flood (e.g. "aaaaa..." or repeated words)
  if (/(.)\1{10,}/i.test(body)) {
    return { allowed: false, isSpam: true, reason: 'Excessive repeated characters detected.' };
  }
  const normBody = body.toLowerCase().replace(/\s+/g, ' ');
  if (Array.isArray(input.recentBodies) && input.recentBodies.some((b) => (b || '').trim().toLowerCase().replace(/\s+/g, ' ') === normBody)) {
    return { allowed: false, isSpam: true, reason: 'Duplicate comment detected on this post.' };
  }
  return { allowed: true, isSpam: false };
}

export function sanitizePublicEurekaComments(comments: EurekaCommentItem[] | undefined): Omit<EurekaCommentItem, 'authorEmail' | 'submittedIp' | 'moderatorNote'>[] {
  return (comments || [])
    .filter((c) => c.status === 'approved')
    .map(({ authorEmail: _e, submittedIp: _ip, moderatorNote: _mn, ...pub }) => pub);
}
