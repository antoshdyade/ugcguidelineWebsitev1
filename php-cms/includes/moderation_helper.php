<?php
declare(strict_types=1);

/**
 * SVCOER PHP CMS — Super Admin Content Moderation & Approval Workflow Helper
 * Non-super-admin roles queue creates, updates, deletions, reorders, and portal configs
 * in `content_pending_revisions` without altering live published records until a Super Admin approves.
 */

function cmsIsSuperAdmin(?array $user): bool
{
    return is_array($user) && (($user['role'] ?? '') === 'super_admin');
}

function cmsModerationTableConfig(): array
{
    return [
        'cms_kv_config' => [
            'label'           => 'Portal Configuration / Global Settings',
            'virtual'         => true,
            'status_col'      => null,
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => false,
            'title_cols'      => ['_config_key'],
            'allowed_cols'    => [],
        ],
        'cms_collection_reorder' => [
            'label'           => 'Display Order Change',
            'virtual'         => true,
            'status_col'      => null,
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => false,
            'title_cols'      => ['move'],
            'allowed_cols'    => [],
        ],
        'categories' => [
            'label'           => 'Navigation Category',
            'status_col'      => null,
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['name', 'slug'],
            'allowed_cols'    => ['slug', 'name', 'short_label', 'ugc_code', 'description', 'show_in_menu', 'menu_location', 'show_on_home', 'sort_order'],
        ],
        'pages' => [
            'label'        => 'CMS Page',
            'status_col'   => 'status',
            'pub_col'      => 'is_published',
            'share_col'    => 'is_shareable',
            'title_cols'   => ['title', 'slug'],
            'allowed_cols' => [
                'category_id', 'slug', 'title', 'subtitle', 'content_html', 'meta_description',
                'attached_pdf_url', 'attached_pdf_label', 'elements_json', 'is_published', 'show_share_bar',
                'is_shareable', 'sort_order', 'updated_by', 'updated_at', 'status',
            ],
        ],
        'departments' => [
            'label'        => 'Department Microsite',
            'status_col'   => 'status',
            'pub_col'      => 'is_published',
            'share_col'    => 'is_shareable',
            'title_cols'   => ['name', 'code'],
            'allowed_cols' => [
                'slug', 'code', 'name', 'short_name', 'established_year', 'intake_capacity',
                'nba_status', 'hod_name', 'hod_message', 'overview', 'vision', 'mission',
                'hero_image_url', 'library_json', 'faculty_field_schema_json', 'is_published',
                'is_shareable', 'sort_order', 'status',
            ],
        ],
        'department_subpages' => [
            'label'        => 'Department Sub-Page',
            'status_col'   => 'status',
            'pub_col'      => 'is_published',
            'share_col'    => 'is_shareable',
            'title_cols'   => ['title', 'slug'],
            'allowed_cols' => [
                'department_id', 'slug', 'title', 'page_type', 'content_html',
                'photos_json', 'items_json', 'sort_order', 'is_published',
                'is_shareable', 'updated_at', 'status',
            ],
        ],
        'faculty' => [
            'label'           => 'Faculty Profile',
            'status_col'      => null,
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['name', 'designation'],
            'allowed_cols'    => [
                'department_id', 'name', 'designation', 'qualification', 'specialization',
                'email', 'phone', 'experience_years', 'photo_url', 'external_profile_url',
                'external_profile_label', 'custom_fields_json', 'is_hod', 'sort_order',
            ],
        ],
        'department_labs' => [
            'label'           => 'Department Laboratory',
            'status_col'      => null,
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['name'],
            'allowed_cols'    => ['department_id', 'name', 'area_sqft', 'equipment_summary', 'incharge', 'photo_url', 'sort_order'],
        ],
        'conferences' => [
            'label'        => 'Conference / Workshop / FDP',
            'status_col'   => 'status',
            'pub_col'      => 'is_published',
            'share_col'    => 'is_shareable',
            'title_cols'   => ['short_name', 'title'],
            'allowed_cols' => [
                'slug', 'title', 'short_name', 'scope', 'theme', 'start_date', 'end_date',
                'venue', 'mode', 'organizing_department', 'indexing_partners_json',
                'contact_email', 'contact_phone', 'banner_url', 'hero_slides_json',
                'overview_html', 'cfp_html', 'tracks_json', 'important_dates_json',
                'people_json', 'schedule_json', 'fee_tiers_json', 'submission_mode',
                'external_submission_url', 'external_submission_label',
                'submission_instructions_html', 'enable_poster_presentation',
                'poster_dimensions', 'poster_guidelines_html', 'poster_template_url',
                'poster_prizes_text', 'poster_items_json', 'custom_sections_json',
                'is_published', 'is_featured', 'is_shareable', 'sort_order', 'status',
            ],
        ],
        'sliders' => [
            'label'        => 'Hero Slider',
            'status_col'   => 'status',
            'pub_col'      => 'is_active',
            'share_col'    => null,
            'title_cols'   => ['title'],
            'allowed_cols' => ['title', 'caption', 'image_url', 'cta_label', 'cta_link', 'sort_order', 'is_active', 'status'],
        ],
        'ticker_items' => [
            'label'        => 'Ticker Announcement',
            'status_col'   => 'status',
            'pub_col'      => 'is_active',
            'share_col'    => null,
            'title_cols'   => ['text'],
            'allowed_cols' => ['text', 'link_url', 'badge_text', 'is_active', 'sort_order', 'status'],
        ],
        'campus_events' => [
            'label'        => 'Campus News / Event',
            'status_col'   => 'status',
            'pub_col'      => null,
            'share_col'    => 'is_shareable',
            'title_cols'   => ['title'],
            'allowed_cols' => ['title', 'event_date', 'category', 'summary', 'content_html', 'image_url', 'is_featured', 'is_shareable', 'sort_order', 'status'],
        ],
        'documents' => [
            'label'        => 'Repository Document',
            'status_col'   => 'status',
            'pub_col'      => null,
            'share_col'    => null,
            'title_cols'   => ['title'],
            'allowed_cols' => ['title', 'category', 'source_type', 'file_url', 'file_name', 'file_size_bytes', 'mime_type', 'uploaded_at', 'uploaded_by', 'is_quick_link', 'sort_order', 'status'],
        ],
        'gallery_albums' => [
            'label'        => 'Gallery Album',
            'status_col'   => 'status',
            'pub_col'      => null,
            'share_col'    => 'is_shareable',
            'title_cols'   => ['title'],
            'allowed_cols' => ['title', 'category', 'event_date', 'cover_url', 'description', 'is_shareable', 'sort_order', 'status'],
        ],
        'gallery_photos' => [
            'label'           => 'Gallery Photo / Video',
            'status_col'      => null,
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['caption', 'video_url', 'image_url'],
            'allowed_cols'    => ['album_id', 'media_type', 'image_url', 'caption', 'alt_text', 'video_url', 'video_source', 'duration_label', 'sort_order'],
        ],
        'leadership_profiles' => [
            'label'        => 'Leadership Profile',
            'status_col'   => 'status',
            'pub_col'      => null,
            'share_col'    => null,
            'title_cols'   => ['name', 'role_title'],
            'allowed_cols' => ['role_title', 'name', 'qualification', 'email', 'phone', 'photo_url', 'bio', 'committee_group', 'sort_order', 'status'],
        ],
        'telephone_directory' => [
            'label'        => 'Directory Entry',
            'status_col'   => 'status',
            'pub_col'      => null,
            'share_col'    => null,
            'title_cols'   => ['officer_name', 'section'],
            'allowed_cols' => ['section', 'officer_name', 'designation', 'extension', 'direct_phone', 'email', 'sort_order', 'status'],
        ],
        'custom_home_components' => [
            'label'        => 'Home HTML Component',
            'status_col'   => 'status',
            'pub_col'      => 'is_active',
            'share_col'    => null,
            'title_cols'   => ['title'],
            'allowed_cols' => ['title', 'placement', 'html_content', 'sort_order', 'is_active', 'status'],
        ],
        'social_media_links' => [
            'label'           => 'Social Media Link',
            'status_col'      => null,
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['label', 'platform'],
            'allowed_cols'    => ['platform', 'label', 'url', 'handle', 'custom_svg', 'is_active', 'sort_order'],
        ],
        'feedback_sections' => [
            'label'           => 'Feedback Cell Section',
            'status_col'      => null,
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['section_name', 'slug'],
            'allowed_cols'    => ['slug', 'section_name', 'subsections_json', 'recipient_emails', 'cc_emails', 'incharge_name', 'incharge_designation', 'sla_days', 'auto_email_enabled', 'is_active', 'sort_order'],
        ],
        'placement_stats' => [
            'label'        => 'Placement Statistic Row',
            'status_col'   => 'status',
            'pub_col'      => null,
            'share_col'    => null,
            'title_cols'   => ['academic_year', 'branch'],
            'allowed_cols' => ['academic_year', 'branch', 'eligible_students', 'placed_students', 'highest_package_lpa', 'average_package_lpa', 'top_recruiters_list', 'sort_order', 'status'],
        ],
        'placement_stories' => [
            'label'        => 'Congratulations Story',
            'status_col'   => 'status',
            'pub_col'      => null,
            'share_col'    => 'is_shareable',
            'title_cols'   => ['student_name', 'company'],
            'allowed_cols' => ['entry_type', 'headline', 'student_name', 'batch_year', 'branch', 'company', 'role_title', 'package_lpa', 'photo_url', 'quote_text', 'is_featured', 'is_shareable', 'sort_order', 'status'],
        ],
        'placement_notices' => [
            'label'        => 'Placement Notice',
            'status_col'   => 'status',
            'pub_col'      => null,
            'share_col'    => 'is_shareable',
            'title_cols'   => ['title'],
            'allowed_cols' => ['title', 'notice_date', 'category', 'summary', 'attachment_url', 'link_label', 'is_pinned', 'is_shareable', 'sort_order', 'status'],
        ],
        'placement_custom_sections' => [
            'label'        => 'Placement Custom Section',
            'status_col'   => 'status',
            'pub_col'      => 'is_published',
            'share_col'    => null,
            'title_cols'   => ['title'],
            'allowed_cols' => ['title', 'subtitle', 'section_type', 'html_content', 'payload_json', 'cta_label', 'cta_url', 'is_published', 'sort_order', 'status'],
        ],
        'research_projects' => [
            'label'        => 'Funded Research Project',
            'status_col'   => 'moderation_status',
            'pub_col'      => 'is_published',
            'share_col'    => 'is_shareable',
            'title_cols'   => ['title'],
            'allowed_cols' => ['title', 'funding_agency', 'principal_investigator', 'co_investigator', 'department_code', 'grant_amount_lakhs', 'sanction_year', 'duration', 'status', 'project_code', 'summary', 'document_url', 'is_published', 'is_shareable', 'sort_order', 'moderation_status'],
        ],
        'research_patents' => [
            'label'        => 'Patent / Publication / MoU',
            'status_col'   => 'moderation_status',
            'pub_col'      => 'is_published',
            'share_col'    => 'is_shareable',
            'title_cols'   => ['title'],
            'allowed_cols' => ['item_type', 'title', 'inventors_or_lead', 'department_code', 'reference_number', 'filing_or_grant_date', 'status', 'partner_or_agency', 'summary', 'external_url', 'is_published', 'is_shareable', 'sort_order', 'moderation_status'],
        ],
        'sports_facilities' => [
            'label'        => 'Sports Facility',
            'status_col'   => 'status',
            'pub_col'      => 'is_published',
            'share_col'    => null,
            'title_cols'   => ['name'],
            'allowed_cols' => ['name', 'facility_type', 'dimensions_or_capacity', 'timings', 'incharge_name', 'description', 'image_url', 'custom_fields_json', 'is_published', 'sort_order', 'status'],
        ],
        'sports_events' => [
            'label'        => 'Sports Event / Meet',
            'status_col'   => 'moderation_status',
            'pub_col'      => 'is_published',
            'share_col'    => 'is_shareable',
            'title_cols'   => ['title'],
            'allowed_cols' => ['title', 'event_type', 'discipline', 'event_date', 'venue', 'organizer', 'status', 'registration_url', 'description', 'banner_url', 'is_published', 'is_shareable', 'sort_order', 'moderation_status'],
        ],
        'sports_achievements' => [
            'label'        => 'Sports Achievement',
            'status_col'   => 'status',
            'pub_col'      => null,
            'share_col'    => null,
            'title_cols'   => ['student_or_team_name', 'event_name'],
            'allowed_cols' => ['student_or_team_name', 'department_code', 'batch_year', 'sport_name', 'level', 'medal_or_rank', 'event_name', 'event_date', 'photo_url', 'highlights', 'is_featured', 'sort_order', 'status'],
        ],
        'sports_gallery' => [
            'label'        => 'Sports Gallery Item',
            'status_col'   => 'status',
            'pub_col'      => 'is_published',
            'share_col'    => null,
            'title_cols'   => ['title'],
            'allowed_cols' => ['title', 'media_type', 'category', 'media_url', 'thumbnail_url', 'event_date', 'caption', 'is_published', 'sort_order', 'status'],
        ],
        'sports_notices' => [
            'label'        => 'Sports Notice',
            'status_col'   => 'status',
            'pub_col'      => 'is_published',
            'share_col'    => null,
            'title_cols'   => ['title'],
            'allowed_cols' => ['title', 'notice_date', 'category', 'summary', 'attachment_url', 'registration_link', 'is_pinned', 'is_published', 'sort_order', 'status'],
        ],
        'facilities' => [
            'label'        => 'Campus Facility',
            'status_col'   => 'status',
            'pub_col'      => 'is_published',
            'share_col'    => 'is_shareable',
            'title_cols'   => ['title'],
            'allowed_cols' => ['title', 'category', 'short_summary', 'description_html', 'location_block', 'capacity', 'timings', 'incharge_name', 'incharge_email', 'incharge_phone', 'image_url', 'brochure_url', 'custom_fields_json', 'is_featured', 'is_published', 'is_shareable', 'sort_order', 'status'],
        ],
        'tender_notices' => [
            'label'        => 'Tender / Purchase Notice',
            'status_col'   => 'moderation_status',
            'pub_col'      => 'is_published',
            'share_col'    => 'is_shareable',
            'title_cols'   => ['reference_number', 'title'],
            'allowed_cols' => [
                'reference_number', 'title', 'category', 'department_name', 'procurement_mode',
                'estimated_value', 'emd_amount', 'tender_fee', 'publish_date', 'pre_bid_date',
                'submission_deadline', 'bid_opening_date', 'lifecycle_status', 'summary',
                'eligibility_html', 'nit_pdf_url', 'boq_url', 'corrigendum_note',
                'corrigendum_url', 'awarded_to', 'awarded_value', 'po_reference',
                'custom_fields_json', 'is_pinned', 'is_published', 'is_shareable',
                'sort_order', 'moderation_status',
            ],
        ],
        'press_cutouts' => [
            'label'        => 'Newspaper Cutout & Media',
            'status_col'   => 'moderation_status',
            'pub_col'      => 'is_published',
            'share_col'    => 'is_shareable',
            'title_cols'   => ['publication_name', 'title'],
            'allowed_cols' => [
                'title', 'publication_name', 'edition_or_location', 'publication_date', 'category',
                'description', 'thumbnail_url', 'cutout_source_type', 'cutout_url', 'cutout_file_name',
                'external_article_url', 'page_or_column', 'journalist_or_byline', 'custom_fields_json',
                'is_pinned', 'is_featured', 'is_published', 'is_shareable', 'moderation_status',
                'submitted_by', 'sort_order',
            ],
        ],
        'news_articles' => [
            'label'        => 'News Article & Chronicle',
            'status_col'   => 'moderation_status',
            'pub_col'      => 'is_published',
            'share_col'    => 'is_shareable',
            'title_cols'   => ['title', 'category'],
            'allowed_cols' => [
                'slug', 'title', 'subtitle', 'category', 'department_id', 'department_name',
                'author_name', 'author_role', 'published_date', 'read_time_minutes',
                'cover_image_url', 'cover_caption', 'summary', 'content_html',
                'attachment_url', 'attachment_label', 'tags_json', 'custom_fields_json',
                'is_breaking', 'is_featured', 'is_pinned', 'is_published', 'is_shareable',
                'view_count', 'moderation_status', 'submitted_by', 'sort_order',
            ],
        ],
        'eureka_posts' => [
            'label'        => 'Eureka Innovative Practice',
            'status_col'   => 'moderation_status',
            'pub_col'      => 'is_published',
            'share_col'    => 'is_shareable',
            'title_cols'   => ['department_code', 'title'],
            'allowed_cols' => [
                'slug', 'title', 'department_id', 'department_code', 'department_name',
                'practice_category', 'author_name', 'author_designation', 'academic_year',
                'published_date', 'cover_image_url', 'summary', 'problem_statement',
                'body_html', 'outcomes_and_impact', 'attachment_url', 'attachment_label',
                'tags_json', 'allow_comments', 'is_featured', 'is_published', 'is_shareable',
                'moderation_status', 'submitted_by', 'sort_order',
            ],
        ],
        'eureka_comments' => [
            'label'           => 'Eureka Viewer Comment',
            'status_col'      => 'status',
            'approved_status' => 'approved',
            'rejected_status' => 'rejected',
            'pub_col'         => null,
            'share_col'       => null,
            'title_cols'      => ['author_name', 'post_title'],
            'allowed_cols'    => [
                'post_id', 'post_title', 'department_id', 'department_code',
                'author_name', 'author_email', 'author_affiliation', 'comment_body',
                'status', 'moderator_note', 'moderated_by', 'moderated_at',
                'submitted_ip', 'submitted_at',
            ],
        ],
        'alumni_profiles' => [
            'label'           => 'Alumni Profile',
            'status_col'      => 'status',
            'approved_status' => 'approved',
            'rejected_status' => 'rejected',
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['full_name', 'email'],
            'allowed_cols'    => [
                'full_name', 'email', 'password_hash', 'phone', 'graduation_year',
                'department_code', 'department_name', 'degree', 'current_company', 'designation',
                'location', 'chapter', 'linkedin_url', 'photo_url', 'bio',
                'open_to_mentorship', 'is_featured', 'status', 'sort_order', 'registered_at',
            ],
        ],
        'alumni_jobs' => [
            'label'           => 'Alumni Job Posting',
            'status_col'      => 'status',
            'approved_status' => 'open',
            'rejected_status' => 'closed',
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['title', 'company'],
            'allowed_cols'    => [
                'title', 'company', 'location', 'job_type', 'department_focus', 'experience_range',
                'compensation', 'description', 'apply_url_or_email', 'posted_by_alumni_name',
                'posted_by_batch', 'deadline_date', 'status', 'posted_at', 'sort_order',
            ],
        ],
        'alumni_events' => [
            'label'           => 'Alumni Chapter Event',
            'status_col'      => null,
            'pub_col'         => 'is_active',
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['title', 'chapter'],
            'allowed_cols'    => ['title', 'chapter', 'event_date', 'venue', 'organizer', 'description', 'banner_url', 'registration_url', 'rsvp_count', 'is_active', 'sort_order'],
        ],
        'alumni_discussion_topics' => [
            'label'           => 'Alumni Discussion Topic',
            'status_col'      => null,
            'pub_col'         => 'is_active',
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['title'],
            'allowed_cols'    => ['slug', 'title', 'description', 'is_active', 'sort_order'],
        ],
        'alumni_discussion_posts' => [
            'label'           => 'Alumni Discussion Post',
            'status_col'      => 'status',
            'approved_status' => 'approved',
            'rejected_status' => 'rejected',
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['title'],
            'allowed_cols'    => ['topic_id', 'author_alumni_id', 'author_name', 'author_batch', 'author_role', 'title', 'summary', 'content', 'status', 'is_pinned', 'created_at', 'updated_at'],
        ],
        'alumni_discussion_comments' => [
            'label'           => 'Alumni Discussion Reply',
            'status_col'      => null,
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['author_name'],
            'allowed_cols'    => ['post_id', 'author_alumni_id', 'author_name', 'author_batch', 'body', 'created_at'],
        ],
        'alumni_achievers' => [
            'label'           => 'Distinguished Alumni Achiever',
            'status_col'      => null,
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['full_name', 'award_title'],
            'allowed_cols'    => ['full_name', 'batch_year', 'department_code', 'designation', 'organization', 'award_title', 'citation', 'photo_url', 'linkedin_url', 'sort_order'],
        ],
        'alumni_pledges' => [
            'label'           => 'Alumni Endowment Pledge',
            'status_col'      => 'status',
            'approved_status' => 'acknowledged',
            'rejected_status' => 'pending',
            'pub_col'         => null,
            'share_col'       => null,
            'deferred_insert' => true,
            'title_cols'      => ['full_name', 'pledge_type'],
            'allowed_cols'    => ['full_name', 'email', 'phone', 'batch_year', 'department_code', 'pledge_type', 'amount_or_support', 'message', 'status', 'submitted_at'],
        ],
    ];
}

function cmsModerationStatusBadge(string $status): string
{
    switch ($status) {
        case 'pending_approval':
            return '<span style="display:inline-block;padding:0.15rem 0.5rem;border-radius:999px;font-size:0.7rem;font-weight:700;background:#FEF3C7;color:#92400E;border:1px solid #FCD34D;">Pending Approval</span>';
        case 'rejected':
            return '<span style="display:inline-block;padding:0.15rem 0.5rem;border-radius:999px;font-size:0.7rem;font-weight:700;background:#FFE4E6;color:#9F1239;border:1px solid #FDA4AF;">Rejected</span>';
        case 'draft':
            return '<span style="display:inline-block;padding:0.15rem 0.5rem;border-radius:999px;font-size:0.7rem;font-weight:700;background:#F5F5F4;color:#57534E;border:1px solid #D6D3D1;">Draft</span>';
        default:
            return '<span style="display:inline-block;padding:0.15rem 0.5rem;border-radius:999px;font-size:0.7rem;font-weight:700;background:#ECFDF5;color:#065F46;border:1px solid #A7F3D0;">Published</span>';
    }
}

function cmsCountPendingApprovals(PDO $pdo): int
{
    try {
        return (int)$pdo->query("SELECT COUNT(*) FROM content_pending_revisions WHERE status = 'pending_approval'")->fetchColumn();
    } catch (Throwable $ignored) {
        return 0;
    }
}

function cmsInsertRevisionRow(
    PDO $pdo,
    array $user,
    string $table,
    ?int $entityId,
    string $actionType,
    string $title,
    ?array $currentSnapshot,
    ?array $proposedPayload
): int {
    $stmt = $pdo->prepare(
        'INSERT INTO content_pending_revisions
         (entity_table, entity_id, action_type, entity_title, current_snapshot_json, proposed_payload_json, submitted_by_user_id, submitted_by_name, submitted_by_email, submitted_by_role, status, submitted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $table,
        $entityId,
        $actionType,
        mb_substr(trim($title) ?: ($table . ' #' . ($entityId ?? 0)), 0, 250),
        $currentSnapshot !== null ? json_encode($currentSnapshot, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
        $proposedPayload !== null ? json_encode($proposedPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
        isset($user['id']) ? (int)$user['id'] : null,
        (string)($user['full_name'] ?? $user['email'] ?? 'Editor'),
        (string)($user['email'] ?? ''),
        (string)($user['role'] ?? 'content_editor'),
        'pending_approval',
        gmdate('Y-m-d\TH:i:s\Z'),
    ]);
    $revId = (int)$pdo->lastInsertId();
    if (function_exists('logAudit')) {
        logAudit($pdo, $user, 'submitted_for_approval:' . $actionType, $table, $title);
    }
    return $revId;
}

function cmsQueuePendingCreate(PDO $pdo, array $user, string $table, int $insertedId, string $title, array $payload): int
{
    return cmsInsertRevisionRow($pdo, $user, $table, $insertedId, 'create', $title, null, $payload);
}

function cmsQueueDeferredCreate(PDO $pdo, array $user, string $table, string $title, array $payload): int
{
    return cmsInsertRevisionRow($pdo, $user, $table, 0, 'create', $title, null, $payload);
}

function cmsQueuePendingUpdate(PDO $pdo, array $user, string $table, int $entityId, string $title, array $currentSnapshot, array $proposedPayload): int
{
    return cmsInsertRevisionRow($pdo, $user, $table, $entityId, 'update', $title, $currentSnapshot, $proposedPayload);
}

function cmsQueuePendingDelete(PDO $pdo, array $user, string $table, int $entityId, string $title, array $currentSnapshot): int
{
    return cmsInsertRevisionRow($pdo, $user, $table, $entityId, 'delete', $title, $currentSnapshot, null);
}

function cmsQueueKvConfigRevision(
    PDO $pdo,
    array $user,
    string $configKey,
    string $title,
    ?array $currentSnapshot,
    array $proposedPayload
): int {
    $snap = $currentSnapshot;
    if (is_array($snap)) {
        $snap['_config_key'] = $configKey;
    }
    $prop = $proposedPayload;
    $prop['_config_key'] = $configKey;
    return cmsInsertRevisionRow($pdo, $user, 'cms_kv_config', 1, 'update', $title, $snap, $prop);
}

function cmsQueueCollectionSwapRevision(
    PDO $pdo,
    array $user,
    string $table,
    int $itemId,
    string $dir,
    string $title,
    ?string $whereCol = null,
    ?int $whereVal = null,
    string $tieOrder = 'id ASC'
): int {
    $dirClean = $dir === 'down' ? 'down' : 'up';
    return cmsInsertRevisionRow(
        $pdo,
        $user,
        'cms_collection_reorder',
        $itemId,
        'update',
        $title,
        ['target' => $table . ' #' . $itemId, 'direction' => 'current'],
        [
            'move'       => $table . ' #' . $itemId . ' (' . ($dirClean === 'down' ? 'Move Down' : 'Move Up') . ')',
            '_table'     => $table,
            '_item_id'   => $itemId,
            '_dir'       => $dirClean,
            '_where_col' => $whereCol,
            '_where_val' => $whereVal,
            '_tie_order' => $tieOrder,
        ]
    );
}

function cmsApplyKvConfigApproval(PDO $pdo, array $proposed): array
{
    $cfgKey = (string)($proposed['_config_key'] ?? '');
    if ($cfgKey === '') {
        return ['ok' => false, 'error' => 'Missing _config_key in queued configuration revision.'];
    }
    $payload = $proposed;
    unset($payload['_config_key']);

    switch ($cfgKey) {
        case 'seo_settings':
            if (function_exists('saveSeoSettings')) {
                saveSeoSettings($pdo, $payload);
            }
            return ['ok' => true];

        case 'portal_menu_items':
            if (function_exists('savePortalMenuItems')) {
                $items = isset($payload['items']) && is_array($payload['items']) ? $payload['items'] : array_values($payload);
                savePortalMenuItems($pdo, $items);
            }
            return ['ok' => true];

        case 'header_config':
            if (function_exists('saveHeaderConfig') && is_array($payload['headerConfig'] ?? null)) {
                saveHeaderConfig($pdo, $payload['headerConfig']);
            }
            if (function_exists('saveTopBarLinks') && is_array($payload['topBarLinks'] ?? null)) {
                saveTopBarLinks($pdo, $payload['topBarLinks']);
            }
            return ['ok' => true];

        case 'footer_config':
            if (function_exists('saveFooterConfig') && is_array($payload['footerConfig'] ?? null)) {
                saveFooterConfig($pdo, $payload['footerConfig']);
            }
            if (function_exists('saveFooterColumns') && is_array($payload['footerColumns'] ?? null)) {
                saveFooterColumns($pdo, $payload['footerColumns']);
            }
            return ['ok' => true];

        case 'social_sharing_config':
            if (function_exists('saveSocialSharingConfig')) {
                saveSocialSharingConfig($pdo, $payload);
            }
            return ['ok' => true];

        case 'credits_page_config':
            if (function_exists('saveCreditsPageConfig')) {
                saveCreditsPageConfig($pdo, $payload);
            }
            return ['ok' => true];

        case 'site_languages':
            if (function_exists('saveSiteLanguages')) {
                $langs = isset($payload['languages']) && is_array($payload['languages']) ? $payload['languages'] : array_values($payload);
                saveSiteLanguages($pdo, $langs);
            }
            return ['ok' => true];

        case 'tts_config':
            if (function_exists('saveTtsConfig')) {
                saveTtsConfig($pdo, $payload);
            }
            return ['ok' => true];

        case 'document_category_configs':
            if (function_exists('saveDocumentCategoryConfigs')) {
                $cats = isset($payload['categories']) && is_array($payload['categories']) ? $payload['categories'] : array_values($payload);
                saveDocumentCategoryConfigs($pdo, $cats);
            }
            $oldName = trim((string)($proposed['_rename_old'] ?? ''));
            $newName = trim((string)($proposed['_rename_new'] ?? ''));
            if ($oldName !== '' && $newName !== '' && $oldName !== $newName) {
                $pdo->prepare('UPDATE documents SET category = ? WHERE category = ?')->execute([$newName, $oldName]);
            }
            return ['ok' => true];

        case 'tender_portal_config':
            if (function_exists('saveTenderPortalConfig')) {
                saveTenderPortalConfig($pdo, $payload);
            }
            return ['ok' => true];

        case 'press_coverage_portal_config':
            if (function_exists('savePressCoveragePortalConfig')) {
                savePressCoveragePortalConfig($pdo, $payload);
            }
            return ['ok' => true];

        case 'news_articles_portal_config':
            if (function_exists('saveNewsArticlesPortalConfig')) {
                saveNewsArticlesPortalConfig($pdo, $payload);
            }
            return ['ok' => true];

        case 'eureka_portal_config':
            if (function_exists('saveEurekaPortalConfig')) {
                saveEurekaPortalConfig($pdo, $payload);
            }
            return ['ok' => true];

        case 'grievance_portal_config':
            if (function_exists('saveGrievancePortalConfig')) {
                saveGrievancePortalConfig($pdo, $payload);
            }
            return ['ok' => true];

        case 'research_portfolio_config':
            if (function_exists('saveResearchPortfolioConfig')) {
                saveResearchPortfolioConfig($pdo, $payload);
            }
            return ['ok' => true];

        case 'research_slider_slides':
        case 'placement_upcoming_drives':
            $list = isset($payload['items']) && is_array($payload['items']) ? array_values($payload['items']) : array_values($payload);
            $pdo->prepare('INSERT INTO cms_kv_store (key_name, val_json) VALUES (?, ?) ON DUPLICATE KEY UPDATE val_json = VALUES(val_json)')
                ->execute([$cfgKey, json_encode($list, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
            return ['ok' => true];

        case 'sports_portal_config':
        case 'facilities_portal_config':
            $pdo->prepare('INSERT INTO cms_kv_store (key_name, val_json) VALUES (?, ?) ON DUPLICATE KEY UPDATE val_json = VALUES(val_json)')
                ->execute([$cfgKey, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
            return ['ok' => true];

        case 'alumni_settings':
            if (function_exists('kvSet')) {
                kvSet($pdo, 'alumni_settings', $payload);
            } else {
                $pdo->prepare("INSERT INTO cms_kv_store (key_name, val_json) VALUES ('alumni_settings', ?) ON DUPLICATE KEY UPDATE val_json = VALUES(val_json)")
                    ->execute([json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
            }
            return ['ok' => true];

        case 'placements_summary':
            $pdo->prepare("INSERT INTO cms_kv_store (key_name, val_json) VALUES ('placements_summary', ?) ON DUPLICATE KEY UPDATE val_json = VALUES(val_json)")
                ->execute([json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
            if (!empty($payload['recruiters'])) {
                $pdo->prepare('UPDATE site_settings SET recruiters = ? WHERE id = 1')->execute([(string)$payload['recruiters']]);
            }
            return ['ok' => true];

        case 'site_settings':
            $curSettings = function_exists('getSiteSettings') ? getSiteSettings($pdo) : [];
            $prevShort = trim((string)($curSettings['short_code'] ?? 'SVCOER'));
            $prevName  = trim((string)($curSettings['institution_name'] ?? ''));

            $allowedCols = [
                'trust_name', 'institution_name', 'short_code', 'logo_url', 'affiliation',
                'aicte_code', 'dte_code', 'address', 'phone', 'email', 'emergency_helpline',
                'anti_ragging_helpline', 'primary_color', 'secondary_color', 'about_summary',
                'about_image_url', 'vision_text', 'mission_text', 'recruiters',
                'home_sections_json', 'highlights_json', 'approved_bodies_json',
            ];
            $setParts = [];
            $vals = [];
            foreach ($allowedCols as $col) {
                if (array_key_exists($col, $payload)) {
                    $setParts[] = "`$col` = ?";
                    $vals[] = $payload[$col];
                }
            }
            if (!empty($setParts)) {
                $pdo->prepare('UPDATE site_settings SET ' . implode(', ', $setParts) . ' WHERE id = 1')->execute($vals);
            }
            if (is_array($payload['upload_policy'] ?? null)) {
                $pdo->prepare("REPLACE INTO cms_kv_store (key_name, val_json) VALUES ('upload_policy', ?)")
                    ->execute([json_encode($payload['upload_policy'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
            }
            if (is_array($payload['design_settings'] ?? null)) {
                $pdo->prepare("REPLACE INTO cms_kv_store (key_name, val_json) VALUES ('design_settings', ?)")
                    ->execute([json_encode($payload['design_settings'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
            }

            $newShort = trim((string)($payload['short_code'] ?? $prevShort));
            $newName  = trim((string)($payload['institution_name'] ?? $prevName));
            if (($newShort !== '' && $newShort !== $prevShort) || ($newName !== '' && $newName !== $prevName)) {
                $targetShort = $newShort !== '' ? $newShort : $prevShort;
                $targetName  = $newName !== '' ? $newName : $prevName;
                if (function_exists('getEmailPushConfig') && function_exists('saveEmailPushConfig')) {
                    $epCurr = getEmailPushConfig($pdo);
                    $fn = trim((string)($epCurr['fromName'] ?? ''));
                    if ($fn === '' || $fn === ($prevShort . ' Portal') || str_contains($fn, 'SVCOER') || ($prevShort !== '' && str_starts_with($fn, $prevShort))) {
                        saveEmailPushConfig($pdo, ['fromName' => $targetShort . ' Portal'], true);
                    }
                }
                if (function_exists('getSeoSettings') && function_exists('saveSeoSettings')) {
                    $seoCurr = getSeoSettings($pdo);
                    $replaceBrandStr = static function (string $val) use ($prevShort, $targetShort, $prevName, $targetName): string {
                        $out = $val;
                        if ($prevName !== '' && $targetName !== '') {
                            $out = str_replace($prevName, $targetName, $out);
                        }
                        if ($prevShort !== '' && $targetShort !== '') {
                            $out = (string)preg_replace('/\b' . preg_quote($prevShort, '/') . '\b/', $targetShort, $out);
                        }
                        return $out;
                    };
                    if (!empty($seoCurr['siteTitleSuffix'])) {
                        $seoCurr['siteTitleSuffix'] = $replaceBrandStr((string)$seoCurr['siteTitleSuffix']);
                    }
                    if (!empty($seoCurr['defaultDescription'])) {
                        $seoCurr['defaultDescription'] = $replaceBrandStr((string)$seoCurr['defaultDescription']);
                    }
                    if (!empty($seoCurr['routeOverrides']) && is_array($seoCurr['routeOverrides'])) {
                        foreach ($seoCurr['routeOverrides'] as &$ov) {
                            if (!empty($ov['title'])) $ov['title'] = $replaceBrandStr((string)$ov['title']);
                            if (!empty($ov['description'])) $ov['description'] = $replaceBrandStr((string)$ov['description']);
                        }
                        unset($ov);
                    }
                    saveSeoSettings($pdo, $seoCurr);
                }
            }
            return ['ok' => true];

        default:
            return ['ok' => false, 'error' => 'Unsupported KV configuration target: ' . $cfgKey];
    }
}

function cmsApprovePendingRevision(PDO $pdo, array $reviewer, int $revisionId, string $note = ''): array
{
    if (!cmsIsSuperAdmin($reviewer)) {
        return ['ok' => false, 'error' => 'Only Super Admin can approve content revisions.'];
    }
    $configs = cmsModerationTableConfig();
    $st = $pdo->prepare('SELECT * FROM content_pending_revisions WHERE id = ? LIMIT 1');
    $st->execute([$revisionId]);
    $rev = $st->fetch();
    if (!$rev) {
        return ['ok' => false, 'error' => 'Revision record not found.'];
    }
    if (($rev['status'] ?? '') !== 'pending_approval') {
        return ['ok' => false, 'error' => 'This revision has already been reviewed (' . ($rev['status'] ?? '') . ').'];
    }
    $table = (string)$rev['entity_table'];
    if (!isset($configs[$table])) {
        return ['ok' => false, 'error' => 'Unsupported table in revision: ' . $table];
    }
    $cfg = $configs[$table];
    $statusCol = $cfg['status_col'] ?? null;
    $approvedStatus = (string)($cfg['approved_status'] ?? 'published');
    $pubCol = $cfg['pub_col'] ?? null;
    $entityId = (int)($rev['entity_id'] ?? 0);
    $action = (string)$rev['action_type'];
    $proposed = json_decode((string)($rev['proposed_payload_json'] ?? '{}'), true);
    if (!is_array($proposed)) {
        $proposed = [];
    }

    try {
        $pdo->beginTransaction();

        if ($table === 'cms_kv_config') {
            $kvRes = cmsApplyKvConfigApproval($pdo, $proposed);
            if (empty($kvRes['ok'])) {
                $pdo->rollBack();
                return ['ok' => false, 'error' => (string)($kvRes['error'] ?? 'Could not apply configuration update.')];
            }
        } elseif ($table === 'cms_collection_reorder') {
            $swapTable = (string)($proposed['_table'] ?? '');
            $swapId    = (int)($proposed['_item_id'] ?? $entityId);
            $swapDir   = (($proposed['_dir'] ?? 'up') === 'down') ? 'down' : 'up';
            $whereCol  = isset($proposed['_where_col']) && $proposed['_where_col'] !== '' ? (string)$proposed['_where_col'] : null;
            $whereVal  = isset($proposed['_where_val']) && $proposed['_where_val'] !== null ? (int)$proposed['_where_val'] : null;
            $tieOrder  = (string)($proposed['_tie_order'] ?? 'id ASC');
            if (!function_exists('swapSortOrder') || !swapSortOrder($pdo, $swapTable, $swapId, $swapDir, $whereCol, $whereVal, $tieOrder)) {
                $pdo->rollBack();
                return ['ok' => false, 'error' => 'Reorder could not be applied (target item may have changed).'];
            }
        } elseif ($action === 'create') {
            if ($entityId > 0) {
                $sets = [];
                if ($statusCol !== null) {
                    $sets[] = "`$statusCol` = " . $pdo->quote($approvedStatus);
                }
                if ($pubCol !== null) {
                    $desiredPub = array_key_exists($pubCol, $proposed) ? (int)!empty($proposed[$pubCol]) : 1;
                    $sets[] = "`$pubCol` = " . ($desiredPub === 1 ? '1' : '0');
                }
                if (!empty($sets)) {
                    $pdo->prepare("UPDATE `$table` SET " . implode(', ', $sets) . ' WHERE id = ?')->execute([$entityId]);
                }
            } else {
                $allowed = array_flip($cfg['allowed_cols']);
                $insertData = [];
                foreach ($proposed as $col => $val) {
                    if ($col === 'id' || !isset($allowed[$col])) {
                        continue;
                    }
                    $insertData[$col] = $val;
                }
                if ($statusCol !== null && !isset($insertData[$statusCol])) {
                    $insertData[$statusCol] = $approvedStatus;
                } elseif ($statusCol !== null && $table !== 'alumni_profiles' && $table !== 'alumni_jobs' && $table !== 'alumni_discussion_posts' && $table !== 'alumni_pledges') {
                    $insertData[$statusCol] = $approvedStatus;
                }
                if (!empty($insertData)) {
                    $colsSql = implode(', ', array_map(static fn(string $c): string => "`$c`", array_keys($insertData)));
                    $phSql   = implode(', ', array_fill(0, count($insertData), '?'));
                    $pdo->prepare("INSERT INTO `$table` ($colsSql) VALUES ($phSql)")->execute(array_values($insertData));
                    $newEntityId = (int)$pdo->lastInsertId();
                    $pdo->prepare('UPDATE content_pending_revisions SET entity_id = ? WHERE id = ?')->execute([$newEntityId, $revisionId]);

                    if ($table === 'categories' && is_array($proposed['_starter_page'] ?? null) && $newEntityId > 0) {
                        $sp = $proposed['_starter_page'];
                        $pdo->prepare(
                            "INSERT INTO pages (category_id, slug, title, subtitle, content_html, is_published, is_shareable, show_share_bar, sort_order, updated_by, updated_at, status)
                             VALUES (?, ?, ?, ?, ?, 1, 1, 1, 1, ?, CURDATE(), 'published')"
                        )->execute([
                            $newEntityId,
                            (string)($sp['slug'] ?? ($insertData['slug'] . '-overview')),
                            (string)($sp['title'] ?? ($insertData['name'] . ' Overview')),
                            (string)($sp['subtitle'] ?? 'Institutional Section'),
                            (string)($sp['content_html'] ?? '<p>Overview</p>'),
                            (string)($rev['submitted_by_name'] ?? 'Admin'),
                        ]);
                    }
                }
            }
        } elseif ($action === 'update') {
            if ($entityId <= 0) {
                $pdo->rollBack();
                return ['ok' => false, 'error' => 'Missing target entity ID for update approval.'];
            }
            $allowed = array_flip($cfg['allowed_cols']);
            if ($statusCol !== null && !array_key_exists($statusCol, $proposed)) {
                $proposed[$statusCol] = $approvedStatus;
            }
            if ($table === 'pages') {
                if (array_key_exists('is_shareable', $proposed)) {
                    $proposed['show_share_bar'] = (int)!empty($proposed['is_shareable']);
                } elseif (array_key_exists('show_share_bar', $proposed)) {
                    $proposed['is_shareable'] = (int)!empty($proposed['show_share_bar']);
                }
            }
            $setParts = [];
            $vals = [];
            foreach ($proposed as $col => $val) {
                if (!isset($allowed[$col]) || $col === 'id') {
                    continue;
                }
                $setParts[] = "`$col` = ?";
                $vals[] = $val;
            }
            if (!empty($setParts)) {
                $vals[] = $entityId;
                $pdo->prepare("UPDATE `$table` SET " . implode(', ', $setParts) . ' WHERE id = ?')->execute($vals);
            }
        } elseif ($action === 'delete') {
            if ($entityId > 0) {
                if ($table === 'gallery_albums') {
                    $pdo->prepare('DELETE FROM gallery_photos WHERE album_id = ?')->execute([$entityId]);
                } elseif ($table === 'conferences') {
                    $pdo->prepare('DELETE FROM conference_submissions WHERE conference_id = ?')->execute([$entityId]);
                    $pdo->prepare('DELETE FROM conference_registrations WHERE conference_id = ?')->execute([$entityId]);
                } elseif ($table === 'alumni_discussion_topics') {
                    $postIds = $pdo->prepare('SELECT id FROM alumni_discussion_posts WHERE topic_id = ?');
                    $postIds->execute([$entityId]);
                    foreach ($postIds->fetchAll(PDO::FETCH_COLUMN) as $dpId) {
                        $pdo->prepare('DELETE FROM alumni_discussion_comments WHERE post_id = ?')->execute([(int)$dpId]);
                    }
                    $pdo->prepare('DELETE FROM alumni_discussion_posts WHERE topic_id = ?')->execute([$entityId]);
                } elseif ($table === 'alumni_discussion_posts') {
                    $pdo->prepare('DELETE FROM alumni_discussion_comments WHERE post_id = ?')->execute([$entityId]);
                } elseif ($table === 'eureka_posts') {
                    $pdo->prepare('DELETE FROM eureka_comments WHERE post_id = ?')->execute([$entityId]);
                }
                $pdo->prepare("DELETE FROM `$table` WHERE id = ?")->execute([$entityId]);
            }
        }

        $pdo->prepare(
            "UPDATE content_pending_revisions
             SET status = 'approved', reviewer_email = ?, reviewer_note = ?, reviewed_at = ?
             WHERE id = ?"
        )->execute([
            (string)($reviewer['email'] ?? ''),
            trim($note),
            gmdate('Y-m-d\TH:i:s\Z'),
            $revisionId,
        ]);

        $pdo->commit();
        if (function_exists('logAudit')) {
            logAudit($pdo, $reviewer, 'approved_revision:' . $action, $table, (string)$rev['entity_title']);
        }
        return ['ok' => true, 'message' => 'Approved and published ' . $cfg['label'] . ': ' . ($rev['entity_title'] ?? '')];
    } catch (Throwable $ex) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        return ['ok' => false, 'error' => 'Approval failed: ' . $ex->getMessage()];
    }
}

function cmsRejectPendingRevision(PDO $pdo, array $reviewer, int $revisionId, string $note = ''): array
{
    if (!cmsIsSuperAdmin($reviewer)) {
        return ['ok' => false, 'error' => 'Only Super Admin can reject content revisions.'];
    }
    $configs = cmsModerationTableConfig();
    $st = $pdo->prepare('SELECT * FROM content_pending_revisions WHERE id = ? LIMIT 1');
    $st->execute([$revisionId]);
    $rev = $st->fetch();
    if (!$rev) {
        return ['ok' => false, 'error' => 'Revision record not found.'];
    }
    if (($rev['status'] ?? '') !== 'pending_approval') {
        return ['ok' => false, 'error' => 'This revision has already been reviewed (' . ($rev['status'] ?? '') . ').'];
    }
    $table = (string)$rev['entity_table'];
    $cfg = $configs[$table] ?? null;
    $entityId = (int)($rev['entity_id'] ?? 0);

    try {
        $pdo->beginTransaction();
        if ($cfg && empty($cfg['virtual']) && ($rev['action_type'] ?? '') === 'create' && $entityId > 0) {
            $statusCol = $cfg['status_col'] ?? null;
            $rejectedStatus = (string)($cfg['rejected_status'] ?? 'rejected');
            $pubCol = $cfg['pub_col'] ?? null;
            $sets = [];
            if ($statusCol !== null) {
                $sets[] = "`$statusCol` = " . $pdo->quote($rejectedStatus);
            }
            if ($pubCol !== null) {
                $sets[] = "`$pubCol` = 0";
            }
            if (!empty($sets)) {
                $pdo->prepare("UPDATE `$table` SET " . implode(', ', $sets) . ' WHERE id = ?')->execute([$entityId]);
            }
        }
        $pdo->prepare(
            "UPDATE content_pending_revisions
             SET status = 'rejected', reviewer_email = ?, reviewer_note = ?, reviewed_at = ?
             WHERE id = ?"
        )->execute([
            (string)($reviewer['email'] ?? ''),
            trim($note),
            gmdate('Y-m-d\TH:i:s\Z'),
            $revisionId,
        ]);
        $pdo->commit();
        if (function_exists('logAudit')) {
            logAudit($pdo, $reviewer, 'rejected_revision:' . ($rev['action_type'] ?? ''), $table, (string)$rev['entity_title']);
        }
        return ['ok' => true, 'message' => 'Revision rejected cleanly. Existing live content remains unchanged.'];
    } catch (Throwable $ex) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        return ['ok' => false, 'error' => 'Rejection failed: ' . $ex->getMessage()];
    }
}

function cmsFormatRevisionFieldDiffs(array $rev): array
{
    $curr = json_decode((string)($rev['current_snapshot_json'] ?? '{}'), true);
    $prop = json_decode((string)($rev['proposed_payload_json'] ?? '{}'), true);
    if (!is_array($curr)) {
        $curr = [];
    }
    if (!is_array($prop)) {
        $prop = [];
    }
    $keys = array_values(array_unique(array_merge(array_keys($curr), array_keys($prop))));
    $ignore = [
        'id', 'sort_order', 'updated_at', 'updated_by', 'created_at', 'status', 'moderation_status',
        '_config_key', '_table', '_item_id', '_dir', '_where_col', '_where_val', '_tie_order',
        '_starter_page', '_rename_old', '_rename_new', 'password_hash',
    ];
    $action = (string)($rev['action_type'] ?? 'update');

    $fmt = static function ($v): string {
        if ($v === null || $v === '') {
            return '—';
        }
        if (is_bool($v)) {
            return $v ? 'Yes' : 'No';
        }
        if (is_array($v)) {
            $v = json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }
        $s = trim(strip_tags((string)$v));
        if ($s === '') {
            $s = (string)$v;
        }
        return mb_strlen($s) > 260 ? (mb_substr($s, 0, 260) . '…') : $s;
    };

    $diffs = [];
    foreach ($keys as $k) {
        if (in_array($k, $ignore, true)) {
            continue;
        }
        $before = $action === 'create' ? '— (New Record)' : $fmt($curr[$k] ?? null);
        $after = $action === 'delete' ? '— (Queued Delete)' : $fmt($prop[$k] ?? ($curr[$k] ?? null));
        $diffs[] = [
            'field'   => $k,
            'before'  => $before,
            'after'   => $after,
            'changed' => ($action !== 'update') || ($before !== $after),
        ];
    }
    return $diffs;
}
