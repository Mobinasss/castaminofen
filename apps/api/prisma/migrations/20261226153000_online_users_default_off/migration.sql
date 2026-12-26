UPDATE "platform_settings"
SET "value" = jsonb_set(
  "value"::jsonb,
  '{communityWidgets}',
  COALESCE("value"::jsonb->'communityWidgets', '{}'::jsonb)
    || jsonb_build_object(
      'onlineUsers',
      COALESCE("value"::jsonb->'communityWidgets'->'onlineUsers', '{}'::jsonb)
        || jsonb_build_object('enabled', false)
    ),
  true
)
WHERE "key" = 'ui.pageSections';
