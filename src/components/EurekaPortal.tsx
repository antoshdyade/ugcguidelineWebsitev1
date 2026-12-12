import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  Lightbulb,
  Mail,
  MessageSquare,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
} from 'lucide-react';
import type {
  Department,
  EurekaData,
  EurekaPostItem,
  SiteSettings,
} from '../types/cms';
import {
  DEFAULT_EUREKA_PORTAL_CONFIG,
  filterEurekaPosts,
  isEntityShareable,
  isRecordPublished,
} from '../lib/collegeFeaturesLogic';
import { sortByOrder } from '../lib/cmsLogic';
import { CaptchaWidget } from './CaptchaWidget';
import { CmsHtmlContent } from './CmsHtmlContent';
import { SocialShareBar } from './SocialMediaWidgets';

interface EurekaPortalProps {
  eureka: EurekaData;
  departments: Department[];
  settings: SiteSettings;
  initialSlug?: string;
  initialId?: string;
  initialDepartmentCode?: string;
  onNavigate?: (path: string) => void;
}

function getSafeHref(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;
  return trimmed;
}

export function EurekaPortal({
  eureka,
  departments,
  settings,
  initialSlug,
  initialId,
  initialDepartmentCode,
  onNavigate,
}: EurekaPortalProps) {
  const cfg = { ...DEFAULT_EUREKA_PORTAL_CONFIG, ...(eureka.config || {}) };

  const initialDeptCode: string = useMemo(() => {
    if (!initialDepartmentCode) return 'All';
    const found = departments.find(
      (d) => d.code.toLowerCase() === initialDepartmentCode.trim().toLowerCase(),
    );
    return found ? found.code : 'All';
  }, [initialDepartmentCode, departments]);

  const [selectedDepartmentCode, setSelectedDepartmentCode] = useState<string>(initialDeptCode);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortBy, setSortBy] = useState<'latest' | 'featured' | 'order'>('latest');
  const [searchQuery, setSearchQuery] = useState('');
  const [activePost, setActivePost] = useState<EurekaPostItem | null>(null);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  // Anti-spam & moderated viewer comment form state
  const [authorName, setAuthorName] = useState('');
  const [authorEmail, setAuthorEmail] = useState('');
  const [authorAffiliation, setAuthorAffiliation] = useState('Student');
  const [commentBody, setCommentBody] = useState('');
  const [websiteUrlHoneypot, setWebsiteUrlHoneypot] = useState('');
  const [formLoadedAt, setFormLoadedAt] = useState<number>(() => Date.now());
  const [captchaId, setCaptchaId] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaRefresh, setCaptchaRefresh] = useState(0);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentFeedback, setCommentFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const publishedPosts = useMemo(
    () =>
      sortByOrder(
        (eureka.posts || []).filter(
          (item) => item.isPublished && isRecordPublished(item, 'moderationStatus'),
        ),
      ),
    [eureka.posts],
  );

  const approvedComments = useMemo(
    () => (eureka.comments || []).filter((c) => c.status === 'approved'),
    [eureka.comments],
  );

  const commentCountByPost = useMemo(() => {
    const map: Record<number, number> = {};
    for (const c of approvedComments) {
      map[c.postId] = (map[c.postId] || 0) + 1;
    }
    return map;
  }, [approvedComments]);

  useEffect(() => {
    setSelectedDepartmentCode(initialDeptCode);
  }, [initialDeptCode]);

  useEffect(() => {
    if (initialSlug) {
      const match = publishedPosts.find((p) => p.slug === initialSlug);
      if (match) {
        setActivePost(match);
        setFormLoadedAt(Date.now());
        setCommentFeedback(null);
        return;
      }
    }
    if (initialId) {
      const num = Number(initialId);
      const match = publishedPosts.find((p) => p.id === num);
      if (match) {
        setActivePost(match);
        setFormLoadedAt(Date.now());
        setCommentFeedback(null);
        return;
      }
    }
    if (!initialSlug && !initialId) {
      setActivePost(null);
    }
  }, [initialSlug, initialId, publishedPosts]);

  const categories = useMemo(
    () => [
      'All',
      ...Array.from(new Set(publishedPosts.map((p) => p.practiceCategory).filter(Boolean))),
    ],
    [publishedPosts],
  );

  const deptCounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const p of publishedPosts) {
      map[p.departmentId] = (map[p.departmentId] || 0) + 1;
    }
    return map;
  }, [publishedPosts]);

  const visiblePosts = useMemo(
    () =>
      filterEurekaPosts(
        publishedPosts,
        selectedDepartmentCode,
        selectedCategory,
        searchQuery,
        sortBy,
      ),
    [publishedPosts, selectedDepartmentCode, selectedCategory, searchQuery, sortBy],
  );

  const hasActiveFilters =
    selectedDepartmentCode !== 'All' ||
    selectedCategory !== 'All' ||
    searchQuery.trim().length > 0 ||
    sortBy !== 'latest';

  const openPost = (post: EurekaPostItem) => {
    setActivePost(post);
    setFormLoadedAt(Date.now());
    setCommentFeedback(null);
    setCaptchaRefresh((n) => n + 1);
    if (onNavigate) {
      onNavigate(`/eureka?slug=${encodeURIComponent(post.slug)}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closePost = () => {
    setActivePost(null);
    setCommentFeedback(null);
    if (onNavigate) {
      onNavigate('/eureka');
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePost) return;
    setCommentFeedback(null);
    setSubmittingComment(true);
    try {
      const resp = await fetch(`/api/public/eureka/posts/${activePost.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authorName: authorName.trim(),
          authorEmail: authorEmail.trim(),
          authorAffiliation: authorAffiliation.trim(),
          commentBody: commentBody.trim(),
          websiteUrl: websiteUrlHoneypot,
          formLoadedAt,
          captchaId,
          captchaAnswer: captchaAnswer.trim(),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Unable to submit comment.');
      }
      setCommentFeedback({
        type: 'ok',
        text:
          data.message ||
          'Thank you! Your comment passed anti-spam verification and is awaiting Administrator moderation.',
      });
      setAuthorName('');
      setAuthorEmail('');
      setCommentBody('');
      setWebsiteUrlHoneypot('');
      setCaptchaAnswer('');
      setFormLoadedAt(Date.now());
    } catch (err) {
      setCommentFeedback({
        type: 'err',
        text: (err as Error).message || 'Comment submission failed.',
      });
    } finally {
      setSubmittingComment(false);
      setCaptchaRefresh((n) => n + 1);
    }
  };

  if (activePost) {
    const postComments = approvedComments.filter((c) => c.postId === activePost.id);
    const coverHref = getSafeHref(activePost.coverImageUrl);
    const attachmentHref = getSafeHref(activePost.attachmentUrl);
    const demoHref = getSafeHref(activePost.externalDemoUrl);
    const canCommentOnPost =
      cfg.allowPublicComments !== false && activePost.allowComments !== false;
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/eureka?slug=${encodeURIComponent(activePost.slug)}`
        : `/eureka?slug=${encodeURIComponent(activePost.slug)}`;

    return (
      <div className="max-w-[1160px] mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={closePost}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to All Eureka Practices</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Practice Case</span>
          </button>
        </div>

        <article className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div className="p-6 sm:p-10 space-y-4 border-b border-stone-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
              <span className="font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                {activePost.departmentCode} — {activePost.departmentName}
              </span>
              <span className="text-stone-400">&middot;</span>
              <span className="font-semibold text-stone-700 dark:text-slate-300">
                {activePost.practiceCategory}
              </span>
              <span className="text-stone-400">&middot;</span>
              <span className="inline-flex items-center gap-1 text-stone-500 dark:text-slate-400">
                <Calendar className="w-3.5 h-3.5" />
                {activePost.publishedDate} ({activePost.academicYear})
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-bold text-stone-900 dark:text-white leading-tight">
              {activePost.title}
            </h1>

            <p className="text-sm sm:text-base text-stone-600 dark:text-slate-300 leading-relaxed">
              {activePost.summary}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-stone-100 dark:border-slate-800 text-xs">
              <div>
                <p className="font-bold text-stone-900 dark:text-white">
                  Innovator / Lead: {activePost.authorName}
                </p>
                {activePost.authorDesignation && (
                  <p className="text-stone-500 dark:text-slate-400">
                    {activePost.authorDesignation}
                  </p>
                )}
              </div>
              <SocialShareBar
                title={activePost.title}
                url={shareUrl}
                summary={activePost.summary}
                settings={settings}
                location="portal"
                isShareable={isEntityShareable(activePost)}
                compact
              />
            </div>
          </div>

          {coverHref && !failedImages[activePost.id] && (
            <figure className="bg-stone-100 dark:bg-slate-950 border-b border-stone-200 dark:border-slate-800">
              <img
                src={coverHref}
                alt={activePost.title}
                referrerPolicy="no-referrer"
                onError={() => setFailedImages((prev) => ({ ...prev, [activePost.id]: true }))}
                className="w-full max-h-[440px] object-cover"
              />
              {activePost.coverImageCaption && (
                <figcaption className="px-6 py-2.5 text-xs text-stone-600 dark:text-slate-400 italic">
                  {activePost.coverImageCaption}
                </figcaption>
              )}
            </figure>
          )}

          <div className="p-6 sm:p-10 space-y-6">
            <div className="max-w-[75ch]">
              <CmsHtmlContent html={activePost.contentHtml} onNavigate={onNavigate} />
            </div>

            {activePost.outcomesAndImpact && (
              <section className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 space-y-1.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Measurable Outcomes &amp; Student Impact</span>
                </h2>
                <p className="text-sm text-stone-800 dark:text-emerald-100 leading-relaxed">
                  {activePost.outcomesAndImpact}
                </p>
              </section>
            )}

            {(attachmentHref || demoHref) && (
              <div className="p-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-stone-900 dark:text-white">
                    {activePost.attachmentLabel || 'Practice Implementation Toolkit & Evidence'}
                  </p>
                  <p className="text-[11px] text-stone-500 truncate">{attachmentHref || demoHref}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {attachmentHref && (
                    <a
                      href={attachmentHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-xs font-bold whitespace-nowrap shrink-0"
                      style={{ backgroundColor: 'var(--primary-color)' }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Open Toolkit</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {demoHref && (
                    <a
                      href={demoHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      <span>Live Demo / Repo</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            )}

            {activePost.tags && activePost.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-stone-100 dark:border-slate-800 text-xs">
                <span className="font-bold text-stone-500 uppercase tracking-wider text-[11px]">
                  Tags:
                </span>
                {activePost.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setSearchQuery(tag);
                      closePost();
                    }}
                    className="px-2.5 py-1 rounded border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-stone-700 dark:text-slate-200 hover:bg-stone-100 font-medium"
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}
          </div>
        </article>

        {/* Viewer Comments & Anti-Spam Moderated Discussion */}
        <section
          aria-label="Viewer Comments and Peer Discussion"
          className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-2.5">
              <MessageSquare className="w-5 h-5 text-amber-600" />
              <div>
                <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white">
                  Community Feedback &amp; Peer Comments ({postComments.length})
                </h2>
                <p className="text-xs text-stone-500 dark:text-slate-400">
                  All reader comments undergo anti-spam checks and Administrator moderation before appearing publicly.
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Spam-Protected &amp; Moderated</span>
            </div>
          </div>

          {postComments.length === 0 ? (
            <p className="text-xs text-stone-500 py-4">
              No approved comments yet. Be the first student, faculty member, or alumnus to share constructive feedback on this practice.
            </p>
          ) : (
            <div className="space-y-3">
              {postComments.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-stone-900 dark:text-white">
                        {c.authorName}
                      </span>
                      {c.authorAffiliation && (
                        <>
                          <span className="text-stone-400">&middot;</span>
                          <span className="text-amber-700 dark:text-amber-400 font-semibold">
                            {c.authorAffiliation}
                          </span>
                        </>
                      )}
                    </div>
                    <span className="text-[11px] text-stone-500 tabular-nums">{c.createdAt}</span>
                  </div>
                  <p className="text-sm text-stone-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                    {c.commentBody}
                  </p>
                </div>
              ))}
            </div>
          )}

          {canCommentOnPost ? (
            <form
              onSubmit={handleSubmitComment}
              className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-950 p-5 space-y-4 text-xs"
            >
              <h3 className="font-bold text-sm text-stone-900 dark:text-white">
                Post a Peer Comment
              </h3>

              {/* Honeypot anti-bot trap (invisible to real visitors) */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="eureka-website-url">Website</label>
                <input
                  id="eureka-website-url"
                  name="websiteUrl"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={websiteUrlHoneypot}
                  onChange={(e) => setWebsiteUrlHoneypot(e.target.value)}
                />
              </div>

              {commentFeedback && (
                <div
                  className={`p-3.5 rounded-lg border flex items-start gap-2.5 text-xs ${
                    commentFeedback.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                  }`}
                >
                  {commentFeedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                  <span>{commentFeedback.text}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Your Name *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Role / Affiliation *</label>
                  <select
                    value={authorAffiliation}
                    onChange={(e) => setAuthorAffiliation(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="Student">Student</option>
                    <option value="Faculty Member">Faculty Member</option>
                    <option value="Alumnus">Alumnus</option>
                    <option value="Industry / Academic Reviewer">Industry / Academic Reviewer</option>
                    <option value="Parent / Visitor">Parent / Visitor</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Email (Private, optional)</label>
                  <input
                    type="email"
                    value={authorEmail}
                    onChange={(e) => setAuthorEmail(e.target.value)}
                    placeholder="Never published publicly"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Comment / Question *</label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  maxLength={1200}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Share thoughtful feedback, questions about replication, or classroom suggestions (plain text, 10–1200 characters)..."
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              {cfg.requireCaptchaOnComments !== false && (
                <CaptchaWidget
                  idPrefix={`eureka-comment-${activePost.id}`}
                  captchaId={captchaId}
                  captchaAnswer={captchaAnswer}
                  onCaptchaIdChange={setCaptchaId}
                  onCaptchaAnswerChange={setCaptchaAnswer}
                  refreshSignal={captchaRefresh}
                  label="Anti-Spam CAPTCHA Verification *"
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-stone-500 dark:text-slate-400">
                  {cfg.commentModerationNotice}
                </p>
                <button
                  type="submit"
                  disabled={submittingComment}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white font-bold disabled:opacity-50 whitespace-nowrap shrink-0"
                  style={{ backgroundColor: 'var(--primary-color)' }}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submittingComment ? 'Verifying...' : 'Submit Comment for Review'}</span>
                </button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-stone-500 italic">
              Comments are currently closed for this practice post.
            </p>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-[1380px] mx-auto px-4 py-8 space-y-6">
      {/* Masthead */}
      <header
        className="rounded-xl p-6 sm:p-8 text-white shadow-sm border border-stone-200 dark:border-slate-800 space-y-4"
        style={{ backgroundColor: 'var(--primary-color)' }}
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
              {cfg.heroBadge}
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold leading-tight">
              {cfg.heroTitle}
            </h1>
            <p className="text-sm text-white/90 leading-relaxed">{cfg.heroSubtitle}</p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate?.('/news-articles')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/20 transition-colors whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Institutional Newsroom</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('/research')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Research &amp; Innovation Cell</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 shrink-0 tabular-nums">
            <div className="px-4 py-3 rounded-lg bg-white/10 border border-white/15">
              <p className="text-2xl font-bold">{publishedPosts.length}</p>
              <p className="text-[11px] text-white/80">Best Practices</p>
            </div>
            <div className="px-4 py-3 rounded-lg bg-white/10 border border-white/15">
              <p className="text-2xl font-bold text-amber-300">
                {Object.keys(deptCounts).length}
              </p>
              <p className="text-[11px] text-white/80">Departments</p>
            </div>
            <div className="px-4 py-3 rounded-lg bg-white/10 border border-white/15">
              <p className="text-2xl font-bold">{approvedComments.length}</p>
              <p className="text-[11px] text-white/80">Peer Comments</p>
            </div>
          </div>
        </div>
      </header>

      {/* Department + Practice Category Filters */}
      <section
        aria-label="Filter Eureka Practices by Department and Category"
        className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDepartmentCode('All')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              selectedDepartmentCode === 'All'
                ? 'text-white border-transparent'
                : 'bg-stone-50 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:bg-stone-100'
            }`}
            style={selectedDepartmentCode === 'All' ? { backgroundColor: 'var(--primary-color)' } : undefined}
          >
            All Departments ({publishedPosts.length})
          </button>
          {departments.map((dept) => {
            const isSelected = selectedDepartmentCode.toLowerCase() === dept.code.toLowerCase();
            return (
              <button
                key={dept.id}
                type="button"
                onClick={() => setSelectedDepartmentCode(dept.code)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'text-white border-transparent'
                    : 'bg-stone-50 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:bg-stone-100'
                }`}
                style={isSelected ? { backgroundColor: 'var(--primary-color)' } : undefined}
              >
                {dept.code} ({deptCounts[dept.id] || 0})
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-stone-100 dark:border-slate-800 items-center">
          <div className="sm:col-span-5 relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search practice, department, faculty innovator, outcome..."
              aria-label="Search Eureka innovative practices"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Filter by practice category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All Practice Categories' : cat}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <select
              aria-label="Sort practices"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'latest' | 'featured' | 'order')}
              className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
            >
              <option value="latest">Newest First</option>
              <option value="featured">Featured First</option>
              <option value="order">Portal Sequence</option>
            </select>
          </div>

          <div className="sm:col-span-2 flex items-center justify-end">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSelectedDepartmentCode('All');
                  setSelectedCategory('All');
                  setSearchQuery('');
                  setSortBy('latest');
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-semibold hover:bg-stone-100 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Posts Feed */}
      {visiblePosts.length === 0 ? (
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <Lightbulb className="w-8 h-8 text-stone-400 mx-auto" />
          <p className="font-bold text-sm text-stone-800 dark:text-slate-200">
            No department innovative practices matched your selection.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visiblePosts.map((post) => (
            <article
              key={post.id}
              className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden flex flex-col justify-between"
            >
              <div>
                <button
                  type="button"
                  onClick={() => openPost(post)}
                  className="block w-full bg-stone-100 dark:bg-slate-950 aspect-[16/9] overflow-hidden"
                >
                  {post.coverImageUrl && !failedImages[post.id] ? (
                    <img
                      src={post.coverImageUrl}
                      alt={post.title}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((prev) => ({ ...prev, [post.id]: true }))}
                      className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-stone-400 p-6">
                      <Lightbulb className="w-8 h-8 mb-1.5" />
                      <span className="text-[11px] font-semibold">{post.departmentCode}</span>
                    </div>
                  )}
                </button>

                <div className="p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                    <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                      <Building2 className="w-3 h-3" />
                      {post.departmentCode}
                    </span>
                    <span className="text-stone-400">&middot;</span>
                    <span className="text-stone-600 dark:text-slate-300">{post.practiceCategory}</span>
                    {post.isFeatured && (
                      <>
                        <span className="text-stone-400">&middot;</span>
                        <span className="inline-flex items-center gap-0.5 font-semibold text-amber-700 dark:text-amber-400">
                          <Star className="w-3 h-3" /> Featured
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openPost(post)}
                    className="text-left block w-full"
                  >
                    <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white leading-snug hover:underline line-clamp-2">
                      {post.title}
                    </h2>
                  </button>

                  <p className="text-xs text-stone-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                    {post.summary}
                  </p>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-stone-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-stone-500 dark:text-slate-400 min-w-0">
                  <span className="truncate">{post.authorName}</span>
                  <span className="text-stone-400">&middot;</span>
                  <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
                    <MessageSquare className="w-3 h-3" />
                    {commentCountByPost[post.id] || 0}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openPost(post)}
                  className="font-bold text-amber-800 dark:text-amber-300 hover:underline whitespace-nowrap shrink-0"
                >
                  Read &amp; Comment &rarr;
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Eureka Coordination Desk Footer */}
      <aside className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <div className="lg:col-span-5 flex items-start gap-3">
          <UserCheck className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-sm text-stone-900 dark:text-white">
              {cfg.editorialDeskName}
            </p>
            <p className="inline-flex items-center gap-1.5 text-stone-600 dark:text-slate-300">
              <Mail className="w-3.5 h-3.5 text-amber-600" />
              <a href={`mailto:${cfg.editorialEmail}`} className="underline">
                {cfg.editorialEmail}
              </a>
            </p>
          </div>
        </div>
        <div className="lg:col-span-7 border-t lg:border-t-0 lg:border-l border-stone-200 dark:border-slate-800 pt-3 lg:pt-0 lg:pl-5 space-y-1">
          <p className="font-bold text-stone-900 dark:text-white uppercase tracking-wider text-[11px]">
            IQAC Best-Practices &amp; Moderation Standards
          </p>
          <p className="text-stone-600 dark:text-slate-300 leading-relaxed">
            {cfg.submissionGuidelines}
          </p>
        </div>
      </aside>
    </div>
  );
}
