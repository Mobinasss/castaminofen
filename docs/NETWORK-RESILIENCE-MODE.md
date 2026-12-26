# Network Resilience Mode

## Modes

- `NORMAL`: internal services are active; configured external providers may operate normally.
- `RESILIENT`: external providers are optional; failures degrade without breaking core operations; retryable work remains queued.
- `ISOLATED`: critical runtime must use only internal endpoints and providers. External provider dispatch is prohibited.

## Control

The mode is stored at `network.resilience.mode` and is controlled through:

- `GET /api/v1/admin/network-resilience`
- `PATCH /api/v1/admin/network-resilience`

Changes require `SUPER_ADMIN` or `PLATFORM_ADMIN` and are audit logged.

Automatic mode detection is not claimed in the initial implementation. Detection must use multiple observations, provider-specific health, hysteresis, and no single Ping.
