-- =========================================================================
-- Post Prod Lite — audit queries
-- =========================================================================
-- Run in the Supabase SQL Editor (as postgres — auth.users is not exposed
-- via the API). Read-only. No schema changes.
--
-- When to run:
--   — Before onboarding a beta tester (confirm memberships + roles)
--   — After any manual SQL studio/member change (confirm it landed)
--   — Monthly hygiene (find stale users, orphaned studios)
--   — Before/after role changes (sanity counts)
-- =========================================================================

-- 1. Master audit — every user × studio × role
--    Users with no studio show studio_name = NULL.
SELECT
  u.id                 AS user_id,
  u.email,
  s.name               AS studio_name,
  sm.role,
  sm.joined_at,
  u.created_at         AS user_created_at,
  u.last_sign_in_at
FROM auth.users u
LEFT JOIN public.studio_members sm ON sm.user_id = u.id
LEFT JOIN public.studios        s  ON s.id = sm.studio_id
ORDER BY s.name NULLS LAST, sm.role NULLS LAST, u.email;

-- 2. Per-studio member roster — owner, admin, member, viewer in rank order
SELECT
  sm.studio_id,
  s.name  AS studio_name,
  u.email,
  sm.role,
  sm.joined_at
FROM public.studio_members sm
JOIN public.studios s ON s.id = sm.studio_id
JOIN auth.users     u ON u.id = sm.user_id
ORDER BY s.name, sm.role DESC, u.email;

-- 3. Users with no studio (orphaned signups)
SELECT
  u.id, u.email, u.created_at, u.last_sign_in_at
FROM auth.users u
LEFT JOIN public.studio_members sm ON sm.user_id = u.id
WHERE sm.user_id IS NULL
ORDER BY u.created_at DESC;

-- 4. Studios with no members (should return 0 rows)
SELECT s.id, s.name, s.created_by, s.created_at
FROM public.studios s
LEFT JOIN public.studio_members sm ON sm.studio_id = s.id
WHERE sm.studio_id IS NULL;

-- 5. Per-user studio listing — substitute <user-uuid>
SELECT s.name AS studio_name, sm.role, sm.joined_at
FROM public.studio_members sm
JOIN public.studios s ON s.id = sm.studio_id
WHERE sm.user_id = '<user-uuid>'
ORDER BY s.name;

-- 6. Activity — last sign-in ages
SELECT
  u.email, u.last_sign_in_at, u.created_at,
  CASE
    WHEN u.last_sign_in_at IS NULL THEN 'never signed in'
    WHEN u.last_sign_in_at > now() - interval '7 days'  THEN 'active — 7 days'
    WHEN u.last_sign_in_at > now() - interval '30 days' THEN 'recent — 30 days'
    ELSE 'stale'
  END AS activity
FROM auth.users u
ORDER BY u.last_sign_in_at DESC NULLS LAST;

-- 7. Quick counts summary
SELECT
  (SELECT count(*) FROM auth.users)                                  AS total_auth_users,
  (SELECT count(*) FROM public.studios)                              AS total_studios,
  (SELECT count(*) FROM public.studio_members)                       AS total_memberships,
  (SELECT count(*) FROM public.studio_members WHERE role = 'owner')  AS total_owners,
  (SELECT count(*) FROM public.studio_members WHERE role = 'admin')  AS total_admins,
  (SELECT count(*) FROM public.studio_members WHERE role = 'member') AS total_members,
  (SELECT count(*) FROM public.studio_members WHERE role = 'viewer') AS total_viewers;