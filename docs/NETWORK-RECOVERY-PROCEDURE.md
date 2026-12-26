# Network Recovery Procedure

1. Verify internal PostgreSQL, Redis, storage, API, web, and workers before external providers.
2. Switch or confirm mode is `RESILIENT` or `NORMAL`.
3. Confirm DNS, certificate renewal, and external provider credentials.
4. Run provider health checks with strict timeouts and rate limits.
5. Release queued jobs gradually.
6. Verify retry dedupe keys and outbox states.
7. Confirm no duplicate records or duplicate notifications.
8. Audit provider success and the final mode transition.
