# Evently REST API

The Express API exposes the assessment endpoints under `/api`. It verifies Supabase access tokens, then performs reads and writes through the authenticated database session so row-level access rules remain active.

The REST surface includes registration, login, event listing and search, administrator event management, atomic ticket booking, seat additions, booking history, and owner-only cancellation.
