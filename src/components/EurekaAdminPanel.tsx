import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  Check,
  Eye,
  EyeOff,
  Lightbulb,
  Link2,
  MessageSquare,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CmsUser,
  Department,
  EurekaCommentItem,
  EurekaCommentStatus,
  EurekaData,
  EurekaPostItem,
  SiteSettings,
} from '../types/cms';
import {
  DEFAULT_EUREKA_PORTAL_CONFIG,
  EUREKA_PRACTICE_CATEGORY_PRESETS,
} from '../lib/collegeFeaturesLogic';
import { canUserAccessResource } from '../lib/cmsLogic';
import { getUploadSizeLimitMb } from '../lib/imageCrop';
import { CustomSelectInput } from './CustomSelectInput';
import { ImageUploader } from './ImageUploader';
import { RichTextEditor } from './RichTextEditor';

interface EurekaAdminPanelProps {
  eureka: EurekaData;
  departments: Department[];
  settings: SiteSettings;
  user: CmsUser;
  adminFetch: <T = unknown>(url: string, method?: string, body?: unknown) => Promise<T>;
  uploadBinary: (file: File) => Promise<string>;
  notify: (type: 'ok' | 'err', text: string) => void;
}

export function EurekaAdminPanel({
  eureka,
  departments,
  settings,
  user,
  adminFetch,
  uploadBinary,
  notify,
}: EurekaAdminPanelProps) {
  const [subTab, setSubTab] = useState<'posts' | 'comments' | 'config'>('posts');
  const maxPhotoMb = getUploadSizeLimitMb(settings, 'photo');
  const autoCrop = settings.autoCropImages !== false;
  const isSuperAdmin = user.role === 'super_admin';
  const isDeptCoordinator = user.role === 'department_admin';

  const accessibleDepartments = useMemo(
    () => departments.filter((d) => canUserAccessResource(user, 'eureka', d.id)),
    [departments, user],
  );

  const accessibleDeptIds = useMemo(
    () => new Set(accessibleDepartments.map((d) => d.id)),
    [accessibleDepartments],
  );

  const postById = useMemo(() => {
    const map = new Map<number, EurekaPostItem>();
    for (const p of eureka.posts) {
      map.set(p.id, p);
    }
    return map;
  }, [eureka.posts]);

  const accessiblePosts = useMemo(
    () =>
      isDeptCoordinator
        ? eureka.posts.filter((p) => accessibleDeptIds.has(p.departmentId))
        : eureka.posts,
    [eureka.posts, isDeptCoordinator, accessibleDeptIds],
  );

  const accessibleComments = useMemo(
    () =>
      isDeptCoordinator
        ? eureka.comments.filter((c) => {
            const parent = postById.get(c.postId);
            return parent ? accessibleDeptIds.has(parent.departmentId) : false;
          })
        : eureka.comments,
    [eureka.comments, isDeptCoordinator, accessibleDeptIds, postById],
  );

  const [cfgDraft, setCfgDraft] = useState({
    ...DEFAULT_EUREKA_PORTAL_CONFIG,
    ...(eureka.config || {}),
  });

  useEffect(() => {
    setCfgDraft({
      ...DEFAULT_EUREKA_PORTAL_CONFIG,
      ...(eureka.config || {}),
    });
  }, [eureka.config]);

  const defaultDeptId = accessibleDepartments[0]?.id ?? '';

  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [departmentId, setDepartmentId] = useState<number | ''>(defaultDeptId);
  const [practiceCategory, setPracticeCategory] = useState<string>(EUREKA_PRACTICE_CATEGORY_PRESETS[0]);
  const [authorName, setAuthorName] = useState(user.fullName || 'Department Coordinator');
  const [authorDesignation, setAuthorDesignation] = useState('Department Innovation Coordinator');
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [publishedDate, setPublishedDate] = useState(new Date().toISOString().slice(0, 10));
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [coverImageCaption, setCoverImageCaption] = useState('');
  const [summary, setSummary] = useState('');
  const [contentHtml, setContentHtml] = useState('<p>Describe your department innovative practice methodology, tools used, and faculty implementation steps...</p>');
  const [outcomesAndImpact, setOutcomesAndImpact] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentLabel, setAttachmentLabel] = useState('');
  const [externalDemoUrl, setExternalDemoUrl] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [allowComments, setAllowComments] = useState(true);
  const [isPinned, setIsPinned] = useState(false);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [isShareable, setIsShareable] = useState(true);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [commentFilter, setCommentFilter] = useState<'all' | EurekaCommentStatus>('all');
  const [moderatorNotes, setModeratorNotes] = useState<Record<number, string>>({});

  useEffect(() => {
    if (departmentId === '' && accessibleDepartments.length > 0) {
      setDepartmentId(accessibleDepartments[0].id);
    }
  }, [accessibleDepartments, departmentId]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setSlug('');
    setDepartmentId(accessibleDepartments[0]?.id ?? '');
    setPracticeCategory(EUREKA_PRACTICE_CATEGORY_PRESETS[0]);
    setAuthorName(user.fullName || 'Department Coordinator');
    setAuthorDesignation('Department Innovation Coordinator');
    setAcademicYear('2026-27');
    setPublishedDate(new Date().toISOString().slice(0, 10));
    setCoverImageUrl('');
    setCoverImageCaption('');
    setSummary('');
    setContentHtml('<p>Describe your department innovative practice methodology, tools used, and faculty implementation steps...</p>');
    setOutcomesAndImpact('');
    setAttachmentUrl('');
    setAttachmentLabel('');
    setExternalDemoUrl('');
    setTagsText('');
    setAllowComments(true);
    setIsPinned(false);
    setIsFeatured(false);
    setIsPublished(true);
    setIsShareable(true);
  };

  const handleAttachmentUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingFile(true);
    try {
      const url = await uploadBinary(file);
      setAttachmentUrl(url);
      if (!attachmentLabel.trim()) setAttachmentLabel(file.name);
      notify('ok', `Uploaded toolkit file "${file.name}".`);
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setUploadingFile(false);
    }
  };

  const reorderPost = async (index: number, dir: -1 | 1) => {
    const items = [...eureka.posts];
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    try {
      const res = await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
        '/api/admin/eureka/posts/reorder',
        'PUT',
        { orderedIds: items.map((i) => i.id) },
      );
      notify('ok', res?.queuedForApproval && res.message ? res.message : 'Reordered Eureka practice posts.');
    } catch (err) {
      notify('err', (err as Error).message);
    }
  };

  const togglePostVisibility = async (post: EurekaPostItem) => {
    try {
      const res = await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
        `/api/admin/eureka/posts/${post.id}`,
        'PUT',
        { ...post, isPublished: !post.isPublished },
      );
      notify(
        'ok',
        res?.queuedForApproval && res.message
          ? res.message
          : `${!post.isPublished ? 'Published' : 'Hidden'} Eureka post "${post.title}".`,
      );
    } catch (err) {
      notify('err', (err as Error).message);
    }
  };

  const moderateComment = async (comment: EurekaCommentItem, nextStatus: EurekaCommentStatus) => {
    try {
      const res = await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
        `/api/admin/eureka/comments/${comment.id}`,
        'PUT',
        {
          status: nextStatus,
          moderatorNote: moderatorNotes[comment.id] ?? comment.moderatorNote ?? '',
        },
      );
      notify(
        'ok',
        res?.queuedForApproval && res.message
          ? res.message
          : `Comment by "${comment.authorName}" marked as ${nextStatus.toUpperCase()}.`,
      );
    } catch (err) {
      notify('err', (err as Error).message);
    }
  };

  const deleteComment = async (comment: EurekaCommentItem) => {
    try {
      const res = await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
        `/api/admin/eureka/comments/${comment.id}`,
        'DELETE',
      );
      notify(
        'ok',
        res?.queuedForApproval && res.message
          ? res.message
          : `Deleted comment by "${comment.authorName}".`,
      );
    } catch (err) {
      notify('err', (err as Error).message);
    }
  };

  const pendingCommentsCount = accessibleComments.filter(
    (c) => c.status === 'pending_approval',
  ).length;
  const filteredComments = accessibleComments.filter((c) =>
    commentFilter === 'all' ? true : c.status === commentFilter,
  );

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Lightbulb className="w-5 h-5 text-amber-600" />
          <span className="text-sm font-bold">
            Eureka — Department Innovative Practices Blog &amp; Comments (/eureka)
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('posts')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 ${
              subTab === 'posts'
                ? 'text-white border-transparent'
                : 'bg-stone-50 dark:bg-slate-800 border-stone-300 dark:border-slate-700'
            }`}
            style={subTab === 'posts' ? { backgroundColor: 'var(--primary-color)' } : undefined}
          >
            Practice Posts ({accessiblePosts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('comments')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 ${
              subTab === 'comments'
                ? 'text-white border-transparent'
                : 'bg-stone-50 dark:bg-slate-800 border-stone-300 dark:border-slate-700'
            }`}
            style={subTab === 'comments' ? { backgroundColor: 'var(--primary-color)' } : undefined}
          >
            Comments Moderation ({pendingCommentsCount} pending / {accessibleComments.length})
          </button>
          {!isDeptCoordinator && (
            <button
              type="button"
              onClick={() => setSubTab('config')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 ${
                subTab === 'config'
                  ? 'text-white border-transparent'
                  : 'bg-stone-50 dark:bg-slate-800 border-stone-300 dark:border-slate-700'
              }`}
              style={subTab === 'config' ? { backgroundColor: 'var(--primary-color)' } : undefined}
            >
              Eureka Portal Config
            </button>
          )}
        </div>
      </div>

      {!isSuperAdmin && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
          <strong>Department-Scoped &amp; Approval Protected:</strong>{' '}
          {isDeptCoordinator
            ? 'You can author and manage Eureka practices exclusively for your assigned department(s). '
            : ''}
          All new posts, edits, deletions, and comment moderation actions go through{' '}
          <em>Pending Approvals</em> for Super Admin verification before publishing.
        </div>
      )}

      {subTab === 'config' && !isDeptCoordinator ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
                '/api/admin/eureka/config',
                'PUT',
                cfgDraft,
              );
              notify(
                'ok',
                res?.queuedForApproval && res.message
                  ? res.message
                  : 'Eureka Portal configuration saved.',
              );
            } catch (err) {
              notify('err', (err as Error).message);
            }
          }}
          className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
        >
          <h3 className="text-sm font-bold">Eureka Innovative Practices Banner &amp; Anti-Spam Controls</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Hero Badge</label>
              <input
                type="text"
                value={cfgDraft.heroBadge}
                onChange={(e) => setCfgDraft({ ...cfgDraft, heroBadge: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Hero Title</label>
              <input
                type="text"
                value={cfgDraft.heroTitle}
                onChange={(e) => setCfgDraft({ ...cfgDraft, heroTitle: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">Hero Subtitle</label>
              <textarea
                rows={2}
                value={cfgDraft.heroSubtitle}
                onChange={(e) => setCfgDraft({ ...cfgDraft, heroSubtitle: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">IQAC / Eureka Editorial Desk Name</label>
              <input
                type="text"
                value={cfgDraft.editorialDeskName}
                onChange={(e) => setCfgDraft({ ...cfgDraft, editorialDeskName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Coordinator / Editorial Email</label>
              <input
                type="email"
                value={cfgDraft.editorialEmail}
                onChange={(e) => setCfgDraft({ ...cfgDraft, editorialEmail: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">Submission &amp; Quality Guidelines</label>
              <textarea
                rows={2}
                value={cfgDraft.submissionGuidelines}
                onChange={(e) => setCfgDraft({ ...cfgDraft, submissionGuidelines: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">Public Comment Moderation Notice</label>
              <textarea
                rows={2}
                value={cfgDraft.commentModerationNotice}
                onChange={(e) => setCfgDraft({ ...cfgDraft, commentModerationNotice: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div className="md:col-span-2 flex flex-wrap gap-5 pt-1">
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgDraft.allowPublicComments !== false}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, allowPublicComments: e.target.checked })}
                />
                <span>Allow Viewer Comments Portal-Wide</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgDraft.requireCaptchaOnComments !== false}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, requireCaptchaOnComments: e.target.checked })}
                />
                <span>Enforce Single-Use CAPTCHA &amp; Anti-Spam Filter on Comments</span>
              </label>
            </div>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-white font-bold"
            style={{ backgroundColor: 'var(--primary-color)' }}
          >
            {isSuperAdmin ? 'Save Eureka Config' : 'Queue Config for Super Admin Approval'}
          </button>
        </form>
      ) : subTab === 'comments' ? (
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-bold">
                Viewer Comments &amp; Anti-Spam Moderation Queue ({filteredComments.length})
              </h3>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'pending_approval', 'approved', 'spam', 'rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setCommentFilter(st)}
                  className={`px-2.5 py-1 rounded-lg border font-semibold capitalize whitespace-nowrap shrink-0 ${
                    commentFilter === st
                      ? 'text-white border-transparent'
                      : 'bg-stone-50 dark:bg-slate-800 border-stone-300 dark:border-slate-700'
                  }`}
                  style={commentFilter === st ? { backgroundColor: 'var(--primary-color)' } : undefined}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          {filteredComments.length === 0 ? (
            <p className="text-stone-500 py-8 text-center">
              No viewer comments in this moderation bucket.
            </p>
          ) : (
            <div className="space-y-3">
              {filteredComments.map((c) => {
                const parentPost = postById.get(c.postId);
                const postTitle = parentPost?.title || `Practice #${c.postId}`;
                return (
                  <div
                    key={c.id}
                    className="p-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                          <span className="font-bold text-amber-700 dark:text-amber-400">
                            {parentPost?.departmentCode || 'DEPT'}
                          </span>
                          <span className="text-stone-400">&middot;</span>
                          <span className="font-semibold text-stone-700 dark:text-slate-300">
                            {postTitle}
                          </span>
                          <span className="text-stone-400">&middot;</span>
                          <span
                            className={`font-bold uppercase ${
                              c.status === 'approved'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : c.status === 'pending_approval'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-rose-600'
                            }`}
                          >
                            {c.status.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="font-bold text-sm text-stone-900 dark:text-white">
                          {c.authorName}{' '}
                          <span className="text-xs font-normal text-stone-500">
                            ({c.authorAffiliation || 'Visitor'})
                            {c.authorEmail ? ` · ${c.authorEmail}` : ''}
                            {c.submittedIp ? ` · IP ${c.submittedIp}` : ''}
                          </span>
                        </p>
                      </div>
                      <span className="text-[11px] text-stone-500 tabular-nums">{c.createdAt}</span>
                    </div>

                    <p className="text-sm text-stone-700 dark:text-slate-200 leading-relaxed whitespace-pre-line bg-white dark:bg-slate-900 p-3 rounded-lg border border-stone-200 dark:border-slate-800">
                      {c.commentBody}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <input
                        type="text"
                        value={moderatorNotes[c.id] ?? c.moderatorNote ?? ''}
                        onChange={(e) =>
                          setModeratorNotes((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        placeholder="Optional moderator note..."
                        className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => moderateComment(c, 'approved')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => moderateComment(c, 'spam')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>Mark Spam</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => moderateComment(c, 'rejected')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteComment(c)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                          title="Delete comment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Form: Author / Edit Department Innovative Practice */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const payload = {
                  title: title.trim(),
                  slug: slug.trim() || undefined,
                  departmentId: Number(departmentId),
                  practiceCategory: practiceCategory.trim(),
                  authorName: authorName.trim(),
                  authorDesignation: authorDesignation.trim(),
                  academicYear: academicYear.trim(),
                  publishedDate: publishedDate.trim(),
                  coverImageUrl: coverImageUrl.trim(),
                  coverImageCaption: coverImageCaption.trim(),
                  summary: summary.trim(),
                  contentHtml,
                  outcomesAndImpact: outcomesAndImpact.trim(),
                  attachmentUrl: attachmentUrl.trim(),
                  attachmentLabel: attachmentLabel.trim(),
                  externalDemoUrl: externalDemoUrl.trim(),
                  tags: tagsText
                    .split(',')
                    .map((t) => t.trim())
                    .filter(Boolean),
                  allowComments,
                  isPinned,
                  isFeatured,
                  isPublished,
                  isShareable,
                };
                const res = editingId
                  ? await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
                      `/api/admin/eureka/posts/${editingId}`,
                      'PUT',
                      payload,
                    )
                  : await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
                      '/api/admin/eureka/posts',
                      'POST',
                      payload,
                    );
                notify(
                  'ok',
                  res?.queuedForApproval && res.message
                    ? res.message
                    : editingId
                      ? 'Eureka practice updated.'
                      : 'Eureka practice published.',
                );
                resetForm();
              } catch (err) {
                notify('err', (err as Error).message);
              }
            }}
            className="xl:col-span-7 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold">
                {editingId ? 'Edit Innovative Practice Post' : 'Publish Department Innovative Practice'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-stone-500 hover:underline font-semibold"
                >
                  Cancel Editing
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Innovative Practice Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Live Hardware-in-Loop Micro-Grid Studio for Final Year UG Courses"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Originating Department *</label>
                <select
                  required
                  value={departmentId === '' ? '' : String(departmentId)}
                  onChange={(e) => setDepartmentId(Number(e.target.value))}
                  disabled={isDeptCoordinator && accessibleDepartments.length <= 1}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950 disabled:opacity-75"
                >
                  {accessibleDepartments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <CustomSelectInput
                  label="Practice Category *"
                  value={practiceCategory}
                  onChange={setPracticeCategory}
                  options={[...EUREKA_PRACTICE_CATEGORY_PRESETS]}
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Author / Faculty Innovator *</label>
                <input
                  type="text"
                  required
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Designation</label>
                <input
                  type="text"
                  value={authorDesignation}
                  onChange={(e) => setAuthorDesignation(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Academic Year</label>
                  <input
                    type="text"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder="2025-26"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Published Date *</label>
                  <input
                    type="date"
                    required
                    value={publishedDate}
                    onChange={(e) => setPublishedDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">URL Slug (Optional)</label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="auto-generated-from-title"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Executive Summary *</label>
              <textarea
                rows={2}
                required
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Brief summary shown on the Eureka department cards..."
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>

            <RichTextEditor
              label="Innovative Practice Methodology & Challenge (Blogger Post Body)"
              value={contentHtml}
              onChange={setContentHtml}
              uploadBinary={uploadBinary}
              minHeight={240}
              maxPhotoMb={maxPhotoMb}
              autoCropEnabled={autoCrop}
            />

            <div>
              <label className="block font-semibold mb-1">Measurable Outcomes &amp; Student Impact</label>
              <textarea
                rows={2}
                value={outcomesAndImpact}
                onChange={(e) => setOutcomesAndImpact(e.target.value)}
                placeholder="Quantifiable metrics, CO-PO attainment gains, placement/hackathon impact..."
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>

            <div className="p-3 rounded-lg border border-stone-200 dark:border-slate-800 space-y-2">
              <ImageUploader
                label="Practice Cover / Lab Photograph"
                value={coverImageUrl}
                onChange={setCoverImageUrl}
                uploadBinary={uploadBinary}
                maxPhotoMb={maxPhotoMb}
                autoCropEnabled={autoCrop}
                aspectRatio="16:9"
              />
              <div>
                <label className="block font-semibold mb-1">Cover Photo Caption</label>
                <input
                  type="text"
                  value={coverImageCaption}
                  onChange={(e) => setCoverImageCaption(e.target.value)}
                  placeholder="Optional classroom or laboratory photo caption"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="p-3 rounded-lg border border-stone-200 dark:border-slate-800 space-y-2">
              <p className="font-bold">Implementation Toolkit / Demo Link (Optional)</p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 cursor-pointer font-semibold">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingFile ? 'Uploading...' : 'Upload Toolkit / PDF'}</span>
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    className="hidden"
                    onChange={(e) => handleAttachmentUpload(e.target.files?.[0])}
                  />
                </label>
                <span className="text-stone-400">or paste external Drive / Demo link:</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <Link2 className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={attachmentUrl}
                    onChange={(e) => setAttachmentUrl(e.target.value)}
                    placeholder="https://drive.google.com/... or /uploads/..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                  />
                </div>
                <input
                  type="text"
                  value={attachmentLabel}
                  onChange={(e) => setAttachmentLabel(e.target.value)}
                  placeholder="Toolkit Label (e.g. Lab Rubric & Playbook PDF)"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Interactive Demo / Video / Repository Link (Optional)</label>
                <div className="relative">
                  <Link2 className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={externalDemoUrl}
                    onChange={(e) => setExternalDemoUrl(e.target.value)}
                    placeholder="https://... live simulation, GitHub lab repo, or lecture recording URL"
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Tags (comma-separated)</label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="e.g. OBE, Flipped Classroom, Clean Energy, Project Based"
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                />
                <span>Published</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowComments}
                  onChange={(e) => setAllowComments(e.target.checked)}
                />
                <span>Allow Reader Comments</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                />
                <span>Pin to Top</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                />
                <span>Featured Practice</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isShareable}
                  onChange={(e) => setIsShareable(e.target.checked)}
                />
                <span>Allow Social Share</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-white font-bold"
              style={{ backgroundColor: 'var(--primary-color)' }}
            >
              {editingId
                ? isSuperAdmin
                  ? 'Save Practice Updates'
                  : 'Submit Update for Super Admin Approval'
                : isSuperAdmin
                  ? 'Publish Eureka Innovative Practice'
                  : 'Submit Practice for Super Admin Approval'}
            </button>
          </form>

          {/* Right List: Managed Department Posts */}
          <div className="xl:col-span-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">
              Department Innovative Practices ({accessiblePosts.length})
            </h3>
            <div className="space-y-2.5 max-h-[960px] overflow-y-auto pr-1">
              {accessiblePosts.length === 0 ? (
                <p className="text-stone-500 py-6 text-center">
                  No innovative practices added for your scope yet.
                </p>
              ) : (
                accessiblePosts.map((post, idx) => (
                  <div
                    key={post.id}
                    className="p-3 rounded-lg border border-stone-200 dark:border-slate-800 flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                          <span className="font-bold text-amber-700 dark:text-amber-400">
                            {post.departmentCode}
                          </span>
                          <span className="text-stone-400">&middot;</span>
                          <span>{post.publishedDate}</span>
                          {!post.isPublished && (
                            <>
                              <span className="text-stone-400">&middot;</span>
                              <span className="font-semibold text-stone-500">Hidden</span>
                            </>
                          )}
                          {post.moderationStatus === 'pending_approval' && (
                            <>
                              <span className="text-stone-400">&middot;</span>
                              <span className="font-bold text-amber-700 dark:text-amber-400">
                                Pending Super Admin Approval
                              </span>
                            </>
                          )}
                          {post.moderationStatus === 'rejected' && (
                            <>
                              <span className="text-stone-400">&middot;</span>
                              <span className="font-bold text-rose-600">Rejected</span>
                            </>
                          )}
                        </div>
                        <p className="font-bold text-sm text-stone-900 dark:text-white leading-snug line-clamp-1">
                          {post.title}
                        </p>
                        <p className="text-stone-500 dark:text-slate-400 truncate">
                          {post.practiceCategory} &middot; {post.authorName}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1">
                      {!isDeptCoordinator && (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => reorderPost(idx, -1)}
                            className="p-1 rounded border disabled:opacity-30"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === eureka.posts.length - 1}
                            onClick={() => reorderPost(idx, 1)}
                            className="p-1 rounded border disabled:opacity-30"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => togglePostVisibility(post)}
                        className="p-1 rounded border"
                        title={post.isPublished ? 'Hide post' : 'Publish post'}
                      >
                        {post.isPublished ? (
                          <Eye className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-stone-500" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(post.id);
                          setTitle(post.title);
                          setSlug(post.slug);
                          setDepartmentId(post.departmentId);
                          setPracticeCategory(post.practiceCategory);
                          setAuthorName(post.authorName);
                          setAuthorDesignation(post.authorDesignation || '');
                          setAcademicYear(post.academicYear);
                          setPublishedDate(post.publishedDate);
                          setCoverImageUrl(post.coverImageUrl || '');
                          setCoverImageCaption(post.coverImageCaption || '');
                          setSummary(post.summary);
                          setContentHtml(post.contentHtml || '');
                          setOutcomesAndImpact(post.outcomesAndImpact || '');
                          setAttachmentUrl(post.attachmentUrl || '');
                          setAttachmentLabel(post.attachmentLabel || '');
                          setExternalDemoUrl(post.externalDemoUrl || '');
                          setTagsText((post.tags || []).join(', '));
                          setAllowComments(post.allowComments !== false);
                          setIsPinned(Boolean(post.isPinned));
                          setIsFeatured(Boolean(post.isFeatured));
                          setIsPublished(post.isPublished !== false);
                          setIsShareable(post.isShareable !== false);
                        }}
                        className="px-2.5 py-1 rounded border font-semibold"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          adminFetch<{ queuedForApproval?: boolean; message?: string }>(
                            `/api/admin/eureka/posts/${post.id}`,
                            'DELETE',
                          )
                            .then((res) =>
                              notify(
                                'ok',
                                res?.queuedForApproval && res.message
                                  ? res.message
                                  : `Deleted Eureka practice "${post.title}".`,
                              ),
                            )
                            .catch((err) => notify('err', (err as Error).message))
                        }
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                        title="Delete post"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
