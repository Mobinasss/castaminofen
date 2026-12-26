UPDATE "platform_settings"
SET "value" = jsonb_set("value"::jsonb, '{memberMobile}', '["home","community","studio","profile"]'::jsonb, true)
WHERE "key" = 'ui.navigation' AND jsonb_typeof("value"::jsonb) = 'object';
